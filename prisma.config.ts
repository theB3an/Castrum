// The migration CLI runs from /opt/migrate in the standalone image.
// Keep this file independent of the CLI's node_modules location.
export default {
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL },
};
