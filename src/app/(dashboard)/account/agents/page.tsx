import { AccountLink } from "@/components/layout/account-link";
import { requireSession } from "@/lib/auth/server";
import { listAgents } from "@/lib/mcp/agents";
import { configuredMcpOrigin, mcpEnabled } from "@/lib/mcp/config";
import { prisma } from "@/lib/prisma";
import { AgentManager } from "./manager";
import { McpToggle } from "./mcp-toggle";

export const metadata = { title: "Agents" };

export default async function AgentsPage() {
  const { userId } = await requireSession();
  const [agents, projects, enabled] = await Promise.all([
    listAgents(userId),
    prisma.project.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    mcpEnabled(),
  ]);
  const configuredOrigin = configuredMcpOrigin();
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8">
      <div>
        <AccountLink href="/account" className="text-sm text-brass hover:underline">← Account settings</AccountLink>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Agents</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Agents can read assigned project data, including host, service and finding notes. Enable writes for an agent to permit finding, service and review changes. Stored credentials and raw scan output remain unavailable.
        </p>
      </div>
      <McpToggle enabled={enabled} origin={configuredOrigin?.origin ?? null} />
      <AgentManager now={Date.now()} agents={agents} projects={projects} />
    </div>
  );
}
