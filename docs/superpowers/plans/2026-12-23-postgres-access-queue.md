# Postgres Access Queue Implementation Plan

> **Status:** carried out 2026-12-23. Where this plan and the spec differ, the spec describes what was built.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the access queue from Redis to Postgres, with a single separate worker, so that crashes, deploys and API scaling never lose a user's place or email.

**Architecture:** API instances only read and write `access_requests` and `email_jobs` in Postgres. One worker process, guarded by a Postgres advisory lock, reconciles with Spotify, activates users by reserving a slot before calling Spotify, and sends saved email jobs. New modules are built beside the old ones; Task 8 switches over and deletes the old code.

**Tech Stack:** Python 3.13, FastAPI, SQLAlchemy 2.1 async, asyncpg, Alembic, aiohttp, Resend, pytest, testcontainers

**Spec:** [2026-12-23-postgres-access-queue-design.md](../specs/2026-12-23-postgres-access-queue-design.md)

## Global Constraints

- No code comments. No backwards-compatibility code. No Redis queue data migration.
- Do not restore the tests deleted in `99775d6`. Test behavior through Postgres and simple fakes, never by asserting mock calls.
- Emails are stored and compared in lowercase.
- Every status change is one conditional statement that names the status it expects.
- No database transaction is open during a Spotify call.
- `queued_at` is never changed by a retry.
- At most 5 additions to Spotify per rolling 24 hours.
- Existing values stay: 5 users, 24-hour access, 300-second poll, 900-second verification link.
- The public API's OpenAPI schema does not change.
- Run commands from `apps/api`. Each task ends with these passing: `uv run ruff check . && uv run ruff format --check . && uv run ty check && uv run pytest`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Refinements to the spec

Writing the plan exposed gaps in the spec. These are the decisions made:

1. **One bad user could block the line.** An unrecognized Spotify error stops the cycle, so the same user would be tried first forever. Such a user is now also deferred for two poll intervals so others go first. Their `queued_at` is kept.
2. **5xx counts as an unknown outcome**, because Spotify may have applied the change. The row stays `activating` until the next list.
3. **Give-up times differ by email.** Verification emails stop after 15 minutes, so the user can request again. Onboarded emails stop after 20 hours, inside Resend's 24-hour idempotency window.
4. **A `queued` user found active on Spotify gets the onboarded email.** This happens when an earlier call lands late.
5. **Tests start their own Postgres with testcontainers** instead of a CI service. They cannot touch the development database, and CI needs no change.
6. **Spotify allows 5 additions per 24 hours**, found by testing the live API. The worker tracks additions in a `user_additions` table and includes the limit in estimated start times.
7. **The activation retry limit is gone.** Testing found no response that means one user can't be added, so nobody is ever dropped for a failed activation.
8. **The overview counts the daily limit too.** When no more users can be added today, it reports no open slots and gives the next available time, even if some of the 5 slots are empty.

## Review Focus

Each has a test in the task shown.

1. A user requests with `User@X.com` and checks status with `user@x.com`: same request (Task 2).
2. An old link is clicked after access expired and was requested again: rejected, new request untouched (Task 2).
3. Spotify returns an unrecognized error for the first user in line: the next user still gets in (Task 5).
4. The verification email cannot be delivered: the user can request again after 15 minutes (Task 6).
5. A link is clicked while the worker is down: the user is activated when it starts (Task 7).

## File Structure

| File in `apps/api` | Responsibility |
|---|---|
| `src/database/base.py` (new) | SQLAlchemy `Base` |
| `src/database/schemas.py` | Adds `AccessRequestRow`, `EmailJobRow` and their enums |
| `src/services/queue/requests.py` (new) | Every `access_requests` status change |
| `src/services/queue/spotify/users.py` (new) | Spotify user management calls and error classification |
| `src/services/queue/processor.py` (new) | One worker cycle: list, reconcile, evict, fill |
| `src/services/queue/dispatcher.py` (new) | Sends due email jobs |
| `src/services/queue/lease.py` (new) | Advisory lock, `LISTEN`, connection health |
| `src/worker.py` (new) | Worker process entry point and loops |
| `src/services/queue/service.py` | Rewritten: what the API needs, nothing else |
| Deleted in Task 8 | `services/queue/{repository,lock,email,worker}.py`, `services/queue/spotify/manager.py` |

---

### Task 1: Tables and test database

**Files:**
- Create: `src/database/base.py`, `alembic/versions/<revision>_access_queue.py`, `tests/__init__.py`, `tests/queue/__init__.py`, `tests/conftest.py`, `tests/queue/test_schema.py`
- Modify: `src/core/database.py`, `src/database/schemas.py`, `alembic/env.py`, `pyproject.toml`, `uv.lock`

**Interfaces:**
- Produces:
  - `src.database.base.Base`
  - `AccessStatus(StrEnum)`: `PENDING`, `QUEUED`, `ACTIVATING`, `ACTIVE`, `EXPIRED`, `FAILED`, with lowercase values
  - `EmailKind(StrEnum)`: `VERIFICATION`, `ONBOARDED`; `EmailJobStatus(StrEnum)`: `PENDING`, `SENT`, `FAILED`
  - `AccessRequestRow`: `id`, `email`, `status`, `requested_at`, `token`, `token_expires_at`, `queued_at`, `next_attempt_at`, `activated_at`
  - `UserAdditionRow`: `id`, `email`, `added_at` (indexed; both required)
  - `EmailJobRow`: `id`, `access_request_id`, `kind`, `variables`, `status`, `attempts`, `next_attempt_at`, `created_at`
  - pytest fixtures `postgres_config: PostgresConfig`, `sessions: async_sessionmaker[AsyncSession]` and `redis_client: FakeRedis`

- [ ] **Step 1: Move `Base`** to `src/database/base.py` and import it from there in `schemas.py` and `alembic/env.py`. Remove it from `src/core/database.py`. This is required: `core.database` imports `state`, which imports the queue package, which will import the schemas.

- [ ] **Step 2: Add the test database.** Run `uv add --package api --group dev "testcontainers[postgres]"`. In `tests/conftest.py`:
  - Add both `__init__.py` files. Test modules import helpers as `tests.queue.helpers`. Without `tests/__init__.py`, the `tests/queue` package would shadow the standard library's `queue`.
  - Set dummy values for every required setting in `src/core/config.py` before importing `src`. `REDIS_KEY` must be a valid 44-character Fernet key.
  - Session fixture `postgres_config`: start `postgres:18.4-alpine3.24`, set `POSTGRES_*` in `os.environ` from the container, run `alembic.command.upgrade(Config("alembic.ini"), "head")`, and return `PostgresConfig()`. It must be a synchronous fixture, since `alembic/env.py` calls `asyncio.run`.
  - Function fixture `sessions`: an engine with `NullPool`. Truncate `access_requests`, `email_jobs` and `user_additions` with `CASCADE` before each test and dispose the engine after.
  - Function fixture `redis_client`: `FakeRedis(decode_responses=True)`, closed after.

- [ ] **Step 3: Write the failing test** in `tests/queue/test_schema.py`

```python
async def test_email_is_unique(sessions):
    async with sessions() as session:
        session.add_all(
            AccessRequestRow(
                email="a@example.com", status=AccessStatus.PENDING, requested_at=NOW
            )
            for _ in range(2)
        )
        with pytest.raises(IntegrityError):
            await session.commit()
```

- [ ] **Step 4: Run** `uv run pytest tests/queue/test_schema.py`. Expected: FAIL, `AccessRequestRow` cannot be imported.

- [ ] **Step 5: Add the models and migration.**
  - Enums use `Enum(..., native_enum=False, create_constraint=True, length=20)` storing the lowercase values.
  - `email` is `String(320)`, unique. `token` is `String(64)`, unique, nullable. The jobs' `attempts` defaults to 0. `variables` is `JSONB`. `access_request_id` cascades on delete. All datetimes have a timezone.
  - `status`, `requested_at`, `email`, `kind`, `variables`, `created_at` and the jobs' `next_attempt_at` are not nullable. The remaining columns, except ids, foreign key and attempts, are nullable.
  - Partial indexes: `access_requests (queued_at, id)` where `status = 'queued'`; `email_jobs (next_attempt_at)` where `status = 'pending'`.
  - The migration's `down_revision` is `65f67599511f`, and `downgrade` drops all three tables.

- [ ] **Step 6: Run** the test again. Expected: PASS. Run the full check from Global Constraints.

- [ ] **Step 7: Commit** `feat(api): add access queue tables`

---

### Task 2: Requesting, verifying and reading status

**Files:**
- Create: `src/services/queue/requests.py`, `tests/queue/test_requests.py`

**Interfaces:**
- Consumes: Task 1 models and `sessions`
- Produces:
  - Constants `QUEUE_CHANNEL = "access_queue"` and `EMAIL_CHANNEL = "email_jobs"`
  - `QueueSnapshot` frozen dataclass: `active_since: list[datetime]`, `waiting: int`, `recent_additions: list[datetime]`
  - `AccessRequestRepository(sessions: async_sessionmaker[AsyncSession])` with:
    - `async request_access(email: str, *, token: str, variables: dict[str, str], now: datetime) -> bool`
    - `async verify(token: str, *, now: datetime) -> str | None`, returning the email
    - `async get(email: str) -> AccessRequestRow | None`
    - `async position(row: AccessRequestRow) -> int`
    - `async snapshot(*, now: datetime) -> QueueSnapshot`

- [ ] **Step 1: Write the failing tests.** Use a fixed `NOW` and a `request(repo, email, token, now=NOW)` helper that calls `request_access` with `{"email": email, "verification_url": token}`.

```python
async def test_request_saves_one_pending_row_and_one_job(repo, sessions):
    results = await asyncio.gather(
        request(repo, "User@X.com", "t1"), request(repo, "user@x.com", "t2")
    )
    assert sorted(results) == [False, True]
    assert (await repo.get("USER@x.com")).status is AccessStatus.PENDING
    assert len(await all_jobs(sessions)) == 1


async def test_simultaneous_clicks_queue_once_and_both_succeed(repo):
    await request(repo, "a@x.com", "t1")
    emails = await asyncio.gather(
        repo.verify("t1", now=NOW), repo.verify("t1", now=NOW + timedelta(seconds=1))
    )
    assert emails == ["a@x.com", "a@x.com"]
    assert (await repo.snapshot(now=NOW)).waiting == 1


async def test_expired_link_is_rejected_and_can_be_requested_again(repo, sessions):
    await request(repo, "a@x.com", "t1")
    await set_row(sessions, "a@x.com", token_expires_at=NOW)
    assert await repo.verify("t1", now=NOW) is None
    assert await request(repo, "a@x.com", "t2") is True
    assert await repo.verify("t2", now=NOW) == "a@x.com"


async def test_old_link_does_not_affect_a_newer_request(repo, sessions):
    await request(repo, "a@x.com", "old")
    await set_row(sessions, "a@x.com", status=AccessStatus.EXPIRED)
    await request(repo, "a@x.com", "new")
    assert await repo.verify("old", now=NOW) is None
    assert (await repo.get("a@x.com")).status is AccessStatus.PENDING


@pytest.mark.parametrize("status", ["queued", "activating", "active"])
async def test_request_does_not_change_a_live_request(repo, sessions, status):
    await request(repo, "a@x.com", "t1")
    await set_row(sessions, "a@x.com", status=AccessStatus(status))
    assert await request(repo, "a@x.com", "t2") is False
    assert (await repo.get("a@x.com")).token == "t1"


async def test_position_puts_the_activating_user_first(repo, sessions):
    for offset, name in enumerate(["a", "b", "c"]):
        await request(repo, f"{name}@x.com", name)
        await repo.verify(name, now=NOW + timedelta(seconds=offset))
    await set_row(sessions, "a@x.com", status=AccessStatus.ACTIVATING)
    assert await repo.position(await repo.get("a@x.com")) == 1
    assert await repo.position(await repo.get("c@x.com")) == 3
```

Put `set_row(sessions, email, **values)` and `all_jobs(sessions)` in `tests/queue/helpers.py`; later tasks use them.

- [ ] **Step 2: Run** `uv run pytest tests/queue/test_requests.py`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement the repository.** Each method opens its own session and transaction.
  - `request_access`: `INSERT ... ON CONFLICT (email) DO UPDATE ... WHERE status IN ('expired', 'failed') OR (status = 'pending' AND token_expires_at <= now) RETURNING id`. The update resets every column to a new request. When a row is returned, insert the verification job (`next_attempt_at` and `created_at` are `now`) and call `pg_notify(EMAIL_CHANNEL, '')` in the same transaction.
  - `verify`: update to `queued` where the token matches, status is `pending`, and `token_expires_at` is null or later than `now`. When a row changes, call `pg_notify(QUEUE_CHANNEL, '')`. Otherwise return the email only if a row with that token is `queued`, `activating` or `active`.
  - `position`: 1 plus the number of `activating` or `queued` rows ahead. `activating` comes first, then `(queued_at, id)`.
  - `snapshot`: `active_since` holds `activated_at` of `active` rows; `waiting` counts `queued` and `activating`; `recent_additions` holds every `added_at` later than `now` minus 24 hours, oldest first. Read them in one statement or one repeatable-read transaction.

- [ ] **Step 4: Run** the tests and the full check. Expected: PASS.

- [ ] **Step 5: Commit** `feat(api): store access requests in postgres`

---

### Task 3: Worker status changes

**Files:**
- Modify: `src/services/queue/requests.py`, `src/services/queue/spotify/models.py`
- Test: `tests/queue/test_worker_transitions.py`

**Interfaces:**
- Consumes: Task 2 repository; existing `SpotifyUser` (`id`, `name`, `email`, `client_id`, `created_at`)
- Produces, on `AccessRequestRepository`:
  - `async get_tracked(emails: Collection[str]) -> list[AccessRequestRow]`: rows with those emails, plus all `activating` and `active` rows
  - `async claim_next(*, listed: Collection[str], user_limit: int, daily_add_limit: int, now: datetime) -> AccessRequestRow | None`
  - `async activate(user: SpotifyUser, *, from_status: AccessStatus, notify: bool, now: datetime) -> bool`
  - `async adopt(user: SpotifyUser) -> bool`
  - `async requeue(email: str, *, next_attempt_at: datetime | None = None) -> bool`
  - `async expire(email: str) -> bool`
- `SpotifyUser.email` becomes a plain `str`, lowercased when parsed and not validated

- [ ] **Step 1: Write the failing tests.** Add `queue_user(repo, email, at)` to `helpers.py`, which requests and verifies. Add `spotify_user(email, created_at=NOW)`.

```python
async def test_claim_takes_users_in_order_until_slots_are_reserved(repo):
    for offset, email in enumerate(["a@x.com", "b@x.com", "c@x.com"]):
        await queue_user(repo, email, NOW + timedelta(seconds=offset))
    claims = [
        await repo.claim_next(listed=["other@x.com"], user_limit=3, daily_add_limit=5, now=LATER)
        for _ in range(3)
    ]
    assert [c and c.email for c in claims] == ["a@x.com", "b@x.com", None]


async def test_claim_counts_a_listed_active_user_once(repo):
    await repo.adopt(spotify_user("a@x.com"))
    await queue_user(repo, "b@x.com", NOW)
    assert await repo.claim_next(listed=["a@x.com"], user_limit=2, daily_add_limit=5, now=LATER)


async def test_requeue_keeps_place_and_deferral_lets_others_pass(repo):
    await queue_user(repo, "a@x.com", NOW)
    await queue_user(repo, "b@x.com", NOW + timedelta(seconds=1))
    await repo.claim_next(listed=[], user_limit=1, daily_add_limit=5, now=LATER)
    await repo.requeue("a@x.com", next_attempt_at=LATER + timedelta(minutes=10))
    assert await repo.position(await repo.get("a@x.com")) == 1
    claimed = await repo.claim_next(listed=[], user_limit=1, daily_add_limit=5, now=LATER)
    assert claimed.email == "b@x.com"


async def test_activation_saves_exactly_one_email(repo, sessions):
    await queue_user(repo, "a@x.com", NOW)
    await repo.claim_next(listed=[], user_limit=1, daily_add_limit=5, now=LATER)
    user = spotify_user("A@x.com")
    args = dict(from_status=AccessStatus.ACTIVATING, notify=True, now=LATER)
    assert await repo.activate(user, **args) is True
    assert await repo.activate(user, **args) is False
    kinds = [job.kind for job in await all_jobs(sessions)]
    assert kinds.count(EmailKind.ONBOARDED) == 1


async def test_daily_limit_counts_users_who_already_left(repo, sessions):
    for name in ["a", "b"]:
        await repo.adopt(spotify_user(f"{name}@x.com", created_at=NOW))
        await repo.expire(f"{name}@x.com")
    await queue_user(repo, "c@x.com", NOW)
    limits = dict(listed=[], user_limit=5, daily_add_limit=2)
    assert await repo.claim_next(**limits, now=NOW + timedelta(hours=23)) is None
    assert await repo.claim_next(**limits, now=NOW + timedelta(hours=24))
```

- [ ] **Step 2: Run** `uv run pytest tests/queue/test_worker_transitions.py`. Expected: FAIL, methods missing.

- [ ] **Step 3: Implement.**
  - `claim_next`: occupied is `len(listed)` plus the `activating` and `active` rows whose email is not in `listed`. Recent additions are the `user_additions` rows with `added_at` later than `now` minus 24 hours, plus the `activating` rows. If either reaches its limit, return `None`. Otherwise select the first `queued` row by `(queued_at, id)` whose `next_attempt_at` is null or not after `now`, `FOR UPDATE SKIP LOCKED`, and set `activating`. Commit before returning.
  - `activate`: conditional on email and `from_status`. Sets `activated_at = user.created_at` and inserts a `user_additions` row with the same time. With `notify`, inserts an `onboarded` job with `{"email": email}` and notifies `EMAIL_CHANNEL`, in the same transaction and only if the row changed.
  - `adopt`: inserts an `active` row with `requested_at = user.created_at`, doing nothing on conflict. If it inserts, it also adds a `user_additions` row.
  - `requeue`: conditional on `activating`.
  - `expire`: conditional on `active`.

- [ ] **Step 4: Run** the tests and the full check. Expected: PASS.

- [ ] **Step 5: Commit** `feat(api): add worker transitions for access requests`

---

### Task 4: Spotify user client

**Files:**
- Create: `src/services/queue/spotify/users.py`, `tests/queue/test_spotify_users.py`
- Modify: `src/services/queue/errors.py`, `src/services/queue/spotify/http.py` (add `status: int` to `SpotifyHttpResponse`), `src/services/queue/spotify/manager.py` (import change only)

**Interfaces:**
- Consumes: `SpotifyHttpClient`, `SpotifyAccessTokenProvider` (move this protocol here from `manager.py`, and import it there until Task 8)
- Produces:
  - Errors extending `SpotifyUserManagementError`:

| Error | Meaning |
|---|---|
| `SpotifyUnavailableError` | Refused, not about this user, including the daily limit |
| `SpotifyUnrecognizedError` | A 4xx we have not identified |
| `SpotifyOutcomeUnknownError` | The change may or may not have been applied |

  - `SpotifyUserClient(http, tokens, app_client_id: str)` with `async list_users() -> list[SpotifyUser]`, `async add_user(email: str) -> SpotifyUser` and `async remove_user(user_id: str) -> None`
  - `build_spotify_user_client(http, tokens, spotify: SpotifyConfig) -> SpotifyUserClient`

- [ ] **Step 1: Read `docs/spotify-user-management-api.md`** at the repository root. It lists the captured responses. Do not call the live API: it allows only 5 additions per 24 hours, shared with real users.

- [ ] **Step 2: Write the failing tests** using a real `aiohttp` test server, with the client's base URL as an overridable constructor argument.

```python
@pytest.mark.parametrize(
    ("status", "error"),
    [
        (401, SpotifyUnavailableError),
        (403, SpotifyUnavailableError),
        (429, SpotifyUnavailableError),
        (409, SpotifyOutcomeUnknownError),
        (400, SpotifyUnrecognizedError),
        (500, SpotifyOutcomeUnknownError),
        (503, SpotifyOutcomeUnknownError),
    ],
)
async def test_add_user_classifies_failures(spotify_server, status, error):
    client = spotify_server(status=status, body="nope")
    with pytest.raises(error):
        await client.add_user("a@x.com")
```

Add these with the same fixture:
  - `test_add_user_timeout_is_unknown`: the server sleeps past the session timeout; expects `SpotifyOutcomeUnknownError`.
  - `test_add_user_unreadable_success_is_unknown`: status 200 with body `not json`; expects `SpotifyOutcomeUnknownError`.
  - `test_add_user_without_token_is_unavailable`: the token provider raises `SpotifyTokenError`; expects `SpotifyUnavailableError` and no request received.
  - `test_list_accepts_malformed_emails`: a listed user with the email `not-an-email` is returned.
  - `test_added_user_may_have_an_empty_id`: a 200 response with `"id": ""` is returned as a user.
  - `test_remove_missing_user_succeeds`: status 404; returns without error.

- [ ] **Step 3: Run** `uv run pytest tests/queue/test_spotify_users.py`. Expected: FAIL, module not found.

- [ ] **Step 4: Implement**, using the URLs from `manager.py` and no caching. Get the token before sending so its failure is never "unknown". Log the status and body of unrecognized responses at error level. `list_users` and `remove_user` raise `SpotifyUserManagementError` for any failure other than a 404 on removal.

- [ ] **Step 5: Run** the tests and the full check. Expected: PASS.

- [ ] **Step 6: Commit** `feat(api): classify spotify user management failures`

---

### Task 5: Worker cycle

**Files:**
- Create: `src/services/queue/processor.py`, `tests/queue/test_processor.py`
- Modify: `tests/queue/helpers.py`

**Interfaces:**
- Consumes: Task 3 repository methods, Task 4 client and errors, `SessionTerminator` protocol (`async end_all_sessions(email: str) -> None`; define it here)
- Produces: `QueueProcessor(requests, spotify, sessions, *, user_limit: int, daily_add_limit: int, access_duration: timedelta, poll_interval: float, now_factory: Callable[[], datetime])` with `async run_cycle() -> float`, returning seconds until the next cycle. `RECHECK_DELAY = 30.0`.

- [ ] **Step 1: Write a `FakeSpotify`** in `helpers.py` with the client's three methods, over a `users: dict[str, SpotifyUser]`. It has `limit: int` (raises `SpotifyUnavailableError` when full), `errors: dict[str, Exception]` by email, and `applies_before_error: bool`, which adds the user before raising. `now` is adjustable in the tests.

- [ ] **Step 2: Write the failing tests.** `status_of(email)` reads the row's status.

```python
@pytest.mark.parametrize("applied", [True, False])
async def test_crash_during_activation_recovers(env, applied):
    await env.queue("a@x.com")
    env.spotify.applies_before_error = applied
    env.spotify.errors["a@x.com"] = asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVATING

    env.spotify.errors.clear()
    await env.new_processor().run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    assert await env.onboarded_emails() == ["a@x.com"]


async def test_unknown_outcome_waits_for_a_new_list(env):
    await env.queue("a@x.com")
    env.spotify.errors["a@x.com"] = SpotifyOutcomeUnknownError()
    assert await env.processor.run_cycle() == RECHECK_DELAY
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVATING


async def test_unrecognized_error_does_not_block_the_line(env):
    await env.queue("bad@x.com", "good@x.com")
    env.spotify.errors["bad@x.com"] = SpotifyUnrecognizedError()
    await env.processor.run_cycle()
    await env.processor.run_cycle()
    assert await env.status_of("good@x.com") is AccessStatus.ACTIVE
    assert await env.status_of("bad@x.com") is AccessStatus.QUEUED


async def test_long_outage_keeps_everyone_in_order(env):
    await env.queue("a@x.com", "b@x.com")
    env.spotify.errors = {e: SpotifyUnavailableError() for e in ["a@x.com", "b@x.com"]}
    for _ in range(20):
        await env.processor.run_cycle()
    assert await env.position("a@x.com") == 1
    assert await env.position("b@x.com") == 2


async def test_slot_taken_in_the_dashboard_after_the_list(env):
    await env.queue("a@x.com")
    env.spotify.limit = 0
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED


async def test_expired_user_is_evicted_and_the_next_is_admitted(env):
    env.spotify.add_existing("old@x.com", created_at=NOW - timedelta(hours=25))
    await env.queue("new@x.com")
    env.processor = env.new_processor(user_limit=1)
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.EXPIRED
    assert await env.status_of("new@x.com") is AccessStatus.ACTIVE
    assert env.ended_sessions == ["old@x.com"]


async def test_eviction_retries_when_ending_sessions_fails(env):
    env.spotify.add_existing("old@x.com", created_at=NOW - timedelta(hours=25))
    env.fail_ending_sessions = True
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.ACTIVE
    env.fail_ending_sessions = False
    await env.processor.run_cycle()
    assert await env.status_of("old@x.com") is AccessStatus.EXPIRED


async def test_active_user_missing_once_is_kept(env):
    env.spotify.add_existing("a@x.com", created_at=NOW)
    await env.processor.run_cycle()
    env.spotify.users.clear()
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.ACTIVE
    await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.EXPIRED


async def test_leftover_access_is_removed_without_losing_the_new_request(env):
    env.spotify.add_existing("a@x.com", created_at=NOW - timedelta(hours=1))
    await env.request("a@x.com")
    await env.processor.run_cycle()
    assert "a@x.com" not in env.spotify.users
    assert await env.status_of("a@x.com") is AccessStatus.PENDING


async def test_failed_list_changes_nothing(env):
    await env.queue("a@x.com")
    env.spotify.list_error = SpotifyUserManagementError()
    with pytest.raises(SpotifyUserManagementError):
        await env.processor.run_cycle()
    assert await env.status_of("a@x.com") is AccessStatus.QUEUED
```

- [ ] **Step 3: Run** `uv run pytest tests/queue/test_processor.py`. Expected: FAIL, module not found.

- [ ] **Step 4: Implement `run_cycle`** in the spec's order: list, reconcile, evict, fill.
  - **Reconcile** follows the spec's rules table. Keep the set of active emails missing last cycle on the instance, and expire those missing again. For `queued` users found on Spotify, activate with `notify=True`; for `pending` and `failed`, `notify=False`.
  - **Evict** listed users whose `created_at + access_duration <= now`, using the id from the list (the add response has an empty id): `remove_user`, `end_all_sessions`, `expire`. If a user already missing from Spotify is `active` and past their time, end their sessions and expire them too, without waiting for a second cycle. A failure for one user is logged and does not stop the others.
  - The working list has one entry per listed user, and may hold the same email twice, because Spotify treats different case as different users. Remove one entry per removed user.
  - Drop an email from the working list only after `remove_user` succeeds, including for leftover access.
  - **Fill** by looping on `claim_next` with the working list:

| Result of `add_user` | Action | Continue filling |
|---|---|---|
| Success | `activate(from_status=ACTIVATING, notify=True)` | Yes |
| `SpotifyUnavailableError` | `requeue` | No |
| `SpotifyUnrecognizedError` | `requeue`, deferred by `2 * poll_interval` | No |
| `SpotifyOutcomeUnknownError` | Leave as `activating` | No; return `RECHECK_DELAY` |

  - Return `poll_interval` in every other case.

- [ ] **Step 5: Run** the tests and the full check. Expected: PASS.

- [ ] **Step 6: Commit** `feat(api): reconcile and fill the queue from postgres`

---

### Task 6: Email dispatcher

**Files:**
- Create: `src/services/queue/dispatcher.py`, `tests/queue/test_dispatcher.py`
- Modify: `tests/queue/helpers.py`

**Interfaces:**
- Consumes: Task 1 models
- Produces:
  - `EmailSender` protocol: `async send_async(*, to: str, template_id: str, variables: dict[str, str], idempotency_key: str) -> None`
  - `ResendEmailSender(api_key: str)`, passing `{"idempotency_key": ...}` as the options argument of `resend.Emails.send_async`
  - `EmailDispatcher(sessions, sender, *, link_ttl: timedelta, now_factory)` with `async send_due() -> float`, returning seconds until the next run. `EMAIL_POLL_INTERVAL = 30.0`.

- [ ] **Step 1: Write the failing tests** with a `RecordingSender` in `helpers.py` (Task 7 uses it) that keeps calls and raises `error` when set. `later(delta)` moves the clock.

```python
async def test_sending_starts_the_link_timer(env):
    await env.request("a@x.com")
    env.later(timedelta(minutes=5))
    await env.dispatcher.send_due()
    assert (await env.row("a@x.com")).token_expires_at == env.now + timedelta(minutes=15)


async def test_failed_send_is_retried_with_the_same_key(env):
    await env.request("a@x.com")
    env.sender.error = RuntimeError("resend down")
    await env.dispatcher.send_due()
    env.sender.error = None
    env.later(timedelta(minutes=1))
    await env.dispatcher.send_due()
    first, second = env.sender.calls
    assert first == second
    await env.dispatcher.send_due()
    assert len(env.sender.calls) == 2


async def test_undeliverable_verification_allows_a_new_request(env):
    await env.request("a@x.com")
    env.sender.error = RuntimeError("bounced")
    env.later(timedelta(minutes=15))
    await env.dispatcher.send_due()
    assert (await env.row("a@x.com")).status is AccessStatus.FAILED
    assert await env.request("a@x.com") is True


async def test_crash_while_sending_leaves_the_job_due(env):
    await env.request("a@x.com")
    env.sender.error = asyncio.CancelledError()
    with pytest.raises(asyncio.CancelledError):
        await env.dispatcher.send_due()
    env.sender.error = None
    await env.dispatcher.send_due()
    assert (await env.jobs())[0].status is EmailJobStatus.SENT


async def test_one_bad_job_does_not_stop_others(env):
    await env.request("bad@x.com")
    await env.request("good@x.com")
    env.sender.failing = {"bad@x.com"}
    await env.dispatcher.send_due()
    assert [c.to for c in env.sender.delivered] == ["good@x.com"]
```

- [ ] **Step 2: Run** `uv run pytest tests/queue/test_dispatcher.py`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `send_due`.** Loop until no job is due. Each job uses one transaction: select it `FOR UPDATE SKIP LOCKED`, send it within `asyncio.timeout(15)`, record the result, commit. Holding this transaction during the send is intended: a crash releases the job. The "no open transaction" constraint applies to Spotify only. Always return `EMAIL_POLL_INTERVAL`.
  - Templates: `verification` uses `email-verification`; `onboarded` uses `onboarded-email`. The idempotency key is `access-email-{job.id}`.
  - Verification sent: set `token_expires_at = now + link_ttl` where the request is still `pending`.
  - Failure: add 1 to `attempts` and wait `min(30 * 2 ** (attempts - 1), 3600)` seconds.
  - After a failed attempt, give up when `now - created_at` is at least 15 minutes for `verification` or 20 hours for `onboarded`. Set the job `failed` and, for verification, set the request `failed` where it is still `pending`.

- [ ] **Step 4: Run** the tests and the full check. Expected: PASS.

- [ ] **Step 5: Commit** `feat(api): send access emails from saved jobs`

---

### Task 7: Worker process

**Files:**
- Create: `src/services/queue/lease.py`, `src/worker.py`, `tests/queue/test_worker.py`
- Modify: `src/core/config.py` (add `daily_add_limit: PositiveInt = 5` to `QueueConfig`)

**Interfaces:**
- Consumes: `QueueProcessor.run_cycle`, `EmailDispatcher.send_due`, `QUEUE_CHANNEL`, `EMAIL_CHANNEL`, `SpotifyTokenProvider.seed_token`
- Produces:
  - `hold_worker_lease(config: PostgresConfig, listeners: Mapping[str, Callable[[], None]])`, an async context manager yielding an `asyncio.Event` that is set when the connection is lost
  - `run_repeatedly(step: Callable[[], Awaitable[float]], wake: asyncio.Event, *, error_delay: float) -> None`
  - `run_worker(config: PostgresConfig, processor, dispatcher, *, on_leader: Callable[[], Awaitable[None]]) -> None`, raising `WorkerLeaseLostError` (defined in `lease.py`) when the lease is lost
  - `python -m src.worker`

- [ ] **Step 1: Write the failing tests.** Steps passed in are small recording functions; `eventually(predicate)` polls for up to 5 seconds.

```python
async def test_only_one_worker_holds_the_lease(postgres_config):
    order = []
    release = asyncio.Event()

    async def worker(name):
        async with hold_worker_lease(postgres_config, {}):
            order.append(name)
            await release.wait()

    first = asyncio.create_task(worker("first"))
    await eventually(lambda: order == ["first"])
    second = asyncio.create_task(worker("second"))
    await asyncio.sleep(0.3)
    assert order == ["first"]
    release.set()
    await asyncio.gather(first, second)
    assert order == ["first", "second"]


async def test_killed_connection_reports_the_lease_lost(postgres_config, sessions):
    async with hold_worker_lease(postgres_config, {}) as lost:
        await kill_lease_connection(sessions)
        await asyncio.wait_for(lost.wait(), timeout=5)


async def test_clicking_a_link_wakes_the_worker(postgres_config, repo):
    woken = asyncio.Event()
    async with hold_worker_lease(postgres_config, {QUEUE_CHANNEL: woken.set}):
        await queue_user(repo, "a@x.com", NOW)
        await asyncio.wait_for(woken.wait(), timeout=5)
```

Also add:
  - `test_link_clicked_while_worker_is_down`: queue a user, then start `run_worker` with a real processor and `FakeSpotify`; the user becomes `active`.
  - `test_loop_continues_after_an_error`: a step that raises once is called again after `error_delay`.
  - `test_wake_during_a_step_is_not_lost`: setting `wake` while a step runs starts the next step immediately, despite a returned delay of 300.

- [ ] **Step 2: Run** `uv run pytest tests/queue/test_worker.py`. Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the lease** on a dedicated `asyncpg` connection built from the config's fields. The SQLAlchemy URL scheme does not work with `asyncpg`.
  - Take `pg_advisory_lock` with a fixed key constant and no command timeout, then add the listeners.
  - Set the event from `add_termination_listener`, and also when a `SELECT 1` every 10 seconds fails or takes over 5 seconds, which catches dead network connections.

- [ ] **Step 4: Implement the worker.**
  - `run_repeatedly` clears `wake` before each step, then waits for `wake` or the returned delay. It logs exceptions and uses `error_delay`. Cancellation passes through.
  - `run_worker` takes the lease, awaits `on_leader`, then runs both loops until cancelled or the lease is lost. Losing the lease cancels both loops before raising. Use `error_delay=30`.
  - `main` builds the database engine, Redis client, `ClientSession(timeout=ClientTimeout(total=15))`, token provider, user client, session cache, processor and dispatcher. `on_leader` seeds the refresh token. SIGTERM and SIGINT cancel the worker and exit with 0. A lost lease exits with 1.

- [ ] **Step 5: Run** the tests and the full check. Expected: PASS.

- [ ] **Step 6: Commit** `feat(api): run the queue in a single separate worker`

---

### Task 8: Switch the API over

**Files:**
- Rewrite: `src/services/queue/service.py`, `src/services/queue/__init__.py`
- Modify: `src/services/queue/models.py`, `src/services/queue/errors.py`, `src/services/queue/spotify/__init__.py`, `src/routes/queue.py`, `src/server.py`, `src/core/config.py`, `src/services/spotify/cache.py`, `web/src/features/session/components/AccessNotices.tsx` (from the repository root)
- Delete: `src/services/queue/{repository,lock,email,worker}.py`, `src/services/queue/spotify/manager.py`
- Test: `tests/queue/test_service.py`, `tests/test_session_cache.py`

**Interfaces:**
- Consumes: Task 2 repository, existing `SpotifyUserValidator.user_exists`
- Produces: `QueueService(requests, user_validator, *, user_limit: int, daily_add_limit: int, access_duration: timedelta, verification_url_template: str, token_factory, now_factory)` with `request_access(email) -> None`, `verify_access(token) -> str`, `get_user_status(email) -> QueueUserStatus | None` and `get_queue_overview() -> QueueOverview`

- [ ] **Step 1: Save the current schema** for comparison: `uv run python -m src.openapi > "$TMPDIR/openapi-before.json"`.

- [ ] **Step 2: Write the failing tests.** The validator is a small fake with a set of known emails.

```python
async def test_status_follows_the_user_through_the_queue(env):
    assert await env.service.get_user_status("a@x.com") is None
    await env.service.request_access("A@x.com")
    assert (await env.status("a@x.com")).status == "confirmation_pending"
    await env.service.verify_access(env.token)
    assert (await env.status("a@x.com")).position == 1
    await env.set_row("a@x.com", status=AccessStatus.ACTIVATING)
    assert (await env.status("a@x.com")).status == "in_queue"
    await env.set_row("a@x.com", status=AccessStatus.ACTIVE, activated_at=NOW)
    assert (await env.status("a@x.com")).end_time == NOW + timedelta(hours=24)


@pytest.mark.parametrize("status", [AccessStatus.EXPIRED, AccessStatus.FAILED])
async def test_finished_requests_report_no_status(env, status):
    await env.service.request_access("a@x.com")
    await env.set_row("a@x.com", status=status)
    assert await env.status("a@x.com") is None


async def test_unknown_spotify_user_is_not_saved(env):
    with pytest.raises(UnknownUserError):
        await env.service.request_access("nobody@x.com")
    assert await env.row("nobody@x.com") is None


async def test_overview_estimates_the_next_opening(env):
    await env.activate("a@x.com", at=NOW - timedelta(hours=1))
    overview = await env.service_with(user_limit=1).get_queue_overview()
    assert (overview.filled_slots, overview.open_slots) == (1, 0)
    assert overview.next_available_time == NOW + timedelta(hours=23)
```

Also add `test_status_is_none_after_the_link_expires` here, `test_estimate_waits_for_the_daily_limit` (5 users added an hour ago and since expired, one queued: the estimate is `NOW + 23 hours`), `test_overview_has_no_open_slots_once_the_daily_limit_is_reached` (the same 5 additions with nobody queued: `open_slots` is 0 and `next_available_time` is `NOW + 23 hours`), and `test_sessions_end_regardless_of_email_case` in `tests/test_session_cache.py`: a session created for `User@X.com` is gone after `end_all_sessions("user@x.com")`.

- [ ] **Step 3: Run** both files. Expected: FAIL.

- [ ] **Step 4: Rewrite the service.**
  - Keep the existing start-time estimate as a function of `active_since`, the position and `now`. If there are more active users than slots, use only the latest `user_limit` end times.
  - Each estimated start is also no earlier than 24 hours after the addition `daily_add_limit` places before it. Count each estimated start as an addition when working out the next.
  - `QueueOverview` holds `num_active: int`, `num_queued: int`, `user_limit`, `additions_left: int` (the daily limit minus recent additions, at least 0) and `next_available_time`. It keeps its three properties, redefined so that the daily limit counts. With `openings = min(user_limit - num_active, additions_left)`, at least 0:
    - `open_slots = max(0, openings - num_queued)`
    - `filled_slots = user_limit - open_slots`
    - `num_waiting = max(0, num_queued - openings)`
  - `next_available_time` is the estimate for position `num_queued + 1` when `open_slots` is 0, otherwise `None`.
  - `QueuedUserStatus` keeps `position` and `start_time`; `ActiveUserStatus` keeps `end_time`.
  - The verification URL template is unchanged: `/api/queue/verifications/{token}` on the frontend URL. Tokens use `secrets.token_urlsafe(32)`.

- [ ] **Step 5: Switch the wiring.**
  - Routes call the new names. Remove the `UnknownUserError` branch from `verify_email`; clicking no longer checks Spotify. Remove the now unused `unknown_user` entry from `web/src/features/session/components/AccessNotices.tsx`, then run `bunx biome ci && bun run typecheck` from `web`.
  - `server.py` no longer builds the token provider, user manager, emailer, session cache or worker, and no longer seeds the token.
  - Remove `spotify_users_ttl` and `retry_limit` from `QueueConfig`, and `QueueLockError` from `errors.py`.
  - Lowercase the email in `SpotifyCache._build_session_key_from_email`.
  - Delete the files listed above.

- [ ] **Step 6: Verify.** Run the full check. Then:
  - `uv run python -m src.openapi | diff "$TMPDIR/openapi-before.json" -` prints nothing.
  - `grep -rnE "DistributedLock|QueueRepository|SpotifyUserManager\b|active_users|queued_users" src` prints nothing.

- [ ] **Step 7: Commit** `refactor(api): serve the access queue from postgres`

---

### Task 9: Deployment

**Files:**
- Modify: `compose.yaml`, `compose.override.yaml`, `TODO.md` (repository root)

**Interfaces:**
- Consumes: `python -m src.worker`

- [ ] **Step 1: Add the `worker` service** to `compose.yaml`: the API's image, platform, `env_file`, `restart`, `depends_on` and networks, with `command: [".venv/bin/python", "-m", "src.worker"]` and no ports. Remove `container_name` from `api` and leave it off `worker`. In `compose.override.yaml`, give `worker` the API's build and environment.

- [ ] **Step 2: Update `TODO.md`.** Change the rate-limit item to "Move rate limiting data to Redis. Required before running more than one API instance." Add "Make Spotify refresh token renewal crash-safe."

- [ ] **Step 3: Validate** with `docker compose -f compose.yaml config --quiet && docker compose config --quiet`, from the repository root. Expected: exit 0 and no output.

- [ ] **Step 4: Check the images locally** with the owner's approval, because the worker acts on whichever Spotify app `.env` names. Start the stack, confirm one worker logs that it holds the lease, start a second with `docker compose up -d --scale worker=2`, and confirm it waits. Stop the first and confirm the second takes over.

- [ ] **Step 5: Commit** `chore: deploy the queue worker as its own service`

## Deployment notes

- CI already applies migrations before starting containers, and the new tables do not affect the running version. The existing `up -d` command starts the worker.
- On its first cycle the worker imports active users from Spotify. Users waiting in Redis and unclicked links are dropped, as agreed.
- Old Redis keys under `queue:` are unused except `queue:access_token` and `queue:refresh_token`. **Do not delete the refresh token.**
