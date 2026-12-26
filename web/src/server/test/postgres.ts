import { execFileSync } from "node:child_process";
import { PostgreSqlContainer } from "@testcontainers/postgresql";

const setup = async () => {
  const container = await new PostgreSqlContainer("postgres:18.7-alpine3.25")
    .withPassword("p/w+@%:")
    .start();

  const password = encodeURIComponent(container.getPassword());
  process.env.DATABASE_URL = `postgresql://${container.getUsername()}:${password}@${container.getHost()}:${container.getPort()}/${container.getDatabase()}`;
  execFileSync("bunx", ["prisma", "migrate", "deploy"]);

  return async () => {
    await container.stop();
  };
};

export default setup;
