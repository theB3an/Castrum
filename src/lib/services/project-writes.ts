import { logError } from "../log-error";
import { validWriteTarget, type WorkspaceWrite } from "./workspace-write";
import { z } from "zod";

const projectSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  description: z.string().max(2000).optional().nullable(),
});

export type ProjectActionState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  projectId?: string;
};

export async function createProject(
  access: WorkspaceWrite,
  raw: unknown
): Promise<ProjectActionState> {
  if (!validWriteTarget(access)) return { error: "Invalid write target." };
  const prisma = access.db;
  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    const project = await prisma.project.create({
      data: {
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
      },
    });

    return { success: true, projectId: project.id };
  } catch (e) {
    logError("createProject", e);
    return { error: "Failed to create project" };
  }
}

export async function updateProject(
  access: WorkspaceWrite,
  projectId: string,
  raw: unknown
): Promise<ProjectActionState> {
  if (!validWriteTarget(access, projectId)) return { error: "Invalid write target." };
  const prisma = access.db;
  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      error: "Validation failed",
      fieldErrors: z.flattenError(parsed.error).fieldErrors as Record<string, string[]>,
    };
  }

  try {
    await prisma.project.update({
      where: { id: projectId },
      data: {
        name: parsed.data.name.trim(),
        description: parsed.data.description?.trim() || null,
      },
    });

    return { success: true, projectId };
  } catch (e) {
    logError("updateProject", e);
    return { error: "Failed to update project" };
  }
}
