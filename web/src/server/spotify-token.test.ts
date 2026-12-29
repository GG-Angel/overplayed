import { inspect } from "node:util";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/server/auth";
import { getSpotifyAccessToken } from "@/server/spotify-token";
import { ACCESS_TOKEN, logIn, REFRESH_TOKEN, stubSpotify } from "@/server/test/login";

const logInWithExpiredToken = async () => {
  const { headers } = await logIn();
  await prisma.account.updateMany({ data: { accessTokenExpiresAt: new Date(0) } });
  return headers;
};

const stubRefresh = (respond: () => Response) => {
  const refresh = vi.fn(async () => respond());
  vi.stubGlobal("fetch", refresh);
  return refresh;
};

describe("getSpotifyAccessToken", () => {
  beforeEach(async () => {
    await prisma.user.deleteMany();
    stubSpotify();
  });

  it("gives null without a session", async () => {
    expect(await getSpotifyAccessToken(new Headers())).toBeNull();
  });

  it("returns a fresh token without calling Spotify", async () => {
    const { headers } = await logIn();
    const refresh = stubRefresh(() => Response.error());

    expect(await getSpotifyAccessToken(headers)).toBe(ACCESS_TOKEN);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refreshes an expired token once", async () => {
    const headers = await logInWithExpiredToken();
    const refresh = stubRefresh(() =>
      Response.json({ access_token: "refreshed-token", token_type: "Bearer", expires_in: 3600 })
    );

    expect(await getSpotifyAccessToken(headers)).toBe("refreshed-token");
    expect(await getSpotifyAccessToken(headers)).toBe("refreshed-token");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("gives null when the refresh fails, without logging a token", async () => {
    const headers = await logInWithExpiredToken();
    stubRefresh(() => Response.json({ error: "invalid_grant" }, { status: 400 }));
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    expect(await getSpotifyAccessToken(headers)).toBeNull();
    expect(logError).toHaveBeenCalledOnce();
    const logged = inspect(logError.mock.calls, { depth: null });
    expect(logged).not.toContain(ACCESS_TOKEN);
    expect(logged).not.toContain(REFRESH_TOKEN);
  });
});
