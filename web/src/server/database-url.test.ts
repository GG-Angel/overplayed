import { describe, expect, it } from "vitest";
import { prisma } from "@/server/auth";
import { buildDatabaseUrl } from "@/server/database-url";

describe("buildDatabaseUrl", () => {
  it("encodes the password and selects the auth schema", () => {
    const url = new URL(buildDatabaseUrl());

    expect(decodeURIComponent(url.password)).toBe("p/w+@%:");
    expect(url.searchParams.get("schema")).toBe("auth");
  });

  it("keeps migrations out of the public schema", async () => {
    const publicTables =
      await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;

    expect(publicTables).toEqual([]);
  });
});
