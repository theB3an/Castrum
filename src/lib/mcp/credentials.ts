import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../prisma";
import type { ProjectAccess } from "../services/project-access";

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueToken(ownerId: string, agentId: string, days: number) {
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    return { error: "Token lifetime must be 1–365 days." };
  }
  return prisma.$transaction(async tx => {
    // Serialize issuance with password recovery, which revokes all existing tokens.
    const owners = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${ownerId} AND "temporaryExpiresAt" IS NULL FOR UPDATE
    `;
    const agent = await tx.agent.findUnique({ where: { id: agentId, ownerId, enabled: true } });
    if (!owners.length || !agent) return { error: "Enable the agent and finish password setup first." };
    const token = "cas_" + randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + days * 86400000);
    const { id } = await tx.agentToken.create({
      data: { agentId, tokenHash: digest(token), expiresAt },
      select: { id: true },
    });
    return { issued: { id, token, expiresAt } };
  });
}

export type AgentAccess = ProjectAccess & { agentId: string; tokenId: string; canWrite: boolean };

export async function authenticateAgent(header: string | null): Promise<AgentAccess | null> {
  const match = /^Bearer (cas_[A-Za-z0-9_-]{43})$/i.exec(header ?? "");
  if (!match) return null;
  const now = new Date();
  const row = await prisma.agentToken.findUnique({
    where: {
      tokenHash: digest(match[1]), revokedAt: null, expiresAt: { gt: now },
      agent: { enabled: true, owner: { temporaryExpiresAt: null } },
    },
    select: {
      id: true, lastUsedAt: true,
      agent: { select: { id: true, canWrite: true, grants: { select: { projectId: true } } } },
    },
  });
  if (!row) return null;
  if (!row.lastUsedAt || +now - +row.lastUsedAt >= 60000) {
    await prisma.agentToken.updateMany({ where: { id: row.id }, data: { lastUsedAt: now } });
  }
  return { kind: "projects", projectIds: new Set(row.agent.grants.map(g => g.projectId)),
    agentId: row.agent.id, tokenId: row.id, canWrite: row.agent.canWrite };
}
