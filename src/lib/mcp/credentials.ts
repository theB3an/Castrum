import { createHash, randomBytes } from "node:crypto";
import { prisma } from "../prisma";
import type { ProjectAccess } from "../services/project-access";

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueToken(agentId: string, days: number) {
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new Error("Token lifetime must be 1–365 days.");
  }
  const token = "cas_" + randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + days * 86400000);
  const { id } = await prisma.agentToken.create({
    data: { agentId, tokenHash: digest(token), expiresAt },
    select: { id: true },
  });
  return { id, token, expiresAt };
}

export async function authenticateAgent(header: string | null): Promise<ProjectAccess | null> {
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
      agent: { select: { grants: { select: { projectId: true } } } },
    },
  });
  if (!row) return null;
  if (!row.lastUsedAt || +now - +row.lastUsedAt >= 60000) {
    await prisma.agentToken.updateMany({ where: { id: row.id }, data: { lastUsedAt: now } });
  }
  return { kind: "projects", projectIds: new Set(row.agent.grants.map(g => g.projectId)) };
}
