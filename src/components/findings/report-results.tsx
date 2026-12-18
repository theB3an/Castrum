"use client";

import { useEffect, useRef, useState } from "react";
import type { NessusMetadata } from "@prisma/client";
import type { getOccurrence } from "@/lib/actions/findings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Results = NonNullable<Awaited<ReturnType<typeof getOccurrence>>>["results"];
type Preview = { preview: string | null; length: number; metadata: NessusMetadata | null };

function SourceMetadata({ data }: { data: NessusMetadata }) {
  const fields = [
    ["Plugin name", data.title], ["Family", data.family], ["Reported severity", data.severity],
    ["Synopsis", data.synopsis], ["Description", data.description], ["Solution", data.solution],
    ["CVEs", data.cves.join("\n")], ["BIDs", data.bids.join("\n")],
    ["Cross-references", data.xrefs.join("\n")], ["See also", data.seeAlso.join("\n")],
    ...Object.entries(data.cvssFields ?? {}).map(([key, values]) =>
      [key, Array.isArray(values) ? values.join("\n") : String(values)]),
  ];
  return (
    <details>
      <summary className="cursor-pointer text-sm text-brass">Original plugin details</summary>
      <dl className="mt-3 space-y-3 text-xs">
        {fields.map(([label, value]) => value && (
          <div key={label}>
            <dt className="font-medium text-muted-foreground">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

function Output({ url }: { url: string }) {
  const [data, setData] = useState<Preview>();
  const [full, setFull] = useState<string>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, cache: "no-store" })
      .then(response => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(setData)
      .catch(() => {
        if (!controller.signal.aborted) setError("Preview unavailable. Refresh the finding and try again.");
      });
    return () => controller.abort();
  }, [url]);

  if (!data) return <p role="status" className="text-xs">{error || "Loading preview…"}</p>;
  const partial = data.length > 2000 && full === undefined;
  const value = full ?? data.preview ?? "";

  async function load(copy: boolean) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      let text = value;
      if (partial) {
        const response = await fetch(url + "?mode=full", { cache: "no-store" });
        if (!response.ok) throw Error();
        text = await response.text();
      }
      if (copy) {
        await navigator.clipboard.writeText(text);
        setMessage("Copied full output.");
      } else setFull(text);
    } catch {
      setError(copy ? "Could not copy. Download the text instead." : "Could not load output. Refresh and retry.");
    } finally { setBusy(false); }
  }

  function findNext() {
    const el = area.current;
    if (!el || !query) return;
    const start = el.value.indexOf(query, el.selectionEnd);
    const match = start < 0 ? el.value.indexOf(query) : start;
    setMessage(match < 0 ? "No match." : "");
    if (match >= 0) {
      el.focus();
      el.setSelectionRange(match, match + query.length);
    }
  }

  return (
    <div className="space-y-3 py-3">
      {data.metadata ? <SourceMetadata data={data.metadata} /> :
        <p className="text-xs text-amber-300">Older combined output may be incomplete. Re-import the original report to recover full results.</p>}
      {data.length ? <>
        <p className="text-xs text-muted-foreground">
          {partial ? "Preview · 2,000 of " : "Full output · "}{data.length.toLocaleString()} characters
        </p>
        {!partial && <div className="flex gap-2">
          <Input type="search" value={query} aria-label="Search full output" placeholder="Find text in output"
            onChange={e => { setQuery(e.target.value); setMessage(""); }}
            onKeyDown={e => { if (e.key === "Enter") findNext(); }} />
          <Button variant="outline" size="sm" disabled={!query} onClick={findNext}>Find next</Button>
        </div>}
        <textarea ref={area} readOnly aria-label="Reported output" value={value} rows={8}
          className="w-full rounded-sm border border-border bg-background p-3 font-mono text-xs" />
        <div className="flex items-center flex-wrap gap-2">
          {partial && <Button size="sm" disabled={busy} onClick={() => load(false)}>Show full output</Button>}
          {full !== undefined && <Button size="sm" variant="outline" onClick={() => setFull(undefined)}>Show preview</Button>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => load(true)}>Copy all</Button>
          <a href={url + "?mode=download"} download className="text-sm text-brass hover:underline">Download text</a>
          <span role="status" className="text-xs">{busy ? "Loading…" : message}</span>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </> : <p className="text-xs text-muted-foreground">No plugin output was supplied.</p>}
    </div>
  );
}

export function ReportResults({ projectId, results }: { projectId: string; results: Results }) {
  const [open, setOpen] = useState("");
  if (!results.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">Scan results for this host · {results.length}</h3>
      <p className="text-xs text-muted-foreground">
        View the latest imported output for this finding. A service can have more than one result.
      </p>
      {results.map((r, i) => (
        <div key={r.id} className="rounded-sm border border-border px-3">
          <button type="button" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? "" : r.id)}
            className="flex w-full items-center justify-between py-2 text-left text-sm">
            <span className="break-all">
              {i + 1}. {!r.metadataId ? "Legacy output" : r.port ? r.port + "/" + (r.protocol || "tcp") : "Host level"} {r.serviceName}
            </span>
            <span className="ml-2 text-xs text-brass">{open === r.id ? "Close" : "View"}</span>
          </button>
          {open === r.id && <>
            {(r.hostStart || r.hostEnd) && <p className="text-xs text-muted-foreground">
              Reported scan time · {[r.hostStart, r.hostEnd].filter(Boolean).join(" – ")}
            </p>}
            <Output url={`/api/projects/${projectId}/results/${r.id}`} />
          </>}
        </div>
      ))}
    </section>
  );
}
