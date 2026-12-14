import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  getFinding,
  getOccurrence,
  getProjectHostsForPicker,
} from "@/lib/actions/findings";
import { EditFindingDialog } from "@/components/findings/edit-finding-dialog";
import { DeleteFindingButton } from "@/components/findings/delete-finding-button";
import { Occurrences } from "@/components/findings/occurrences";
import { FindingSeverityPicker } from "@/components/findings/finding-severity-picker";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatRelative } from "@/lib/utils";

type Props = {
  searchParams: Promise<{ host?: string }>;
  params: Promise<{ projectId: string; findingId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { projectId, findingId } = await params;
  const finding = await getFinding(projectId, findingId);
  return {
    title: finding ? `${finding.title} · Finding` : "Finding",
  };
}

export default async function FindingDetailPage({ params, searchParams }: Props) {
  const { host } = await searchParams;
  const selected = typeof host === "string" ? host : undefined;
  const { projectId, findingId } = await params;
  const [finding, hosts, review] = await Promise.all([
    getFinding(projectId, findingId),
    getProjectHostsForPicker(projectId),
    selected ? getOccurrence(projectId, findingId, selected) : null,
  ]);

  if (!finding) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 lg:px-6 animate-fade-in space-y-6">
      <div>
        <Button variant="ghost" size="sm" asChild className="-ml-2 mb-3">
          <Link href={`/projects/${projectId}/findings`}>
            <ArrowLeft className="h-4 w-4" />
            All findings
          </Link>
        </Button>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <p className="text-xs font-mono uppercase tracking-widest text-brass/80">
              Finding
            </p>
            <h1 className="text-2xl font-semibold tracking-tight break-words">
              {finding.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <FindingSeverityPicker
                projectId={projectId}
                findingId={finding.id}
                severity={finding.severity}
              />
              {finding.pluginId && <Badge variant="outline">Nessus #{finding.pluginId}</Badge>}
              {finding.cvss != null && (
                <Badge variant="outline" className="font-mono font-normal">
                  CVSS {finding.cvss.toFixed(1)}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground font-mono pt-1">
              Created {formatDate(finding.createdAt)} · Updated{" "}
              {formatRelative(finding.updatedAt)}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <EditFindingDialog
              projectId={projectId}
              hosts={hosts}
              finding={{
                id: finding.id,
                title: finding.title,
                description: finding.description,
                severity: finding.severity,
                cvss: finding.cvss,
                references: finding.references,
                tags: finding.tags,
                hostIds: finding.hosts.map((h) => h.host.id),
                updatedAt: finding.updatedAt,
              }}
            />
            <DeleteFindingButton
              projectId={projectId}
              findingId={finding.id}
              title={finding.title}
            />
          </div>
        </div>
      </div>

      {finding.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {finding.tags.map((tag) => (
            <Badge key={tag} variant="outline" className="font-normal">
              {tag}
            </Badge>
          ))}
        </div>
      )}

      <Occurrences
        projectId={projectId}
        findingId={findingId}
        rows={finding.hosts}
        selected={selected}
        review={review}
      />

      {finding.description && (
        <Card className="bg-card/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Description
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-wrap leading-relaxed">
              {finding.description}
            </p>
          </CardContent>
        </Card>
      )}

      {finding.references.length > 0 && (
        <Card className="bg-card/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              References
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1.5">
              {finding.references.map((ref) => (
                <li key={ref} className="text-sm font-mono break-all">
                  {ref.startsWith("http://") || ref.startsWith("https://") ? (
                    <a
                      href={ref}
                      target="_blank"
                      rel="noreferrer"
                      className="text-brass hover:underline"
                    >
                      {ref}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">{ref}</span>
                  )}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

    </div>
  );
}
