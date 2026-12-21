import { requireSession } from "@/lib/auth/server";
import { TopBar } from "@/components/layout/top-bar";
import { getProjects } from "@/lib/actions/projects";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  const projects = await getProjects();
  const projectSummaries = projects.map((p) => ({
    id: p.id,
    name: p.name,
  }));

  return (
    <div className="relative min-h-screen flex flex-col">
      <TopBar projects={projectSummaries} username={session.username} />
      <main className="flex-1">{children}</main>
    </div>
  );
}
