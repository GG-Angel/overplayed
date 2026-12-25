# Zustand for client state

Status: awaiting approval.

## Why

Browser-only state is spread over three React context providers, two hooks and an effect that keeps two of the providers in step. The rules for swiping (record, undo, shuffle, what counts as unsaved) have no file of their own and can only be tested through the browser.

Zustand puts those rules in two small stores. This is about clearer code: no speed gain is expected.

## Goals

- Each playlist's swipe session lives in one store that can be tested without React.
- The "Leave without submitting?" state lives in a store instead of a provider.
- `AuthProvider` is removed.
- Pages look and behave as they do today, except for the change under "Requested access".

## Non-goals

- Moving server data out of TanStack Query. The playlist, its tracks and the logged-in user stay there.
- Moving state that only one component uses, such as the volume, open menus and playlist sorting.
- Changing what is saved in the browser. Existing keys and formats stay, so nobody loses a swipe session in progress.

## Approaches considered

| Approach for the swipe session     | Trade-off                                                                                                                                                |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leave it in React state            | Least change, but the swipe rules stay split between hooks and a provider.                                                                               |
| **One store per playlist (chosen)** | The rules sit in one testable file, and React still discards the session when you leave the playlist. It needs a small context to hand the store to pages. |
| One global store                   | No context, but it must be reset by hand. A missed reset could carry one playlist's cuts into another.                                                   |

Zustand recommends the chosen approach for [state that belongs to a route](https://zustand.docs.pmnd.rs/learn/guides/nextjs).

## Swipe session

`web/src/features/swipe/store/swipeStore.ts` exports `createSwipeStore(initialSwipes)`, built with `createStore` from `zustand/vanilla`.

| State             | Starts as                                             |
| ----------------- | ----------------------------------------------------- |
| `swipes`          | `initialSwipes`                                       |
| `options`         | back up removed tracks: on; remove from likes: off    |
| `shuffledIndices` | empty                                                 |
| `hasSubmitted`    | `false`                                               |

| Action                      | Effect                                                                   |
| --------------------------- | ------------------------------------------------------------------------ |
| `recordSwipe(swipe)`        | Adds a swipe.                                                            |
| `undoSwipe()`               | Removes the last swipe.                                                  |
| `shuffle(trackCount)`       | Shuffles the tracks not swiped yet. Swiped tracks keep their positions.  |
| `toggleBackup()`            | Flips the backup option.                                                 |
| `toggleRemoveFromLikes()`   | Flips the liked songs option.                                            |
| `markSubmitted()`           | Sets `hasSubmitted`.                                                     |

The same file exports two plain functions for values worked out from the state:

- `splitSwipes(swipes)` returns `{ likes, dislikes }`. Components select `swipes` and call this while rendering. It isn't used as a selector, because it returns new arrays each time and Zustand would re-render endlessly.
- `hasUnsavedCuts(state)` is true when there is at least one dislike and `hasSubmitted` is false.

`SwipeProvider` still loads the playlist and tracks and shows the loading and error screens. It then reads the saved swipes, creates the store once with `useState`, and works out the track order: saved swipes first, then the remaining tracks, with `shuffledIndices` applied.

Pages read from two hooks in `SwipeContext.ts`:

- `useSwipeStore(selector)` for the session.
- `useSwipeContext()` for `playlist`, `tracks`, `tracksLoaded` and `hasLoadedAllTracks`.

`useSwipes.ts` and `useShuffleTracks.ts` are deleted, along with `recordSwipes`, which nothing uses.

Saving to `sessionStorage` stays in `useDebouncedStorage`. Zustand's `persist` middleware would change the saved format and has no built-in delay between writes.

## Leaving with unsaved cuts

`web/src/features/swipe/store/unsavedCutsStore.ts` exports `useUnsavedCutsStore`, one store for the whole app. The logo and user menu need it, and they sit outside the swipe pages.

| Member                     | Behavior                                                                                 |
| -------------------------- | ---------------------------------------------------------------------------------------- |
| `hasUnsavedCuts`           | Starts `false`.                                                                          |
| `pendingNavigate`          | The navigation waiting for an answer, or `null`.                                         |
| `setHasUnsavedCuts(value)` | Updates the flag. `false` also clears `pendingNavigate`, which closes the dialog.        |
| `leave(navigate)`          | Navigates straight away, or stores the navigation if there are unsaved cuts.             |
| `stay()`                   | Clears `pendingNavigate`.                                                                |
| `proceed()`                | Clears `pendingNavigate`, then runs the navigation.                                      |

`SwipeProvider` keeps its effect that reports `hasUnsavedCuts` to this store and resets it when the swipe pages close.

The dialog moves unchanged into `web/src/features/swipe/components/LeaveDialog.tsx`, rendered next to the pages in `AppProvider`. `UnsavedCutsContext.ts` and `UnsavedCutsProvider.tsx` are deleted.

Next.js shares a global store between visitors if anything writes to it on the server. This one is only written from effects and event handlers, which run only in the browser.

## Requested access

Only the landing page reads this value, so it needs no shared state. The landing page reads it from `localStorage` in an effect after the first render, which keeps the server's HTML and the browser's first render the same. The access form and login write it with `saveToStorage`.

`AuthContext.ts` and `AuthProvider.tsx` are deleted.

**Behavior change:** if a visitor starts a login from the landing page and presses Back from Spotify, the browser may restore the page as they left it. The buttons then show their earlier layout until a reload.

## Unchanged

`ProtectedContext` stays. It guarantees that protected pages have a logged-in user, and that user is server data.

## Testing

- **New unit tests for the swipe store:** recording and undoing, shuffling without moving swiped tracks, and `hasUnsavedCuts` before and after submission.
- **New unit tests for the unsaved cuts store:** leaving with and without cuts, staying, proceeding, and the dialog closing when the flag clears.
- **New browser test:** the landing page shows "Log in with Spotify" to a visitor who has requested access.
- **Existing browser tests must pass without edits.** They cover the dialog, Back, refreshing, and swipes and options surviving between pages.

## Delivery

One pull request from `gg-angel/zustand`, with a commit for each part: requested access, unsaved cuts, swipe session. The only new dependency is `zustand` 5.
