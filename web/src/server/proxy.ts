import { getSpotifyAccessToken } from "@/server/spotify-token";

export const proxyToApi = async (request: Request): Promise<Response> => {
  const { pathname, search } = new URL(request.url);
  const accessToken = await getSpotifyAccessToken(request.headers);
  const clientIp = request.headers.get("CF-Connecting-IP");

  const headers = new Headers(request.headers);
  headers.delete("Authorization");
  headers.delete("Cookie");
  headers.delete("X-Forwarded-For");
  headers.set("Accept-Encoding", "identity");
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  if (clientIp) {
    headers.set("X-Forwarded-For", clientIp);
  }

  const init: RequestInit & { duplex: "half" } = {
    method: request.method,
    headers,
    body: request.body,
    duplex: "half",
    redirect: "manual",
    signal: request.signal,
  };

  try {
    return await fetch(`${process.env.API_URL}${pathname}${search}`, init);
  } catch (error) {
    console.error("Failed to reach the API", error);
    return new Response(null, { status: 502 });
  }
};
