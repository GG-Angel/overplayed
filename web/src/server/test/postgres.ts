import { execFileSync } from "node:child_process";
import { PostgreSqlContainer } from "@testcontainers/postgresql";

const setup = async () => {
  const container = await new PostgreSqlContainer("postgres:18.4-alpine3.24")
    .withPassword("p/w+@%:")
    .start();

  Object.assign(process.env, {
    POSTGRES_USER: container.getUsername(),
    POSTGRES_PASSWORD: container.getPassword(),
    POSTGRES_HOST: container.getHost(),
    POSTGRES_PORT: String(container.getPort()),
    POSTGRES_DB: container.getDatabase(),
  });
  execFileSync("bunx", ["prisma", "migrate", "deploy"]);

  return async () => {
    await container.stop();
  };
};

export default setup;
