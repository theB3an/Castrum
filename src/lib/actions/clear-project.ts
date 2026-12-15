"use server";

import { requireWorkspaceWrite } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { removeProjectData } from "@/lib/services/remove-project";

async function removeData(projectId: string, confirmation: string, mode: "clear" | "delete") {
  const access = await requireWorkspaceWrite();
  const result = await removeProjectData(access, projectId, confirmation, mode);
  if (result.success) revalidatePath("/", "layout");
  return result;
}

export async function clearProjectData(projectId: string, confirmation: string) {
  return removeData(projectId, confirmation, "clear");
}

export async function deleteProject(projectId: string, confirmation: string) {
  return removeData(projectId, confirmation, "delete");
}
