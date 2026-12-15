import { requireSession } from "@/lib/auth/server";
import { headers } from "next/headers";
import { TopBar } from "@/components/layout/top-bar";
import { getProjects, getProject } from "@/lib/actions/projects";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireSession();
  const projects = await getProjects();
  const projectSummaries = projects.map((p) => ({
    id: p.id,
    name: p.name,
  }));

  // Derive current project from URL when possible (middleware-free)
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") ?? "";
  const match = pathname.match(/^\/projects\/([^/]+)/);
  let currentProjectId: string | undefined;
  let currentProjectName: string | undefined;

  if (match?.[1] && match[1] !== "new") {
    currentProjectId = match[1];
    const found = projects.find((p) => p.id === currentProjectId);
    if (found) {
      currentProjectName = found.name;
    } else {
      // Fallback fetch if not in list (shouldn't happen often)
      const p = await getProject(currentProjectId);
      currentProjectName = p?.name;
    }
  }

  return (
    <div className="relative min-h-screen flex flex-col">
      <TopBar
        projects={projectSummaries}
        currentProjectId={currentProjectId}
        currentProjectName={currentProjectName}
      />
      <main className="flex-1">{children}</main>
    </div>
  );
}
