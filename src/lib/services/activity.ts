import { prisma } from "../prisma";

// These web actions have already committed. Don't prompt a duplicate write if logging fails.
export async function recordActivity(userId: string, action: string, projectId?: string, targetId?: string) {
  try {
    await prisma.userChange.create({ data: { userId, action, projectId, targetId } });
  } catch {
    console.error("Could not record user activity", action);
  }
}

export async function recentActivity() {
  const page = { take: 100, orderBy: [{ createdAt: "desc" }, { id: "desc" }] } as const;
  const [users, agents] = await Promise.all([
    prisma.userChange.findMany({ ...page, orderBy: [...page.orderBy],
      include: { user: { select: { username: true } } } }),
    prisma.agentChange.findMany({ ...page, orderBy: [...page.orderBy],
      include: { agent: { select: { name: true, owner: { select: { username: true } } } } } }),
  ]);
  const entries = [...users, ...agents].sort((a, b) =>
    +b.createdAt - +a.createdAt || b.id.localeCompare(a.id)).slice(0, page.take);
  const ids = [...new Set(entries.flatMap(row => row.projectId ? [row.projectId] : []))];
  const projects = await prisma.project.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } });
  const names = new Map(projects.map(p => [p.id, p.name]));
  return entries.map(row => ({
    id: row.id, time: row.createdAt.toISOString(), action: row.action,
    actor: "user" in row ? "user " + row.user.username : "agent " + row.agent.owner.username + "/" + row.agent.name,
    project: row.projectId ? names.get(row.projectId) ?? row.projectId : null,
    target: row.targetId, fields: "fields" in row ? row.fields.join(", ") : "",
  }));
}
