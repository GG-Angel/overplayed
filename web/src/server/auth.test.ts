import { beforeEach, describe, expect, it } from "vitest";
import { auth, prisma } from "@/server/auth";
import {
  ACCESS_TOKEN,
  finishLogin,
  logIn,
  PROFILE,
  REFRESH_TOKEN,
  startLogin,
  stubSpotify,
} from "@/server/test/login";

const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

const expectFailedLogin = async (response: Response) => {
  expect(response.status).toBe(302);
  expect(response.headers.get("Location")).toMatch(/^\/access\?error=no_access(&|$)/);
  expect(response.headers.getSetCookie().join()).not.toContain("session_token");
  expect(await prisma.session.count()).toBe(0);
};

describe("auth", () => {
  beforeEach(async () => {
    await prisma.user.deleteMany();
    stubSpotify();
  });

  it("keeps its tables out of the public schema", async () => {
    const publicTables =
      await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;

    expect(publicTables).toEqual([]);
  });

  it("creates a session that lasts one day", async () => {
    const { response } = await logIn();
    const session = await prisma.session.findFirstOrThrow();
    const lifetime = session.expiresAt.getTime() - Date.now();

    expect(response.headers.get("Location")).toBe("/");
    expect(Math.abs(lifetime - 24 * HOUR_MS)).toBeLessThan(MINUTE_MS);
  });

  it("does not extend a session on activity", async () => {
    const { headers } = await logIn();
    const { id, createdAt, updatedAt, expiresAt } = await prisma.session.findFirstOrThrow();
    const twelveHoursEarlier = (date: Date) => new Date(date.getTime() - 12 * HOUR_MS);
    const agedExpiresAt = twelveHoursEarlier(expiresAt);
    await prisma.session.update({
      where: { id },
      data: {
        createdAt: twelveHoursEarlier(createdAt),
        updatedAt: twelveHoursEarlier(updatedAt),
        expiresAt: agedExpiresAt,
      },
    });

    const current = await auth.api.getSession({ headers });

    expect(current?.session.expiresAt).toEqual(agedExpiresAt);
    expect((await prisma.session.findFirstOrThrow()).expiresAt).toEqual(agedExpiresAt);
  });

  it("asks Spotify for the app's scopes with PKCE", async () => {
    const { authorizeUrl, state } = await startLogin();
    const { searchParams } = authorizeUrl;

    expect(authorizeUrl.origin + authorizeUrl.pathname).toBe(
      "https://accounts.spotify.com/authorize"
    );
    expect(searchParams.get("code_challenge_method")).toBe("S256");
    expect(state).not.toBe("");
    expect(searchParams.get("redirect_uri")).toBe(
      "http://127.0.0.1:5173/api/auth/callback/spotify"
    );
    expect(searchParams.get("scope")).toBe(
      "user-read-email user-library-read user-library-modify playlist-read-private playlist-modify-private playlist-modify-public"
    );
  });

  it("rejects a callback without a state", async () => {
    const { cookies } = await startLogin();

    await expectFailedLogin(await finishLogin({ code: "code" }, cookies));
  });

  it("rejects a callback with a wrong state", async () => {
    const { cookies } = await startLogin();

    await expectFailedLogin(await finishLogin({ code: "code", state: "wrong" }, cookies));
  });

  it("rejects a callback without the state cookie", async () => {
    const { state } = await startLogin();

    await expectFailedLogin(await finishLogin({ code: "code", state }));
  });

  it("sends a user who denies access to the access page", async () => {
    const { state, cookies } = await startLogin();

    await expectFailedLogin(await finishLogin({ error: "access_denied", state }, cookies));
  });

  it("sends a user Spotify does not allow to the access page", async () => {
    stubSpotify(() => new Response(null, { status: 403 }));

    const { response } = await logIn();

    await expectFailedLogin(response);
  });

  it("encrypts stored tokens", async () => {
    await logIn();
    const { accessToken, refreshToken } = await prisma.account.findFirstOrThrow();

    expect(accessToken).toBeTruthy();
    expect(accessToken).not.toContain(ACCESS_TOKEN);
    expect(refreshToken).toBeTruthy();
    expect(refreshToken).not.toContain(REFRESH_TOKEN);
  });

  it("names a user without a display name by their Spotify ID", async () => {
    stubSpotify(() => Response.json({ ...PROFILE, display_name: null }));

    await logIn();

    expect((await prisma.user.findFirstOrThrow()).name).toBe(PROFILE.id);
  });

  it.each([
    ["POST", "/get-access-token"],
    ["POST", "/refresh-token"],
    ["GET", "/account-info"],
  ])("disables %s %s", async (method, path) => {
    const { headers } = await logIn();
    const response = await auth.handler(
      new Request(`http://127.0.0.1:5173/api/auth${path}`, { method, headers })
    );

    expect(response.status).toBe(404);
  });
});
