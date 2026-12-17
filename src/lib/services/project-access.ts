// Derive access from the authenticated caller, never from tool arguments.
export type ProjectAccess =
  | { kind: "workspace" }
  | { kind: "projects"; projectIds: ReadonlySet<string> };

export function validId(id: unknown): id is string {
  return typeof id === "string" && id.trim().length > 0;
}

export function canReadProject(access: ProjectAccess, projectId: string) {
  return validId(projectId) && (access.kind === "workspace" || access.projectIds.has(projectId));
}
