# Postgres access queue

Status: approved 2026-12-23. Updated the same day to match what was built. Refinements made during planning are listed in the implementation plan.

## Why

A user's progress through the access queue is currently spread across Redis keys, process memory and Spotify. A crash, deploy or failed call between those steps can lose a user's place, their verification or their email. The API also needs to be able to run as several instances.

## Goals

- A crash or deploy at any point never loses a user's place in line.
- Every activation and verification email is saved before it is sent, and retried on failure.
- The number of users never exceeds the limit because of our own races.
- N API instances can run beside one worker.

## Non-goals

- Moving rate limits to Redis. This is required before running more than one API instance (see Scaling).
- Migrating existing Redis queue data or keeping old behavior.

## Approaches considered

| Approach | Trade-off |
|---|---|
| **Own tables in Postgres (chosen)** | Status changes and email jobs commit together. We write a small retry loop ourselves. |
| Procrastinate on Postgres | Provides retries and scheduling, but is a lot of machinery for two email types. |
| Redis Streams and Lua | No new tables, but needs stronger Redis persistence and more recovery code. |
| Celery or another broker | Cannot save a job in the same transaction as a status change. |

For the worker, the choice was between running it in every API instance and electing a leader, or a separate process. The separate process was chosen: API instances stay stateless with respect to the queue, and each side can be deployed and scaled separately.

## Processes

| | API (N instances) | Worker (1 active) |
|---|---|---|
| Command | `python -m src.main` | `python -m src.worker` |
| Request and verify access | Yes | No |
| Read queue status | Postgres only | |
| Spotify user management and its tokens | Never | Only this process |
| Send emails | Never | Yes |

Both run from the same image. The worker is a new Compose service.

### Enforcing one worker

Running one replica is not a guarantee: deploys can overlap, and someone can scale the service by mistake. The worker therefore takes a Postgres session-level advisory lock on a dedicated connection before doing any work.

- A second worker tries for the lock every second as a standby. It polls because a blocked lock request would hold back Postgres's vacuum.
- Postgres releases the lock when the holder's connection ends, so there is no timeout to outlive.
- If the holder loses that connection, it stops all work and exits. Compose restarts it. A connection that goes silent without closing is not detected; restart the worker by hand if that happens.

An advisory lock cannot recall an HTTP request already in flight. A brief overlap is still possible after a lost connection, so every database write below is also conditional on the status it expects.

### Waking the worker

Verifying an email issues `NOTIFY` in the same transaction, so the worker only hears about committed changes. The worker also polls, because notifications sent while it is down are lost. The current 5-minute poll interval is kept for the queue.

## Data

### `access_requests`: one row per email

| Column | Purpose |
|---|---|
| `id` | Primary key |
| `email` | Lowercased, unique |
| `status` | `pending`, `queued`, `activating`, `active`, `expired`, `failed` |
| `requested_at` | When the current request was made |
| `token`, `token_expires_at` | Verification link. The expiry is set once the email is sent |
| `queued_at` | Place in line, together with `id`. Never changed by retries |
| `next_attempt_at` | Defers a user after an unrecognized error |
| `activated_at` | Spotify's creation time, set on activation |

### `email_jobs`

| Column | Purpose |
|---|---|
| `id` | Primary key. The Resend idempotency key combines it with the job's creation time |
| `access_request_id`, `kind` | Who it is for, and `verification` or `onboarded` |
| `variables` | Template values fixed at creation, so retries are identical |
| `status` | `pending`, `sent`, `failed` |
| `attempts`, `next_attempt_at` | Backoff |

### `user_additions`

One row (`email`, `added_at`) for every user added to Spotify, saved when a request becomes `active`. It tracks Spotify's daily limit on additions. It is separate because `access_requests` rows are reused.

### `spotify_credentials`

One row holding the latest Spotify refresh token, encrypted with `ENCRYPTION_KEY`. Until the first renewal the row is missing and the worker uses `SPOTIFY_REFRESH_TOKEN`. After that the row wins, so to switch to a new token, set the variable, delete the row and restart the worker.

The access token is kept in the worker's memory and renewed after a restart. A crash after Spotify issues a new refresh token but before it is saved can still lose it. That is rare and accepted; the fix is to log in to Spotify again.

## Status changes

| From | To | Trigger |
|---|---|---|
| none, `expired`, `failed`, or `pending` with an expired link | `pending` | Access requested. Saves the verification job in the same transaction |
| `pending` | `queued` | Link clicked |
| `queued` | `activating` | Worker claims a slot |
| `activating` | `active` | Spotify confirms. Saves the onboarded job in the same transaction |
| `activating` | `queued` | Attempt did not succeed. `queued_at` is unchanged |
| `active` | `expired` | Access time is over and the user was removed from Spotify |
| `pending` | `failed` | The verification email could not be delivered |

Each change is one conditional statement, such as "set `queued` where the token matches, the status is `pending` and the link has not expired". Requesting access is one upsert on the unique email. There are no separate check-then-write steps.

The token stays on the row after use, so a repeated click redirects to the user's status instead of an error. The API no longer revalidates the Spotify account on click; it was validated on request.

## Worker cycle

1. **List.** Fetch the live user list from Spotify, uncached. If this fails, end the cycle without changing anything.
2. **Reconcile** our rows with the list, using the rules below.
3. **Evict** each user past their time: remove from Spotify, end their sessions, then mark `expired`. A "not found" on removal counts as success. A crash partway repeats all three safely.
4. **Fill** open slots one user at a time, as described below.

### Reconcile rules

| Our row | On Spotify's list | Action |
|---|---|---|
| `activating` | Yes | Mark `active` and save the onboarded email |
| `activating` | No | Return to `queued` |
| `active` | No | End their sessions and mark `expired` |
| none or `expired` | Yes | Record as `active` with Spotify's creation time, no email |
| `pending`, `queued` or `failed` | Yes, added after `requested_at` | Mark `active` |
| `pending`, `queued` or `failed` | Yes, added before `requested_at` | Leftover access: remove from Spotify, keep the row as it is |

The fourth rule also imports currently active users on first run.

## Time-of-check to time-of-use

The risk is checking Spotify's list, then popping a user based on a list that is no longer true. No transaction can cover both Spotify and Postgres, so the design reserves first and treats Spotify's answer as final.

To fill one slot, the worker:

1. In one transaction, counts occupied slots and moves the first eligible `queued` row to `activating` only if a slot is free. Users still on Spotify's list are skipped until their leftover access is removed. It then commits.
2. Calls Spotify.
3. Records the result.

A slot is free only if there is room for another user **and** fewer than 5 users were added in the last 24 hours. Reservations count towards both.

Occupied slots are the entries on the cycle's Spotify list (minus users evicted this cycle), plus our `activating` and `active` rows that are not on it. A reservation counts before Spotify knows about it, and a user added outside the app counts even without a row.

| Race | Result |
|---|---|
| Someone is added in Spotify's dashboard between the list and our call | Spotify refuses for lack of room. The row returns to `queued` and filling stops for this cycle |
| Someone is removed in the dashboard after the list | A slot sits empty until the next cycle |
| Crash after reserving, before or after the call | The row is `activating`. The next cycle's list decides which happened |
| The call times out, or succeeds with an unreadable response | The outcome is unknown. The row stays `activating` and is never retried until a new list has been fetched |
| Spotify says the user already exists | Treated as unknown, and resolved by the next list |
| Two workers overlap briefly | Conditional updates let only one claim a given row. Spotify's own limit is the final guard on the total |
| Status read during activation | `activating` is reported as in the queue, so the user never disappears |

After an unknown outcome the worker schedules another cycle shortly after, rather than waiting for the next poll.

### Failures

No failure drops a user from the queue. Testing found no response that means "this user can't be added", so there is no retry limit for activations. Ten or more users who are always refused could still hold up the line. So could one user whose attempts always end in an unknown outcome. Neither has been seen, so both are accepted.

| Response | Handling |
|---|---|
| 401, 403, 429 | Back to `queued`; filling stops for this cycle |
| 409, 5xx, timeout, connection error, unreadable success | Outcome unknown: stays `activating` until the next list |
| Any other 4xx | Back to `queued`, deferred for two poll intervals so others can go first; filling continues, up to one such error per slot in a cycle |

## Spotify user management API

The API is undocumented. Its observed behavior, including every response we captured, is in [spotify-user-management-api.md](../../spotify-user-management-api.md).

Three things are still unknown: the response when all slots are full, simultaneous additions, and whether the 24-hour limit is a rolling window. The design assumes it is rolling, and a 429 always overrides our own count.

What follows from this:

- Emails are lowercased before adding, or one person could take two slots.
- Users are removed using the id from the list, never from the add response.
- Emails read from the list are not validated, because one malformed entry would otherwise stop every cycle.
- Estimated start times account for the daily limit.

## Emails

A second loop in the worker sends due jobs, so slow email delivery does not hold up the queue. It retries with exponential backoff.

- The idempotency key covers a crash after Resend accepts an email but before we record it. Resend keeps keys for a limited time, so retries stop within that window. A rare duplicate remains possible outside it.
- The 15-minute link lifetime starts when the email is marked sent. A link clicked before then is still valid.
- When a verification job runs out of retries, its request becomes `failed` so the user can try again.

## Scaling

This change removes the queue's own obstacles to running several API instances. These remain:

| Obstacle | Effect | Plan |
|---|---|---|
| Rate limits are in memory | Each instance allows the full limit, so limits multiply | Move to Redis before scaling. Already in `TODO.md` |
| `container_name` on the `api` service | Compose cannot start a second instance | Removed in this change |
| Caddy proxies to `api:8080` | Needs dynamic upstreams to spread traffic evenly | When scaling |
| Prometheus scrapes one fixed target | Metrics mix instances | When scaling |
| Playlist track fetches are shared in memory | Duplicate fetches across instances, still correct | None needed |
| Database connection pools are per instance | Total connections grow with instances | Check the limit when scaling |

## Tests

Queue tests run against real Postgres, because the guarantees depend on its locking and constraints. The tests start their own Postgres container. Spotify and Resend are faked. Required cases:

- A crash simulated at every step between reserving, calling and recording, followed by a new cycle.
- Two workers started together: only one works, and the standby takes over when the first stops.
- Two simultaneous requests for one email, and two simultaneous clicks on one link.
- Each race in the table above.
- An extended Spotify outage: everyone keeps their place.

## Left to the builder

Module layout, backoff timings, HTTP timeout values and index choices.

## Decisions made without asking

- Users may see "in queue" for a few seconds after clicking the link, because the API no longer activates them directly. The access page refreshes itself while they are in the queue.
- Users added by hand in Spotify's dashboard are evicted after 24 hours, as they are today.
- Session lookups by email are lowercased, so eviction finds a user's sessions regardless of case.
