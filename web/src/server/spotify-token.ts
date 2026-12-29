import { auth } from "@/server/auth";

export const getSpotifyAccessToken = async (headers: Headers): Promise<string | null> => {
  try {
    const session = await auth.api.getSession({ headers });
    if (!session) {
      return null;
    }

    const [account] = await auth.api.listUserAccounts({ headers });
    const { accessToken } = await auth.api.getAccessToken({
      headers,
      body: { accountId: account.id },
    });
    return accessToken;
  } catch (error) {
    console.error("Failed to get a Spotify access token", error);
    return null;
  }
};
