import { once } from "node:events";
import { createServer, type IncomingMessage, type RequestListener } from "node:http";
import { text } from "node:stream/consumers";
import { afterAll, assert, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { proxyToApi } from "@/server/proxy";
import { getSpotifyAccessToken } from "@/server/spotify-token";

vi.mock("@/server/spotify-token", () => ({ getSpotifyAccessToken: vi.fn() }));

const WEB_URL = "http://127.0.0.1:5173";

let handleApiRequest: RequestListener;
const api = createServer((request, response) => handleApiRequest(request, response));

const receiveHeaders = async (headers: HeadersInit) => {
  let received: IncomingMessage["headers"] = {};
  handleApiRequest = (request, response) => {
    received = request.headers;
    response.end();
  };
  await proxyToApi(new Request(`${WEB_URL}/api/stats`, { headers }));
  return received;
};

describe("proxyToApi", () => {
  beforeAll(async () => {
    await once(api.listen(0, "127.0.0.1"), "listening");
  });

  beforeEach(() => {
    const address = api.address();
    assert(address && typeof address === "object");
    vi.stubEnv("API_URL", `http://127.0.0.1:${address.port}`);
    vi.mocked(getSpotifyAccessToken).mockResolvedValue(null);
  });

  afterAll(() => {
    api.closeAllConnections();
    api.close();
  });

  it("forwards the request and response unchanged", async () => {
    const path = "/api/queue/users/a%40x.com?x=1%202";
    let received = "";
    handleApiRequest = async (apiRequest, apiResponse) => {
      received = `${apiRequest.method} ${apiRequest.url} ${await text(apiRequest)}`;
      apiResponse.writeHead(201, { "X-Api": "yes" });
      apiResponse.end("created");
    };

    const response = await proxyToApi(
      new Request(`${WEB_URL}${path}`, { method: "POST", body: "body" })
    );

    expect(received).toBe(`POST ${path} body`);
    expect(response.status).toBe(201);
    expect(response.headers.get("X-Api")).toBe("yes");
    expect(await response.text()).toBe("created");
  });

  it("replaces the browser's credentials with the Spotify token", async () => {
    vi.mocked(getSpotifyAccessToken).mockResolvedValue("token");

    const headers = await receiveHeaders({ Authorization: "Bearer forged", Cookie: "a=b" });

    expect(headers.authorization).toBe("Bearer token");
    expect(headers).not.toHaveProperty("cookie");
  });

  it("sends no credentials without a Spotify token", async () => {
    const headers = await receiveHeaders({ Authorization: "Bearer forged", Cookie: "a=b" });

    expect(headers).not.toHaveProperty("authorization");
    expect(headers).not.toHaveProperty("cookie");
  });

  it("takes the client IP from Cloudflare", async () => {
    const headers = await receiveHeaders({
      "CF-Connecting-IP": "203.0.113.1",
      "X-Forwarded-For": "198.51.100.1",
    });

    expect(headers["x-forwarded-for"]).toBe("203.0.113.1");
  });

  it("drops a client IP sent by the browser", async () => {
    const headers = await receiveHeaders({ "X-Forwarded-For": "198.51.100.1" });

    expect(headers).not.toHaveProperty("x-forwarded-for");
  });

  it("returns redirects without following them", async () => {
    const requestedUrls: (string | undefined)[] = [];
    handleApiRequest = (apiRequest, apiResponse) => {
      requestedUrls.push(apiRequest.url);
      apiResponse.writeHead(307, { Location: "/target" }).end();
    };

    const response = await proxyToApi(new Request(`${WEB_URL}/api/queue/verifications/token`));

    expect(response.status).toBe(307);
    expect(response.headers.get("Location")).toBe("/target");
    expect(requestedUrls).toEqual(["/api/queue/verifications/token"]);
  });

  it("streams the response and closes the API's connection on abort", async () => {
    const controller = new AbortController();
    const apiConnectionClosed = new Promise<void>((resolve) => {
      handleApiRequest = (_, apiResponse) => {
        apiResponse.on("close", resolve);
        apiResponse.write('{"line":1}\n');
      };
    });

    const response = await proxyToApi(
      new Request(`${WEB_URL}/api/playlists/id/tracks`, { signal: controller.signal })
    );
    const firstChunk = await response.body?.getReader().read();
    expect(new TextDecoder().decode(firstChunk?.value)).toBe('{"line":1}\n');

    controller.abort();
    await apiConnectionClosed;
  });

  it("answers 502 when the API is unreachable", async () => {
    vi.stubEnv("API_URL", "http://127.0.0.1:1");

    const response = await proxyToApi(new Request(`${WEB_URL}/api/stats`));

    expect(response.status).toBe(502);
  });
});
