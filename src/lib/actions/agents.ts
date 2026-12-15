"use server";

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
  if (!result.error) revalidatePath("/account/agents");
  return result;
}
