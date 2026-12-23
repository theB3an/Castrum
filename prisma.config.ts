// The schema CLI runs from /opt/schema-cli in the standalone image.
// Keep this file independent of the CLI's node_modules location.
export default {
  schema: "prisma/schema.prisma",
  datasource: { url: process.env.DATABASE_URL },
};
