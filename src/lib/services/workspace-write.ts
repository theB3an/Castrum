import type { PrismaClient } from "@prisma/client";
import { validId } from "./project-access";

// Only the authenticated workspace owner can perform these mutations.
// Project read grants are never write grants.
export type WorkspaceWrite = { kind: "workspace-write"; db: PrismaClient };

export function validWriteTarget(access: WorkspaceWrite, ...ids: string[]) {
  return access.kind === "workspace-write" && ids.every(validId);
}
