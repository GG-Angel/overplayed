export const buildDatabaseUrl = () => {
  const { POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB } =
    process.env;
  const credentials = [POSTGRES_USER, POSTGRES_PASSWORD]
    .map((credential) => encodeURIComponent(credential ?? ""))
    .join(":");

  return `postgresql://${credentials}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}?schema=auth`;
};
