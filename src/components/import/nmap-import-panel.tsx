"use client";

import { useCallback, useRef, useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileCode2,
  Loader2,
  AlertTriangle,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Job, ImportFileResult } from "@/lib/imports/types";
import { ClearProjectButton } from "./clear-project-button";
import { cn } from "@/lib/utils";

const ACCEPTED =
  ".xml,.gnmap,.nessus,application/xml,text/xml,text/plain";

export function NmapImportPanel({ projectId, projectName }: { projectId: string; projectName: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const endpoint = "/api/imports/" + projectId;
  const [jobs, setJobs] = useState<Job[]>([]);
  const [limit, setLimit] = useState(0);
  const [upload, setUpload] = useState("");
  const [offline, setOffline] = useState(false);
  const active = useRef<XMLHttpRequest | FileReader | null>(null);
  const pending = !!upload;
  const [error, setError] = useState<string | null>(null);

  const addFiles = useCallback((list: FileList | File[]) => {
    const incoming = Array.from(list).filter((f) => f.size > 0);
    if (incoming.length === 0) return;

    setError(null);
    setFiles((prev) => {
      const map = new Map(prev.map((f) => [`${f.name}:${f.size}`, f]));
      for (const f of incoming) {
        map.set(`${f.name}:${f.size}`, f);
      }
      return Array.from(map.values());
    });
  }, []);

  function removeFile(index: number) {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragOver(false);
    if (!pending && e.dataTransfer.files?.length) {
      addFiles(e.dataTransfer.files);
    }
  }

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch(endpoint, { signal, cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setJobs(data.jobs);
      setLimit(data.maxBytes);
      setOffline(false);
    } catch {
      if (!signal?.aborted) setOffline(true);
    }
  }, [endpoint]);

  useEffect(() => {
    const controller = new AbortController();
    const poll = () => void refresh(controller.signal);
    poll();
    const timer = setInterval(poll, 2000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [refresh]);

  const completed = jobs.filter(j => j.status === "completed").length;
  useEffect(() => {
    if (completed) router.refresh();
  }, [completed, router]);

  async function runImport() {
    if (pending) return;
    setError(null);
    try {
      for (const file of files) {
        if (file.size > limit) throw new Error(file.name + " exceeds the per-file limit.");
        // Some shared folders let the browser select a file but deny reads.
        // Check one byte before opening a request that could otherwise hang.
        setUpload(file.name + " · checking file access");
        await new Promise<void>((resolve, reject) => {
          const reader = new FileReader();
          active.current = reader;
          const timer = window.setTimeout(() => {
            unreadable();
            reader.abort();
          }, 15000);
          function unreadable() {
            reject(new Error(
              "Your browser couldn't read " + file.name +
              ". Copy the file to a local folder, remove it from this list and choose the local copy."
            ));
          }
          reader.onloadend = () => window.clearTimeout(timer);
          reader.onload = () => reader.result instanceof ArrayBuffer && reader.result.byteLength === 1
            ? resolve() : unreadable();
          reader.onerror = unreadable;
          reader.onabort = () => reject(new Error("Upload cancelled."));
          reader.readAsArrayBuffer(file.slice(0, 1));
        });
        setUpload(file.name + " · 0%");
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          active.current = xhr;
          xhr.open("POST", endpoint);
          xhr.setRequestHeader("X-Import-Name", encodeURIComponent(file.name));
          xhr.responseType = "json";
          xhr.upload.onprogress = e => {
            window.dispatchEvent(new Event("castrum:upload"));
            setUpload(file.name + " · " + Math.floor(e.loaded * 100 / file.size) + "%");
          };
          xhr.onload = () => xhr.status === 202 ? resolve() :
            reject(new Error(xhr.response?.error || "Upload failed (HTTP " + xhr.status + ")."));
          xhr.onerror = () => reject(new Error("Upload interrupted. Please try again."));
          xhr.onabort = () => reject(new Error("Upload cancelled."));
          xhr.send(file);
        });
        setFiles(prev => prev.filter(f => f !== file));
        void refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      active.current = null;
      setUpload("");
    }
  }

  async function change(id: string, action: "cancel" | "retry") {
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "PATCH", body: JSON.stringify({ id, action }),
        headers: { "Content-Type": "application/json" },
      });
      if (!response.ok) setError((await response.json()).error);
      await refresh();
    } catch { setError("Could not update this import."); }
  }

  return (
    <div className="space-y-6">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={cn(
          "rounded-lg border border-dashed bg-card/40 px-6 py-12 text-center transition-all",
          dragOver
            ? "border-brass/60 bg-brass/5 shadow-brass-sm"
            : "border-border hover:border-brass/35"
        )}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground mx-auto mb-4">
          <Upload className="h-5 w-5" />
        </div>
        <h2 className="font-medium mb-1">Drop scan results</h2>
        <p className="text-sm text-muted-foreground max-w-md mx-auto mb-4">
          Accepts <strong className="text-foreground/90 font-medium">nmap</strong>{" "}
          XML / greppable and{" "}
          <strong className="text-foreground/90 font-medium">Nessus</strong>{" "}
          <code className="font-mono text-xs">.nessus</code> exports. Hosts and
          services merge with existing records. {limit > 0 && <>Up to {limit / 1024 ** 2} MiB per file.</>}
          <span className="block mt-2">Keep this page open during upload. Once queued, imports continue in the background.</span>
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            variant="brass"
            size="sm"
            onClick={() => inputRef.current?.click()}
            disabled={pending}
          >
            Choose files
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED}
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      </div>

      {files.length > 0 && (
        <div className="rounded-lg border border-border bg-card/60 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
              Ready to import · {files.length} file
              {files.length === 1 ? "" : "s"}
            </p>
            <Button
              type="button"
              size="sm"
              onClick={runImport}
              disabled={pending || !limit}
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {pending ? "Uploading…" : "Import"}
            </Button>
          </div>
          <ul className="space-y-2">
            {files.map((f, i) => (
              <li
                key={`${f.name}-${f.size}-${i}`}
                className="flex items-center gap-3 rounded-md border border-border/70 bg-fort-800/50 px-3 py-2"
              >
                <FileCode2 className="h-4 w-4 text-brass/70 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-mono truncate">{f.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatBytes(f.size)}
                    {guessKind(f.name) && (
                      <span className="ml-2 text-brass/80">
                        · {guessKind(f.name)}
                      </span>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeFile(i)}
                  disabled={pending}
                  className="text-muted-foreground hover:text-foreground p-1"
                  aria-label={`Remove ${f.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {pending && <div className="flex items-center gap-3 text-sm" role="status">
        <span className="truncate">Uploading {upload}</span>
        <Button size="sm" variant="outline" onClick={() => active.current?.abort()}>Cancel upload</Button>
      </div>}
      {offline && <p role="alert">Cannot refresh imports. Retrying…</p>}
      {jobs.length > 0 && (
        <section className="space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="font-medium">Import history</h2>
            <Link href={`/projects/${projectId}/hosts`} className="text-sm text-brass">View hosts →</Link>
            <Link href={`/projects/${projectId}/findings`} className="text-sm text-brass">View findings →</Link>
          </div>
          <ul className="space-y-3">
            {jobs.map(job => {
              const working = job.status === "queued" || job.status === "running";
              return <li key={job.id} className="rounded-lg border border-border bg-card/60 p-4 space-y-2">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-sm truncate">{job.filename}</p>
                    <p className="text-xs text-muted-foreground">{new Date(job.createdAt).toLocaleString()}</p>
                  </div>
                  <span className="text-sm capitalize">{job.status}{job.status === "running" && " · " + job.progress + "%"}</span>
                  {working && <Button size="sm" variant="outline" onClick={() => change(job.id, "cancel")}>Cancel</Button>}
                  {job.retryable && <Button size="sm" variant="outline" onClick={() => change(job.id, "retry")}>Retry</Button>}
                </div>
                {working && <>
                  <progress aria-label={job.filename} className="w-full h-2 accent-amber-500" value={job.progress} max={100} />
                  <p className="text-xs text-muted-foreground">{job.hosts} hosts processed</p>
                </>}
                {job.error && <p className="text-sm text-destructive">{job.error} No changes saved.</p>}
                {job.result && <Summary result={job.result} />}
              </li>;
            })}
          </ul>
        </section>
      )}
      <ClearProjectButton
        projectId={projectId}
        projectName={projectName}
        busy={pending || jobs.some(job => job.status === "queued" || job.status === "running")}
        onCleared={() => {
          setJobs([]);
          setFiles([]);
          setError(null);
          void refresh();
          router.refresh();
        }}
      />
    </div>
  );
}

function guessKind(name: string): string | null {
  const n = name.toLowerCase();
  if (n.endsWith(".nessus")) return "nessus";
  if (n.endsWith(".gnmap") || n.endsWith(".grep")) return "nmap greppable";
  if (n.endsWith(".xml")) return "xml";
  return null;
}

function Summary({ result: r }: { result: ImportFileResult }) {
  return <div className="text-sm text-muted-foreground space-y-1">
    <p>{r.format} · {r.hostsCreated} new hosts / {r.hostsUpdated} updated · {r.servicesCreated} new services / {r.servicesUpdated} updated</p>
    <p>{r.findingsCreated} new findings · {r.findingsLinked} linked · {r.findingsSkipped} repeated host links</p>
    {r.format === "nessus" && <p>All retained report items are available under each host review, including repeated links.</p>}
    {r.warnings.map((warning, i) => <p key={i} className="text-amber-300">{warning}</p>)}
  </div>;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
