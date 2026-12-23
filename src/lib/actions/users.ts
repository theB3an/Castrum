"use server";

import { revalidatePath } from "next/cache";
import { requireMutation } from "@/lib/auth/server";
import { createAccount } from "@/lib/auth/core";
import { recordActivity } from "@/lib/services/activity";

export async function createUser(username: string) {
  const { userId } = await requireMutation();
  let result: Awaited<ReturnType<typeof createAccount>>;
  try {
    result = await createAccount(username);
  } catch {
    return { error: "Could not create the user. Please try again." };
  }
  if (result.username) {
    await recordActivity(userId, "create_user", undefined, result.username);
    revalidatePath("/account/users");
  }
  return result;
}
