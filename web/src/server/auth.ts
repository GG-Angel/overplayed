import { PrismaPg } from "@prisma/adapter-pg";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { LOGIN_ERROR_PATH } from "@/lib/constants";
import { buildDatabaseUrl } from "@/server/database-url";
import { PrismaClient } from "@/server/generated/prisma/client";

export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: buildDatabaseUrl() }, { schema: "auth" }),
});

export const auth = betterAuth({
  baseURL: process.env.APP_FRONTEND_URL,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  socialProviders: {
    spotify: {
      clientId: process.env.SPOTIFY_CLIENT_ID as string,
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET as string,
      scope: [
        "user-library-read",
        "user-library-modify",
        "playlist-read-private",
        "playlist-modify-private",
        "playlist-modify-public",
      ],
      mapProfileToUser: ({ id, display_name }) => ({ name: display_name || id }),
    },
  },
  account: { encryptOAuthTokens: true },
  session: { expiresIn: 60 * 60 * 24, disableSessionRefresh: true },
  onAPIError: { errorURL: LOGIN_ERROR_PATH },
  disabledPaths: ["/get-access-token", "/refresh-token", "/account-info"],
  advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
});
