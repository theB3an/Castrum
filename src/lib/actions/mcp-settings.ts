"use server";

import { revalidatePath } from "next/cache";
import { requireMutation } from "@/lib/auth/server";
import { changeMcpEnabled } from "@/lib/mcp/config";
import { recordActivity } from "@/lib/services/activity";

export async function setMcpEnabled(enabled: boolean): Promise<{ error?: string }> {
  const { userId } = await requireMutation();
  if (typeof enabled !== "boolean") return { error: "Invalid setting." };
  try {
    const result = await changeMcpEnabled(enabled);
    if (result.error) return result;
  } catch {
    return { error: "Could not save MCP setting. Refresh and try again." };
  }
  await recordActivity(userId, enabled ? "enable_mcp" : "disable_mcp");
  revalidatePath("/account/agents");
  return {};
}
