"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ReportResults } from "./report-results";
import { FindingStatusPicker } from "./finding-status-picker";
import { updateOccurrence, type getFinding, type getOccurrence } from "@/lib/actions/findings";
import { formatFindingLabel, statusCounts, statusStyle } from "@/lib/finding-meta";
import { cn, formatDate } from "@/lib/utils";

type Rows = NonNullable<Awaited<ReturnType<typeof getFinding>>>["hosts"];
type Props = {
  projectId: string;
  findingId: string;
  rows: Rows;
  selected?: string;
  review: Awaited<ReturnType<typeof getOccurrence>>;
};

const pageSize = 25;
function serviceLabels(row: Rows[number]) {
  return row.services.map(({ service: s }) =>
    [s.port + "/" + s.protocol, s.serviceName].filter(Boolean).join(" ")
  ).join(", ");
}

function ReviewNotes({ projectId, findingId, hostId, initial }: {
  projectId: string; findingId: string; hostId: string; initial: string;
}) {
  const [notes, setNotes] = useState(initial);
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form className="space-y-2" onSubmit={e => {
      e.preventDefault();
      start(async () => {
        try {
          const result = await updateOccurrence(projectId, findingId, hostId, { notes });
          setMessage(result.success ? "Saved" : result.error || "Save failed");
        } catch { setMessage("Save failed. Please retry."); }
      });
    }}>
      <label className="text-sm font-medium" htmlFor="review-notes">Host notes</label>
      <Textarea id="review-notes" value={notes} maxLength={20000} disabled={pending}
        onChange={e => { setNotes(e.target.value); setMessage(""); }} />
      <div className="flex gap-3 items-center">
        <Button size="sm" disabled={pending}>{pending ? "Saving…" : "Save notes"}</Button>
        <span role="status" className="text-xs">{message}</span>
      </div>
    </form>
  );
}

export function Occurrences({ projectId, findingId, rows, selected, review }: Props) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const base = `/projects/${projectId}/findings/${findingId}`;
  const current = rows.find(row => row.host.id === selected);
  const query = search.trim().toLowerCase();
  const filtered = rows.filter(row => (!status || status === row.status) &&
    (!query || [row.host.ip, row.host.hostname, serviceLabels(row)].join(" ").toLowerCase().includes(query)));
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const index = Math.min(page, pages - 1);
  const counts = statusCounts(rows);
  const picker = (row: Rows[number]) => (
    <FindingStatusPicker projectId={projectId} findingId={findingId} hostId={row.host.id} status={row.status} />
  );
  if (!rows.length) return <p className="text-sm text-muted-foreground">No occurrences yet. Use Edit to link hosts.</p>;
  return (
    <section id="occurrences" className="space-y-3 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Host occurrences · {rows.length}</h2>
        <div className="flex flex-wrap gap-2">
          {counts.map(c => (
            <button key={c.status} type="button" aria-pressed={status === c.status}
              onClick={() => { setStatus(status === c.status ? "" : c.status); setPage(0); }}
              className={cn("rounded border text-xs px-2 py-1", statusStyle(c.status).badge,
                status === c.status && "ring-1 ring-brass")}>
              {c.count} {formatFindingLabel(c.status)}
            </button>
          ))}
          {status && <button className="text-xs text-brass" onClick={() => {setStatus(""); setPage(0);}}>All statuses</button>}
        </div>
      </div>
      {current && review && (
        <article id="review" className="scroll-mt-24 rounded-lg border border-brass/40 bg-card p-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link className="font-mono text-brass hover:underline" href={`/projects/${projectId}/hosts/${current.host.id}`}>
              {current.host.ip} {current.host.hostname}
            </Link>
            {picker(current)}
            <Link href={base + "#occurrences"} className="ml-auto text-xs text-muted-foreground hover:text-brass">Close review</Link>
          </div>
          <div className="text-sm space-y-1">
            <p className="break-words">{serviceLabels(current) || "Host-level finding"}</p>
            <p className="text-xs text-muted-foreground">
              First linked {formatDate(current.firstSeen)}
              {current.lastImported && " · Last imported " + formatDate(current.lastImported)}
              {current.statusChangedAt && " · Status changed " + formatDate(current.statusChangedAt)}
            </p>
          </div>
          <ReportResults key={current.host.id} projectId={projectId} results={review.results} />
          <ReviewNotes key={current.host.id} projectId={projectId} findingId={findingId}
            hostId={current.host.id} initial={review.notes ?? ""} />
        </article>
      )}
      <Input aria-label="Search occurrences" placeholder="Search IP, hostname or service" value={search}
        onChange={e => {setSearch(e.target.value); setPage(0);}} />
      <ul className="divide-y divide-border/60 rounded-lg border border-border bg-card/60">
        {filtered.slice(index * pageSize, (index + 1) * pageSize).map(row => (
          <li key={row.host.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", selected === row.host.id && "bg-brass/5")}>
            <Link prefetch={false} href={base + "?host=" + row.host.id + "#review"}
              className="min-w-0 flex-1 basis-52 group">
              <p className="font-mono text-sm group-hover:text-brass truncate">{row.host.ip} {row.host.hostname}</p>
              <p className="text-xs text-muted-foreground truncate">{serviceLabels(row) || "Host-level finding"}</p>
            </Link>
            <span className="text-xs text-muted-foreground">{row.lastImported ? "Imported " + formatDate(row.lastImported) : "Manual"}</span>
            {picker(row)}
            <Link prefetch={false} href={base + "?host=" + row.host.id + "#review"}
              className="text-xs text-brass hover:underline" aria-label={"Review " + row.host.ip}>Review →</Link>
          </li>
        ))}
        {!filtered.length && <li className="text-sm text-muted-foreground p-4">No matching occurrences.</li>}
      </ul>
      {pages > 1 && <div className="flex items-center justify-end gap-3 text-xs">
        <Button variant="outline" size="sm" disabled={!index} onClick={() => setPage(index - 1)}>Previous</Button>
        {index + 1} / {pages}
        <Button variant="outline" size="sm" disabled={index + 1 === pages} onClick={() => setPage(index + 1)}>Next</Button>
      </div>}
    </section>
  );
}
