import assert from "node:assert/strict";
import test from "node:test";
import { readProjectSummary } from "../src/lib/services/project-summary.ts";

const scoped = { kind: "projects", projectIds: new Set(["a"]) };
const workspace = { kind: "workspace" };

test("out-of-scope and malformed IDs cannot reach the database", async () => {
  const db = { project: { findUnique: () => assert.fail("unexpected query") } };
  for (const id of ["b", " a ", "", " ", undefined, { in: ["a"] }]) {
    assert.equal(await readProjectSummary(db, scoped, id), null);
  }
});

test("workspace and scoped reads request only one project's summary", async () => {
  const row = { id: "a" };
  const db = { project: { findUnique(query) {
    assert.deepEqual(query, {
      where: { id: "a" },
      select: {
        id: true, name: true, description: true, createdAt: true, updatedAt: true,
        _count: { select: { hosts: true, findings: true, notes: true } },
      },
    });
    return row;
  } } };
  for (const access of [workspace, scoped]) {
    assert.equal(await readProjectSummary(db, access, "a"), row);
  }
});

test("a missing project returns the same result as a denied project", async () => {
  const db = { project: { findUnique: () => null } };
  assert.equal(await readProjectSummary(db, scoped, "a"), null);
});
