import { notFound } from "next/navigation";
import { getProject } from "@/lib/actions/projects";
import { NmapImportPanel } from "@/components/import/nmap-import-panel";

type Props = {
  params: Promise<{ projectId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  return {
    title: project ? `Import · ${project.name}` : "Import",
  };
}

export default async function ImportPage({ params }: Props) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 lg:px-6 animate-fade-in space-y-6">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-brass/80 mb-1">
          Pipeline
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">Import</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Ingest nmap and Nessus results into{" "}
          <span className="text-foreground">{project.name}</span>.
        </p>
      </div>

      <NmapImportPanel key={projectId} projectId={projectId} projectName={project.name} />

      <div className="rounded-lg border border-border/70 bg-card/40 px-4 py-3 text-xs text-muted-foreground space-y-1">
        <p className="font-mono uppercase tracking-wider text-[10px] text-muted-foreground/80">
          Tips
        </p>
        <ul className="list-disc pl-4 space-y-1">
          <li>
            nmap XML:{" "}
            <code className="font-mono text-[11px] text-brass/90">
              nmap -sV -oX scan.xml …
            </code>
          </li>
          <li>
            nmap greppable:{" "}
            <code className="font-mono text-[11px] text-brass/90">
              nmap -oG scan.gnmap …
            </code>
          </li>
          <li>
            Nessus: export scan as{" "}
            <code className="font-mono text-[11px] text-brass/90">.nessus</code>{" "}
            (Nessus v2 XML). Plugins become findings; hosts/services are
            upserted.
          </li>
          <li>
            Re-import is safe — hosts/services merge by IP and port; Nessus
            findings dedupe by plugin ID + host link.
          </li>
          <li>
            Manual notes, status, and tags on existing hosts are preserved.
          </li>
        </ul>
      </div>
    </div>
  );
}
