import { prisma } from "../prisma";
import { issueToken } from "./credentials";

export async function manageAgents([command, name, ...args]: string[]) {
  const owner = await prisma.user.findUniqueOrThrow({
    where: { username: "castrum" }, select: { id: true, temporaryExpiresAt: true },
  });
  const ownerId = owner.id;
  if (command === "list") {
    const agents = await prisma.agent.findMany({
      where: { ownerId },
      select: {
        name: true, enabled: true, grants: { select: { projectId: true } },
        tokens: { select: { id: true, expiresAt: true, revokedAt: true, lastUsedAt: true } },
      },
    });
    console.log(JSON.stringify(agents, null, 2));
    return;
  }
  if (command === "revoke" && name && !args.length) {
    const result = await prisma.agentToken.updateMany({
      where: { id: name, agent: { ownerId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (!result.count) throw new Error("No unrevoked token with that ID.");
    return;
  }
  if (!name?.trim() || name.length > 80) throw new Error("Provide an agent name (1–80 characters).");
  if (command === "create" || command === "projects") {
    const ids = [...new Set(args)];
    if (!ids.length || ids.length > 100 ||
        await prisma.project.count({ where: { id: { in: ids } } }) !== ids.length) {
      throw new Error("Supply 1–100 existing project IDs.");
    }
    const create = ids.map(projectId => ({ projectId }));
    if (command === "create") {
      await prisma.agent.create({ data: { ownerId, name, grants: { create } } });
    } else {
      await prisma.agent.update({
        where: { ownerId_name: { ownerId, name } },
        data: { grants: { deleteMany: {}, create } },
      });
    }
    return;
  }
  const agent = await prisma.agent.findUnique({ where: { ownerId_name: { ownerId, name } } });
  if (!agent) throw new Error("Unknown agent.");
  if (command === "token" && args.length <= 1) {
    if (!agent.enabled || owner.temporaryExpiresAt) throw new Error("Enable the agent and finish password setup first.");
    const issued = await issueToken(agent.id, Number(args[0] ?? 30));
    console.log(`Token ID: ${issued.id}\nExpires: ${issued.expiresAt.toISOString()}\nToken (shown once): ${issued.token}`);
    return;
  }
  if ((command === "enable" || command === "disable") && !args.length) {
    await prisma.agent.update({ where: { id: agent.id }, data: { enabled: command === "enable" } });
    return;
  }
  throw new Error("Expected agent list, create, projects, token, revoke, enable or disable.");
}
