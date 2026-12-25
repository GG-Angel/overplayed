import { getSpotifyAccessToken } from "@/server/spotify-token";

export const proxyToApi = async (request: Request): Promise<Response> => {
  const { pathname, search } = new URL(request.url);
  const apiUrl = process.env.API_URL ?? "http://127.0.0.1:8080";
  const accessToken = await getSpotifyAccessToken(request.headers);
  const clientIp = request.headers.get("CF-Connecting-IP");

  const headers = new Headers(request.headers);
  headers.delete("Authorization");
  headers.delete("Cookie");
  headers.delete("X-Forwarded-For");
  headers.set("Accept-Encoding", "identity");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (clientIp) headers.set("X-Forwarded-For", clientIp);

  try {
    return await fetch(`${apiUrl}${pathname}${search}`, {
      method: request.method,
      headers,
      body: request.body,
      duplex: "half",
      redirect: "manual",
      signal: request.signal,
    } as RequestInit);
  } catch (error) {
    console.error("Failed to reach the API", error);
    return new Response(null, { status: 502 });
  }
};
