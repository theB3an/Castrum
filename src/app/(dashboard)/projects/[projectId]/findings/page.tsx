import Link from "next/link";
import { notFound } from "next/navigation";
import { Bug, Server, Upload } from "lucide-react";
import { getProject } from "@/lib/actions/projects";
import {
  getFindings,
  getProjectHostsForPicker,
} from "@/lib/actions/findings";
import { CreateFindingDialog } from "@/components/findings/create-finding-dialog";
import { FindingsList } from "@/components/findings/findings-list";
import { Button } from "@/components/ui/button";

type Props = {
  params: Promise<{ projectId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  return {
    title: project ? `Findings · ${project.name}` : "Findings",
  };
}

export default async function FindingsPage({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) notFound();

  const [findings, hosts] = await Promise.all([
    getFindings(projectId),
    getProjectHostsForPicker(projectId),
  ]);

  const findingItems = findings.map((f) => ({
    id: f.id,
    title: f.title,
    description: f.description,
    severity: f.severity,
    cvss: f.cvss,
    pluginId: f.pluginId,
    tags: f.tags,
    updatedAt: f.updatedAt.toISOString(),
    hosts: f.hosts.map((fh) => ({
      status: fh.status,
      host: {
        id: fh.host.id,
        ip: fh.host.ip,
        hostname: fh.host.hostname,
      },
    })),
  }));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 lg:px-6 animate-fade-in space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-brass/80 mb-1">
            Validation
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">Findings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {findings.length === 0
              ? "No findings yet — create one or import from Nessus later"
              : `${findings.length} finding${findings.length === 1 ? "" : "s"} in the validation workflow`}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button variant="outline" size="sm" asChild>
            <Link href={`/projects/${projectId}/import`}>
              <Upload className="h-4 w-4" />
              Import
            </Link>
          </Button>
          <CreateFindingDialog
            projectId={projectId}
            hosts={hosts}
            variant="default"
          />
        </div>
      </div>

      {findings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/40 py-20 px-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground mb-4">
            <Bug className="h-5 w-5" />
          </div>
          <h2 className="font-medium mb-1">No findings yet</h2>
          <p className="text-sm text-muted-foreground max-w-sm mb-5">
            Create a finding and link hosts to review each occurrence independently.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <CreateFindingDialog
              projectId={projectId}
              hosts={hosts}
              variant="brass"
            />
            <Button variant="outline" size="sm" asChild>
              <Link href={`/projects/${projectId}/hosts`}>
                <Server className="h-4 w-4" />
                View hosts
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <FindingsList
          projectId={projectId}
          findings={findingItems}
          hosts={hosts}
        />
      )}
    </div>
  );
}
