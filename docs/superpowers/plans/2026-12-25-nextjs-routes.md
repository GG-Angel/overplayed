# Next.js Routes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every page a Next.js route, remove React Router, and move the access request form to React Hook Form.

**Architecture:** Thin route files in `src/app` render the page components that stay in `src/views`. Data loading and the login check stay in the browser. A small context in the root providers owns the "Leave without submitting?" dialog. Browser-only parts of `/` and `/access` load with `next/dynamic` and `ssr: false`.

**Tech Stack:** Next.js 16.5 App Router, React 19, TanStack Query, React Hook Form 7, `@hookform/resolvers` 7, Zod 4, Playwright, Vitest, Biome, Bun.

**Spec:** `docs/superpowers/specs/2026-12-25-nextjs-routes-design.md`

## Global Constraints

- Pages look and behave as they do today, unless the spec says otherwise.
- KISS: no fallbacks for rare cases, no backwards-compatibility code, no new packages beyond `react-hook-form` and `@hookform/resolvers`.
- Do not add code comments. Keep existing ones that still apply.
- No changes to the API, database, Compose files or login. No Cache Components, no login check on the server.
- Every commit leaves the app working.
- All commands run in `web/`. Checks: `bun run check`, `bunx tsc -b`, `bunx vitest run` (needs Docker), `bunx playwright test`. Do not hand-edit `src/api/generated`.
- Commit messages follow Conventional Commits and end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

- Pressing Back while the leave dialog is open: the dialog closes and does not reappear when the visitor returns. (Task 2)
- Logging out while the move to `/` is slow: no Spotify login starts. (Task 3)
- An unknown URL below a protected page, such as `/playlists/x/nope`: a 404 and no login. (Task 3)
- `/access?error=…` and `?email=` opened directly: the form area still reads them. (Task 3, existing tests)
- Refreshing on the review page: swipes are restored. (Task 2)

---

### Task 1: Access request form on React Hook Form

**Files:**
- Modify: `package.json`, `bun.lock`, `src/components/ui/Input.tsx`, `src/features/session/components/AccessRequestForm.tsx`
- Test: `e2e/access.spec.ts`

**Interfaces:**
- Produces: `Input` passes a `ref` through to its `<input>`. `AccessRequestForm` keeps its props and exported types.

- [ ] **Step 1: Add the failing test**

```ts
test("an email error clears once the address is valid", async ({ page }) => {
  await page.goto("/access");
  await emailInput(page).fill("listener@example");
  await emailInput(page).press("Tab");
  await expect(page.getByText("Enter a valid email")).toBeVisible();

  await emailInput(page).fill(EMAIL);

  await expect(page.getByText("Enter a valid email")).toBeHidden();
});
```

- [ ] **Step 2:** Run `bunx playwright test e2e/access.spec.ts`. Expected: only the new test fails.
- [ ] **Step 3:** `bun add react-hook-form @hookform/resolvers`
- [ ] **Step 4: `Input`.** Remove its own ref. The card's click handler focuses the input inside it: `event.currentTarget.querySelector("input")?.focus()`. A passed `ref` reaches the `<input>` through the spread props.
- [ ] **Step 5: `AccessRequestForm`.** `useForm` with `resolver: zodResolver(formSchema)`, `defaultValues: initialValues`, `mode: "onTouched"`. Keep `formSchema` unchanged. Both buttons go through `handleSubmit`. Keep the Turnstile state and reset, the disabled rules (pending, no email, no token) and what happens on success. Pass `disabled` to `Input` directly, not to `register`, which would clear the value.
- [ ] **Step 6:** Run all checks. Expected: all pass. Also confirm that clicking the search card on the playlists page or the email card's padding focuses the field.
- [ ] **Step 7:** Commit: `refactor(web): move the access request form to React Hook Form`

---

### Task 2: Leave dialog without React Router

React Router is still the router after this task. Only `useBlocker` goes.

**Files:**
- Create: `src/features/swipe/provider/UnsavedCutsContext.ts`, `src/features/swipe/provider/UnsavedCutsProvider.tsx`, `e2e/swipe.spec.ts`
- Modify: `src/spa/AppProvider.tsx`, `src/features/swipe/provider/SwipeProvider.tsx`, `src/components/ui/Logo.tsx`, `src/features/session/components/UserMenu.tsx`, `src/views/playlists/swipe/SwipeSubmitPage.tsx`, `e2e/fixtures.ts`, `e2e/auth.spec.ts`
- Delete: `src/hooks/useNavBlocker.ts`

**Interfaces:**
- Produces: `useUnsavedCuts(): { setHasUnsavedCuts: (hasUnsavedCuts: boolean) => void; leave: (navigate: () => void) => void }`. `leave` calls `navigate` at once when there are no unsaved cuts. Otherwise it opens the dialog, and **Leave** calls `navigate`.
- Produces: shared e2e helpers in `e2e/fixtures.ts`: the `USER`, `TRACK` and `PLAYLIST` data and the login, playlist and saved-swipes setup that now live in `e2e/auth.spec.ts`.

- [ ] **Step 1: Write `e2e/swipe.spec.ts`**, moving the shared setup into fixtures. Start with one saved dislike on `/playlists/playlist/swipe`. Tests:
  - the logo shows "Leave without submitting?", **Stay** keeps the URL, and **Leave** goes to `/`
  - **Statistics** shows the dialog, and **Leave** goes to `/statistics`
  - after a failed submission (`POST` answered with 500), **Return Home** shows the dialog, **Leave** goes to `/`, and Back does not return to the submit page
  - Back leaves without the dialog, and opening the playlist again restores the swipe
  - Back while the dialog is open closes it, and it stays closed after returning
  - a switched-off "Back up removed tracks?" option and the swipe survive review → swipe → review
  - refreshing the review page keeps the swipe
- [ ] **Step 2:** Run it. Expected: the two Back tests fail and the rest pass.
- [ ] **Step 3: Provider.** It holds `hasUnsavedCuts` and the waiting `navigate`, and renders the dialog moved unchanged from `SwipeProvider`. Setting `hasUnsavedCuts` to `false` also drops the waiting `navigate`. `AppProvider` wraps its children in it, inside `AuthProvider`.
- [ ] **Step 4: Users.** `SwipeProviderInner` sets `hasUnsavedCuts` in an effect to `session.dislikes.length > 0 && !hasSubmitted` and to `false` on cleanup. The logo, **Statistics** and `navigateHome` in `SwipeSubmitPage` go through `leave`. `navigateHome` keeps `replace`. Log out does not use `leave`, and its `isLoggingOut` navigation state goes.
- [ ] **Step 5:** Run all checks. Expected: all pass.
- [ ] **Step 6:** Commit: `refactor(web): show the leave dialog without React Router`

---

### Task 3: Next.js routes

**Files:**
- Create in `src/app`: `page.tsx`, `access/page.tsx`, `not-found.tsx`, `error.tsx`, `(protected)/layout.tsx`, `(protected)/statistics/page.tsx`, `(protected)/playlists/page.tsx`, `(protected)/playlists/[playlistId]/swipe/{layout,page}.tsx`, `(protected)/playlists/[playlistId]/swipe/{review,submit}/page.tsx`
- Create: `src/features/swipe/components/ExampleCards.tsx`, `src/features/session/components/AccessRequestSection.tsx`
- Move: `src/spa/AppProvider.tsx` to `src/app/AppProvider.tsx`
- Modify: `src/app/layout.tsx`, `src/components/layout/AppLayout.tsx`, `AuthProvider`, `ProtectedRoute` and its test, `useAuth`, `SwipeProvider`, `UserMenu`, `Logo`, `ErrorState`, all of `src/views`, `package.json`, `bun.lock`
- Delete: `src/spa/`, `src/app/[[...path]]/`, `src/components/layout/PageLayout.tsx`
- Test: `e2e/app.spec.ts`, `e2e/auth.spec.ts`

**Interfaces:**
- Consumes: `useUnsavedCuts()` from Task 2.
- Produces: `ProtectedRoute` and `SwipeProvider` take `children: ReactNode`. Route files hold no logic, so Task 4 can add `metadata` to them. `useAuth().isLoggingOut` is shared by every caller.

- [ ] **Step 1: Write the failing tests**
  - with JavaScript off (`browser.newContext({ javaScriptEnabled: false })`), `/` shows the heading "Your playlist is bloated." and `/access` shows "Request Access"
  - `/nope/nothing` and `/playlists/playlist/nope` answer 404, show "Page not found" and the Overplayed logo, and send no sign-in request
  - `/` and `/access` load with no `pageerror` and no console message about hydration. Include a visitor with `has-requested-access` and `access-request-form` saved in `localStorage`
  - logging out from `/statistics` ends on `/` and sends no sign-in request, also when `/` is slow to load (delay the router's requests for `/`)
- [ ] **Step 2:** Run them. Expected: the no-JavaScript, 404 and shared-navbar checks fail. The rest may already pass.
- [ ] **Step 3: Shell.** The root layout renders `AppProvider` > `AppLayout`, and `AppLayout` holds the navbar and the scroll wrapper that were in `PageLayout`. `not-found.tsx` renders `<ErrorState message="Page not found" />`. `error.tsx` renders `<ErrorState />`. Add `"use client"` only where a server file imports a component that needs it.
- [ ] **Step 4: Routes.** `(protected)/layout.tsx` wraps its children in `ProtectedRoute`, and `swipe/layout.tsx` in `SwipeProvider`. Pages render the matching view. Swap router imports for `next/link` and `next/navigation`. Make relative navigations absolute, for example `/playlists/${playlist.id}/swipe/review`. Every `replace` stays a `replace`. The logo uses `onNavigate` with `preventDefault()` and `leave(() => router.push("/"))`.
- [ ] **Step 5: Browser-only values.**
  - `AuthProvider` starts with `false` and reads `localStorage` in an effect.
  - `ExampleCards` takes the shuffle, `useAutoSwipe` and `SwipeCardStack` out of `LandingPage`.
  - `AccessRequestSection` takes the search params, form, result and `RedirectErrorModal` out of `AccessPage`.
  - Both load through `dynamic(..., { ssr: false, loading })`. `loading` is an empty `div` with the measured height at phone and desktop widths.
- [ ] **Step 6: Logout.** `useAuth` gives the logout mutation a `mutationKey` and reads `isLoggingOut` from `useIsMutating`. `ProtectedRoute` stops being able to start a login once it has seen `isLoggingOut`, so a slow navigation cannot start one.
- [ ] **Step 7:** `bun remove react-router-dom`. Check that `git grep react-router` finds nothing outside `docs/` and changelogs.
- [ ] **Step 8:** Run all checks. Expected: all pass, and `next build` lists `/` and `/access` as static.
- [ ] **Step 9:** Prove the hydration test works: temporarily render `Math.random()` in `LandingPage`, see it fail, then undo.
- [ ] **Step 10:** Commit: `feat(web): serve every page as a Next.js route`

---

### Task 4: Page titles and canonical URLs

**Files:**
- Create: `src/lib/metadata.ts`
- Modify: `src/app/layout.tsx` and the route files
- Test: `e2e/app.spec.ts`

**Interfaces:**
- Consumes: the route files from Task 3.
- Produces: `buildPublicPageMetadata(path: string): Metadata` returns the canonical URL and the full Open Graph block with a matching `url`. Next.js replaces a parent's `openGraph` rather than merging it.

- [ ] **Step 1: Write the failing tests**
  - titles: `/` "Overplayed", `/access` "Request Access · Overplayed", `/statistics` "Statistics · Overplayed", `/playlists` "Playlists · Overplayed", and swipe, review and submit "Swipe · Overplayed"
  - `/access` has the canonical URL and `og:url` `https://overplayed.gaelangel.com/access`; `/` keeps `https://overplayed.gaelangel.com/`
  - `/statistics` has neither
- [ ] **Step 2:** Run them. Expected: they fail, except those for `/`.
- [ ] **Step 3:** The root layout sets `title: { default: "Overplayed", template: "%s · Overplayed" }` and an `openGraph` without `url`, and drops the canonical URL. Pages set their own title. `swipe/layout.tsx` sets it for its three pages.
- [ ] **Step 4:** Run all checks. Expected: all pass.
- [ ] **Step 5:** Commit: `feat(web): give each page its own title and canonical URL`

---

### Task 5: Measure

- [ ] Repeat the spec's measurements on the production build, three runs per page. First content must appear sooner than 2.3 s on both pages. If either page downloads more JavaScript than its baseline (300 KB for `/`, 366 KB for `/access`), find out why.
