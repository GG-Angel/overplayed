import { vi } from "vitest";
import { LOGIN_ERROR_PATH } from "@/lib/constants";
import { auth } from "@/server/auth";

const AUTH_URL = "http://127.0.0.1:5173/api/auth";

export const ACCESS_TOKEN = "spotify-access-token";
export const REFRESH_TOKEN = "spotify-refresh-token";
export const PROFILE = {
  id: "spotify-id",
  display_name: "Ada",
  email: "ada@example.com",
  images: [],
};

export const stubSpotify = (respondWithProfile = () => Response.json(PROFILE)) => {
  vi.stubGlobal("fetch", (url: string | URL) => {
    switch (String(url)) {
      case "https://accounts.spotify.com/api/token":
        return Promise.resolve(
          Response.json({
            access_token: ACCESS_TOKEN,
            refresh_token: REFRESH_TOKEN,
            token_type: "Bearer",
            expires_in: 3600,
          })
        );
      case "https://api.spotify.com/v1/me":
        return Promise.resolve(respondWithProfile());
      default:
        return Promise.reject(new Error(`Unexpected request to ${url}`));
    }
  });
};

const readCookies = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

export const startLogin = async () => {
  const response = await auth.handler(
    new Request(`${AUTH_URL}/sign-in/social`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: "spotify",
        callbackURL: "/",
        errorCallbackURL: LOGIN_ERROR_PATH,
      }),
    })
  );
  const { url } = await response.json();
  const authorizeUrl = new URL(url);

  return {
    authorizeUrl,
    state: authorizeUrl.searchParams.get("state") ?? "",
    cookies: readCookies(response),
  };
};

export const finishLogin = (query: Record<string, string>, cookies = "") =>
  auth.handler(
    new Request(`${AUTH_URL}/callback/spotify?${new URLSearchParams(query)}`, {
      headers: { Cookie: cookies },
    })
  );

export const logIn = async () => {
  const { state, cookies } = await startLogin();
  const response = await finishLogin({ code: "code", state }, cookies);

  return { response, headers: new Headers({ Cookie: readCookies(response) }) };
};
