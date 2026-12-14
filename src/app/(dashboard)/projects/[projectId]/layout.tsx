import { notFound } from "next/navigation";
import { ProjectNav } from "@/components/layout/project-nav";
import { getProject } from "@/lib/actions/projects";

type Props = {
  children: React.ReactNode;
  params: Promise<{ projectId: string }>;
};

export default async function ProjectLayout({ children, params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);

  if (!project) {
    notFound();
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)]">
      <ProjectNav projectId={projectId} />
      <div className="flex-1">{children}</div>
    </div>
  );
}
