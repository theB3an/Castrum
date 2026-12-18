# Castrum development guidance

Keep a future optional MCP server in mind when adding features or changing existing workflows. Where practical, put reusable queries, validation, and business rules in functions that can run without Next.js request state. Keep cookies, redirects, and cache revalidation in the web layer.

Preserve authentication and project access checks when extracting shared logic. Make project scope explicit so future agent access can distinguish reads from writes and attribute changes to the caller.

Apply this incrementally as relevant code changes. Avoid unrelated refactors or adding MCP dependencies solely for future use.

Each engagement uses a new, short-lived instance. Initialize the database from the current Prisma schema. Do not add migrations or in-place upgrade flows.

## Tests

Keep all test files, fixtures, and test runners in `.local-private/tests/`. Never stage or publish them.
