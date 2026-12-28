import { test as base, expect, type Locator, type Page, type Route } from "@playwright/test";
import type {
  AccessRequest,
  CurrentUserResponse,
  GlobalSwipeMetricsResponse,
  PlaylistResponse,
  Problem,
  QueueOverviewResponse,
  TrackResponse,
  UserSwipeMetricsResponse,
} from "../src/api/generated/model";
import type { GetAccessStatusQueryResult } from "../src/api/generated/queue";
import { storageKeys } from "../src/lib/storage";

type RequestFailure = Pick<Problem, "status" | "detail">;

const SPOTIFY_URL = "https://accounts.spotify.com/authorize";

const FAKE_TURNSTILE_SCRIPT = `
  let numTokens = 0;
  let giveToken;
  window.turnstile = {
    render: (_element, options) => {
      giveToken = () => options.callback("token-" + ++numTokens);
      giveToken();
      return "widget";
    },
    reset: () => giveToken(),
    remove: () => {},
  };
`;

const respondWithProblem = (route: Route, { status, detail }: RequestFailure) =>
  route.fulfill({
    status,
    json: { type: "problem", title: "Problem", status, detail } satisfies Problem,
  });

export class FakeQueueApi {
  overview: QueueOverviewResponse = {
    total_slots: 5,
    filled_slots: 2,
    open_slots: 3,
    num_waiting: 0,
    next_available_time: null,
  };
  requestFailure: RequestFailure | null = null;
  readonly receivedRequests: AccessRequest[] = [];
  private readonly accessByEmail = new Map<string, GetAccessStatusQueryResult>();

  setAccess(access: GetAccessStatusQueryResult) {
    this.accessByEmail.set(access.email, access);
  }

  async install(page: Page) {
    await page.route("**/api/**", (route) => respondWithProblem(route, { status: 401 }));
    await page.route("**/api/queue/overview", (route) => route.fulfill({ json: this.overview }));
    await page.route("**/api/queue/users/*", (route) => this.respondWithAccess(route));
    await page.route("**/api/queue/requests", (route) => this.receiveRequest(route));
  }

  private respondWithAccess(route: Route) {
    const { pathname } = new URL(route.request().url());
    const email = decodeURIComponent(pathname.split("/").at(-1) ?? "");
    const access = this.accessByEmail.get(email);

    return access ? route.fulfill({ json: access }) : respondWithProblem(route, { status: 404 });
  }

  private receiveRequest(route: Route) {
    const request: AccessRequest = route.request().postDataJSON();
    this.receivedRequests.push(request);

    if (this.requestFailure) return respondWithProblem(route, this.requestFailure);

    this.setAccess({ status: "confirmation_pending", email: request.email });
    return route.fulfill({ status: 204 });
  }
}

const blockExternalRequests = (page: Page, appOrigin: string | undefined) =>
  page.route(
    (url) => url.origin !== appOrigin,
    (route) => route.abort()
  );

const installFakeTurnstile = (page: Page) =>
  page.route("https://challenges.cloudflare.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_TURNSTILE_SCRIPT })
  );

const installFakeSignIn = (page: Page) =>
  page.route("**/api/auth/sign-in/social", (route) =>
    route.fulfill({ json: { url: SPOTIFY_URL, redirect: true } })
  );

export const recordSignIns = (page: Page) => {
  const signIns: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/auth/sign-in/social")) signIns.push(request.url());
  });
  return signIns;
};

export const expectClickToLogIn = async (page: Page, button: Locator) => {
  const signIn = page.waitForRequest("**/api/auth/sign-in/social");
  const spotifyVisit = page.waitForRequest(SPOTIFY_URL);

  await button.click();

  expect((await signIn).postDataJSON()).toEqual({
    provider: "spotify",
    callbackURL: "/",
    errorCallbackURL: "/access?error=no_access",
  });
  await spotifyVisit;
};

export const test = base.extend<{ queueApi: FakeQueueApi }>({
  queueApi: [
    async ({ page, baseURL }, use) => {
      await blockExternalRequests(page, baseURL);
      await installFakeTurnstile(page);

      const queueApi = new FakeQueueApi();
      await queueApi.install(page);
      await installFakeSignIn(page);
      await use(queueApi);
    },
    { auto: true },
  ],
});

const USER: CurrentUserResponse = {
  id: "listener",
  uri: "spotify:user:listener",
  display_name: "Listener",
  external_urls: { spotify: "https://open.spotify.com/user/listener" },
  email: "listener@example.com",
  images: [],
};

const TRACK: TrackResponse = {
  id: "track",
  uri: "spotify:track:track",
  explicit: false,
  album: {
    id: "album",
    uri: "spotify:album:album",
    album_type: "single",
    release_date: "2026-01-01",
    artists: [],
    total_tracks: 1,
    name: "Album",
    images: [],
    external_urls: { spotify: "https://open.spotify.com/album/album" },
  },
  artists: [
    {
      id: "artist",
      uri: "spotify:artist:artist",
      name: "Artist",
      external_urls: { spotify: "https://open.spotify.com/artist/artist" },
    },
  ],
  duration_ms: 1000,
  name: "Track",
  is_local: false,
  external_urls: { spotify: "https://open.spotify.com/track/track" },
  external_ids: { isrc: "" },
};

const PLAYLIST: PlaylistResponse = {
  id: "playlist",
  uri: "spotify:playlist:playlist",
  collaborative: false,
  description: null,
  images: [],
  name: "Playlist",
  owner: USER,
  snapshot_id: "snapshot",
  tracks: { total: 1 },
  external_urls: { spotify: "https://open.spotify.com/playlist/playlist" },
};

export const logInUntilSignOut = async (page: Page) => {
  let isSignedIn = true;
  await page.route("**/api/auth/sign-out", (route) => {
    isSignedIn = false;
    return route.fulfill({ json: { success: true } });
  });
  await page.route("**/api/users/me", (route) =>
    isSignedIn ? route.fulfill({ json: USER }) : route.fulfill({ status: 401, json: {} })
  );
};

export const installFakePlaylist = async (page: Page) => {
  await page.route("**/api/playlists", (route) => route.fulfill({ json: [PLAYLIST] }));
  await page.route("**/api/playlists/playlist", (route) => route.fulfill({ json: PLAYLIST }));
  await page.route("**/api/playlists/playlist/tracks", (route) =>
    route.fulfill({ body: JSON.stringify(TRACK) })
  );
};

const GLOBAL_STATS: GlobalSwipeMetricsResponse = {
  total_swipes: 1000,
  total_cuts: 250,
  cut_rate: 0.25,
  total_sessions: 20,
  total_users: 5,
};

export const USER_STATS: UserSwipeMetricsResponse = {
  num_swipes: 40,
  num_modified: 1,
  num_cuts: 16,
  num_kept: 24,
  cut_rate: 0.4,
  time_saved_ms: 3_600_000,
  top_cut_artists: [{ name: "Overplayed Artist", num_cuts: 4 }],
  decades: [
    { decade: 2000, num_swipes: 20, num_cuts: 4, cut_rate: 0.2 },
    { decade: 2010, num_swipes: 20, num_cuts: 12, cut_rate: 0.6 },
  ],
  recent_cuts: Array.from({ length: 14 }, (_, i) => ({
    id: i + 1,
    uri: `spotify:track:cut${i + 1}`,
    name: `Cut song ${i + 1}`,
    artist: "Overplayed Artist",
    cover_url: null,
  })),
  playlists: [
    {
      playlist_id: PLAYLIST.id,
      num_swipes: 40,
      num_cuts: 16,
      cut_rate: 0.4,
      last_swiped_at: "2026-12-01T12:00:00Z",
    },
  ],
};

export const installFakeStats = async (page: Page, userStats: UserSwipeMetricsResponse) => {
  await page.route("**/api/stats", (route) => route.fulfill({ json: GLOBAL_STATS }));
  await page.route("**/api/stats/me", (route) => route.fulfill({ json: userStats }));
};

export const saveDislike = (page: Page) =>
  page.addInitScript(([key, swipes]) => sessionStorage.setItem(key, swipes), [
    storageKeys.swipes(PLAYLIST.id, PLAYLIST.snapshot_id),
    JSON.stringify([{ item: TRACK, decision: "dislike" }]),
  ] as const);

export { expect } from "@playwright/test";
