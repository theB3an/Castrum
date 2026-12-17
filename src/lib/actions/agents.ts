"use server";

import { recordActivity } from "@/lib/services/activity";

import { revalidatePath } from "next/cache";
import { requireMutation, requireSession } from "@/lib/auth/server";
import { changeAgent, type AgentCommand, type AgentResult } from "@/lib/mcp/agents";

export async function manageAgent(command: AgentCommand): Promise<AgentResult> {
  await requireMutation();
  const { userId } = await requireSession();
  let result;
  try {
    result = await changeAgent(userId, command);
  } catch {
    return { error: "Could not save the change. Refresh and try again." };
  }
  if (!result.error) {
    const action = command.action === "write" ? (command.enabled ? "enable_agent_writes" : "disable_agent_writes")
      : command.action === "toggle" ? (command.enabled ? "enable_agent" : "disable_agent")
      : { create: "create_agent", projects: "update_agent_projects", token: "issue_agent_token", revoke: "revoke_agent_token" }[command.action];
    await recordActivity(userId, action, undefined, command.action === "revoke" ? undefined : command.name);
    revalidatePath("/account/agents");
  }
  return result;
}
