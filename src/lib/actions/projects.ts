"use server";

import { recordActivity } from "@/lib/services/activity";

import { requireWorkspaceWrite, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { listProjects, readProjectSummary } from "@/lib/services/project-summary";
import * as writes from "@/lib/services/project-writes";
import type { ProjectActionState } from "@/lib/services/project-writes";
export type { ProjectActionState };

function projectInput(formData: FormData) {
  return {
    name: formData.get("name"),
    description: formData.get("description") || null,
  };
}

export async function createProject(
  _prev: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.createProject(access, projectInput(formData));
  if (result.success) {
    await recordActivity(access.userId, "create_project", result.projectId);
    revalidatePath("/");
    revalidatePath("/projects");
  }
  return result;
}

export async function updateProject(
  projectId: string,
  _prev: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  const access = await requireWorkspaceWrite();
  const result = await writes.updateProject(access, projectId, projectInput(formData));
  if (result.success) {
    await recordActivity(access.userId, "update_project", projectId);
    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath(`/projects/${projectId}`);
  }
  return result;
}

export async function getProjects() {
  await requireSession();
  return listProjects(prisma, { kind: "workspace" });
}

export async function getProject(id: string) {
  await requireSession();
  return readProjectSummary(prisma, { kind: "workspace" }, id);
}
