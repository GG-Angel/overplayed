import { defineConfig } from "prisma/config";
import { buildDatabaseUrl } from "./src/server/database-url";

export default defineConfig({
  datasource: { url: buildDatabaseUrl() },
});
