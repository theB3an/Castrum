"use server";

import { requireMutation, requireSession } from "@/lib/auth/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { z } from "zod";

const projectSchema = z.object({
  name: z.string().min(1, "Name is required").max(120),
  description: z.string().max(2000).optional().nullable(),
});

export type ProjectActionState = {
  success?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  projectId?: string;
};

export async function createProject(
  _prev: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  await requireMutation();
  const raw = {
    name: formData.get("name") as string,
    description: (formData.get("description") as string) || null,
  };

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

    revalidatePath("/");
    revalidatePath("/projects");
    return { success: true, projectId: project.id };
  } catch (e) {
    console.error("createProject failed:", e);
    return { error: "Failed to create project" };
  }
}

export async function updateProject(
  projectId: string,
  _prev: ProjectActionState,
  formData: FormData
): Promise<ProjectActionState> {
  await requireMutation();
  const raw = {
    name: formData.get("name") as string,
    description: (formData.get("description") as string) || null,
  };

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

    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath(`/projects/${projectId}`);
    return { success: true, projectId };
  } catch (e) {
    console.error("updateProject failed:", e);
    return { error: "Failed to update project" };
  }
}

export async function getProjects() {
  await requireSession();
  return prisma.project.findMany({
    orderBy: { updatedAt: "desc" },
    include: {
      _count: {
        select: {
          hosts: true,
          findings: true,
        },
      },
    },
  });
}

export async function getProject(id: string) {
  await requireSession();
  return prisma.project.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          hosts: true,
          findings: true,
          notes: true,
        },
      },
    },
  });
}
