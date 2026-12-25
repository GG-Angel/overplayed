# Next.js routes, phase 2

Status: approved.

## Why

Phase 1 put the React app inside Next.js but still runs it entirely in the browser. The HTML is empty, so visitors see nothing until the JavaScript has downloaded and run. Every URL goes through one catch-all page, and React Router picks the screen.

Phase 2 makes each page a Next.js route. That gives new visitors a faster first page and leaves one router to maintain. The access request form also moves to React Hook Form.

Measured on the phase 1 production build, on a simulated slow phone and connection:

| Page      | First content appears | JavaScript downloaded |
| --------- | --------------------- | --------------------- |
| `/`       | 2.3 to 2.5 s          | 300 KB                |
| `/access` | about 2.3 s           | 366 KB                |

These come from three runs per page in Playwright's Chromium: a 390 × 844 screen, a processor slowed 4 times, 150 ms latency and 1.6 Mbit/s down. The visitor is logged out and API calls get instant fake answers. JavaScript is counted, compressed, until 1.5 s after the heading appears, so it includes pages loaded in advance.

## Goals

- The landing and access pages arrive as HTML with their headings and text already in it.
- Next.js handles all routing. `react-router-dom` is removed.
- Unknown URLs return a 404 status. Today they return 200.
- The access request form uses React Hook Form, with its current Zod rules.
- Pages look and behave as they do today, unless a section below says otherwise.

## Non-goals

- Loading playlists, statistics or other API data on the server. It can be added later, page by page.
- Checking login on the server. The browser check has to stay for when the API rejects a Spotify token, so a second check would add little.
- Moving other inputs to React Hook Form. The playlist search, volume slider and review toggles are not forms.
- Next.js Cache Components. It keeps pages mounted after navigation, which could submit swipes twice.
- Changes to the API, database, Compose files or login.

## Approaches considered

| Approach                                                     | Trade-off                                                                                                 |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| **Next.js routes, data loaded in the browser (chosen)**      | One router and faster first pages. Data loading, the login check and most browser tests stay as they are. |
| The same, plus playlists and statistics loaded on the server | Fewer spinners, but those pages wait on Spotify, and browser tests need a real database and a fake API.   |
| Only the landing and access pages                            | The least work, but keeps two routers.                                                                    |

## Routes

| URL                                    | Rendering                                                             |
| -------------------------------------- | --------------------------------------------------------------------- |
| `/`                                    | HTML built ahead of time                                              |
| `/access`                              | HTML built ahead of time, with the form area filled in by the browser |
| `/statistics`                          | In the browser, after the login check                                 |
| `/playlists`                           | In the browser, after the login check                                 |
| `/playlists/[playlistId]/swipe`        | In the browser, after the login check                                 |
| `/playlists/[playlistId]/swipe/review` | In the browser, after the login check                                 |
| `/playlists/[playlistId]/swipe/submit` | In the browser, after the login check                                 |

The root layout holds the providers and the navbar. Two shared layouts replace React Router's nested routes:

- **Login check.** One layout wraps statistics and all playlist pages. It keeps today's behavior: signed-out visitors start a Spotify login, once per visit.
- **Swipe session.** One layout wraps swipe, review and submit. It holds the swipes and options, so they survive moving between the three pages.

Unknown URLs show the current "Page not found" screen with the navbar, without asking for login first. Unexpected errors show the current error screen, now with the navbar above it.

Each page gets its own title:

| Page                     | Title                       |
| ------------------------ | --------------------------- |
| `/`                      | Overplayed                  |
| `/access`                | Request Access · Overplayed |
| `/statistics`            | Statistics · Overplayed     |
| `/playlists`             | Playlists · Overplayed      |
| Swipe, review and submit | Swipe · Overplayed          |

`/` and `/access` each have their own canonical URL and matching `og:url`. The other pages have neither.

## Pages built ahead of time

Some values exist only in the browser, so the HTML cannot contain them:

| Value                                                         | What the HTML shows                                             |
| ------------------------------------------------------------- | --------------------------------------------------------------- |
| Whether the visitor is logged in                              | The current loading spinners in the navbar and main button area |
| Statistics, leaderboard and availability                      | The current loading placeholders                                |
| The shuffled example cards on the landing page                | An empty space of the same height, so the page does not jump    |
| The access form, its saved email, and `?email=` and `?error=` | An empty space of about the same height                         |

The page must load without React hydration errors.

## Leaving a swipe session

A visitor with cuts that have not been submitted still gets the "Leave without submitting?" dialog, with the same text and buttons. It appears for every way out inside the app:

- the Overplayed logo;
- **Statistics** in the user menu;
- **Return Home** after a failed submission.

**Leave** continues to the page they picked. From a failed submission it replaces the submit page in the browser history, as **Return Home** does today, because opening that page submits. **Stay** closes the dialog. Logging out never shows it, and neither does moving between swipe, review and submit.

**Change:** the browser's Back and Forward buttons no longer show the dialog. Next.js can block its own links but has no supported way to block those. Swipes are already saved in the tab, so a visitor who goes back and returns keeps them. The review options and shuffled order reset, as they do today after choosing **Leave**. The option defaults are the safe ones: back up removed tracks, and leave liked songs alone. Swipes are lost only if the playlist changed or the tab was closed, and closing the tab shows no warning today either.

The dialog is shared by the navbar and the swipe pages, so its state lives in the root layout's providers. The logo uses Next.js's documented `onNavigate` pattern. **Statistics** and **Return Home** are buttons, so they check the same state before navigating. No package is needed.

## Access request form

`AccessRequestForm` uses `react-hook-form` with `zodResolver` from `@hookform/resolvers`. What stays:

- Both buttons, **Send Request** and **Check Status**, validate the email first.
- The email is first checked when the visitor leaves the field.
- **Send Request** needs a Turnstile token, and gets a new one after each attempt.
- The email is prefilled from `?email=`, or else from the last request on this browser.

**Change:** once an error is showing, it updates as the visitor types instead of waiting until they leave the field. This is React Hook Form's `onTouched` mode.

The shared `Input` component must accept React Hook Form's `ref` and still focus the field when its card is clicked. Today a passed `ref` would replace the one it uses for that.

## Testing

The current Playwright, Vitest and API tests keep passing, updated only where this document changes behavior. New browser tests:

- With JavaScript off, `/` and `/access` show their headings.
- An unknown URL returns 404 and shows "Page not found".
- Each page has its title.
- `/` and `/access` load without hydration errors.
- With unsubmitted cuts, the logo, **Statistics** and a failed submission's **Return Home** each show the dialog. **Leave** goes to the right page.
- With unsubmitted cuts, Back leaves without the dialog, and returning restores the swipes.
- Swipes and options survive going from swipe to review and back.
- Logging out from a page that needs login goes to the home page and does not start a new login.
- An email error clears once the visitor types a valid address.

Afterward, repeat the measurements above in the same way. First content must appear sooner on both pages. If either downloads more JavaScript than today, find out why before release.

## Release

Ship 1.0.0 first and check that login works with a real Spotify account. That way a login problem is not mixed up with the new routes. Do not merge phase 2 into `main` before the 1.0.0 release PR, or it becomes part of 1.0.0. Phase 2 is then a normal release with no migration or new configuration. To roll back, redeploy the previous `web` image.

## Left to the builder

- File layout, including whether page components stay in `src/views`.
- How browser-only values are read after the page loads.
- Which parts of the landing and access pages are server components.
- The order of the work, as long as each commit leaves the app working.
