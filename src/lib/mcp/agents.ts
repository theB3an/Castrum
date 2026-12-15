import { z } from "zod";
import { prisma } from "../prisma";
import { issueToken } from "./credentials";

const name = z.string().min(1).max(80).refine(value => Boolean(value.trim()));
const id = z.string().min(1).max(128);
const projects = z.array(id).min(1).max(100);
const commandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name, projects }),
  z.object({ action: z.literal("projects"), name, projects }),
  z.object({ action: z.literal("toggle"), name, enabled: z.boolean() }),
  z.object({ action: z.literal("write"), name, enabled: z.boolean() }),
  z.object({ action: z.literal("token"), name, days: z.number().int().min(1).max(365) }),
  z.object({ action: z.literal("revoke"), tokenId: id }),
]);

export type AgentCommand = z.infer<typeof commandSchema>;
export type AgentResult = { error?: string; issued?: { id: string; token: string; expiresAt: Date } };

export function listAgents(ownerId: string) {
  return prisma.agent.findMany({
    where: { ownerId },
    orderBy: { name: "asc" },
    select: {
      id: true, name: true, enabled: true, canWrite: true, grants: { select: { projectId: true } },
      tokens: {
        orderBy: { createdAt: "desc" },
        select: { id: true, createdAt: true, expiresAt: true, revokedAt: true, lastUsedAt: true },
      },
    },
  });
}

export type Agent = Awaited<ReturnType<typeof listAgents>>[number];

// The web session or local administrator CLI supplies the owner independently.
export async function changeAgent(ownerId: string, input: AgentCommand): Promise<AgentResult> {
  const parsed = commandSchema.safeParse(input);
  if (!parsed.success) return { error: "Check the agent name, project selection or token lifetime." };
  const cmd = parsed.data;
  if (cmd.action === "revoke") {
    const result = await prisma.agentToken.updateMany({
      where: { id: cmd.tokenId, agent: { ownerId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count ? {} : { error: "No unrevoked token with that ID." };
  }

  const key = { ownerId, name: cmd.name };
  const agent = await prisma.agent.findUnique({ where: { ownerId_name: key } });
  if (cmd.action === "create" && agent) return { error: "That agent name is already in use." };
  if (cmd.action === "create" || cmd.action === "projects") {
    const ids = [...new Set(cmd.projects)];
    if (await prisma.project.count({ where: { id: { in: ids } } }) !== ids.length) {
      return { error: "A selected project no longer exists. Refresh and try again." };
    }
    const create = ids.map(projectId => ({ projectId }));
    if (cmd.action === "create") {
      await prisma.agent.create({ data: { ...key, grants: { create } } });
    } else {
      await prisma.agent.update({
        where: { ownerId_name: key }, data: { grants: { deleteMany: {}, create } },
      });
    }
    return {};
  }
  if (!agent) return { error: "Unknown agent." };
  if (cmd.action === "write") {
    await prisma.agent.update({ where: { id: agent.id, ownerId }, data: { canWrite: cmd.enabled } });
    return {};
  }
  if (cmd.action === "toggle") {
    await prisma.agent.update({ where: { id: agent.id, ownerId }, data: { enabled: cmd.enabled } });
    return {};
  }
  return issueToken(ownerId, agent.id, cmd.days);
}
