import { PgBoss } from "pg-boss";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { prisma } from "./lib/prisma";
import { directory, filePath, retention } from "./lib/imports/storage";
import { identify, normalize, records, ReportError } from "./lib/imports/read";
import { writer } from "./lib/imports/write";

const queue = "report-import";
const hour = 3600_000;

async function run(id: string) {
  const claim = await prisma.importJob.updateMany({
    where: { id, status: "queued" }, data: { status: "running" },
  });
  if (!claim.count) return;
  const job = await prisma.importJob.findUniqueOrThrow({ where: { id } });
  const path = filePath(id);
  const where = { id, status: "running" };
  try {
    const stats = await identify(path, job.filename);
    let last = 0;
    // Progress uses a separate connection. The final status and all report writes
    // commit together, so cancellation, a crash or bad XML rolls back this file.
    await prisma.$transaction(async tx => {
      const write = await writer(tx, job.projectId, stats);
      for await (const { bytes, fragments } of records(path, stats)) {
        for (const fragment of fragments.length ? fragments : [""]) {
          if (fragment) for (const host of normalize(fragment, stats)) await write(host);
          if (Date.now() - last < 750) continue;
          const progress = Math.min(99, Math.floor(bytes * 100 / Number(job.bytes)));
          const updated = await prisma.importJob.updateMany({
            where, data: { progress, hosts: stats.hostsSeen },
          });
          if (!updated.count) throw new ReportError("Import cancelled.");
          last = Date.now();
        }
      }
      if (!stats.hostsSeen) throw new ReportError("No usable hosts found. Check the report format.");
      if (stats.format === "nessus") {
        await tx.nessusMetadata.deleteMany({ where: { finding: { projectId: job.projectId }, results: { none: {} } } });
      }
      const done = await tx.importJob.updateMany({
        where, data: { status: "completed", progress: 100, hosts: stats.hostsSeen, result: stats },
      });
      if (!done.count) throw new ReportError("Import cancelled.");
    }, { timeout: 2 * hour });
    await rm(path, { force: true }).catch(() => {});
  } catch (e) {
    const error = e instanceof ReportError ? e.message : "Processing failed. Check worker logs and retry.";
    if (!(e instanceof ReportError)) console.error("Import failed", id, (e as Error).name, (e as {code?: string}).code);
    await prisma.importJob.updateMany({ where, data: { status: "failed", error } });
  }
}

async function cleanup() {
  for (const name of await readdir(directory)) {
    if (!/^[a-f0-9-]{36}$/.test(name)) continue;
    const path = filePath(name);
    const job = await prisma.importJob.findUnique({ where: { id: name } });
    if (job && ["queued", "running"].includes(job.status)) continue;
    const modified = job ? +job.updatedAt : (await stat(path).catch(() => null))?.mtimeMs;
    if (modified && modified < Date.now() - retention) await rm(path, { force: true });
  }
}

async function main() {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const boss = new PgBoss({
    connectionString: process.env.DATABASE_URL,
    schedule: false,
  });
  boss.on("error", e => console.error("Queue error", e.message));
  await boss.start();
  await boss.createQueue(queue, { policy: "short" });
  await boss.work<{id:string}>(queue, { pollingIntervalSeconds: 1 }, async ([job]) => run(job.data.id));
  console.log("Import worker ready");
  let cleaned = 0;
  // Treat queued records as an outbox. Reconcile after restarts and suppress
  // duplicates in pg-boss while an earlier file is running.
  for (;;) {
    await prisma.importJob.updateMany({
      where: { status: "running", updatedAt: { lt: new Date(Date.now() - 5 * 60_000) } },
      data: { status: "failed", error: "Worker interrupted. Retry this import." },
    });
    const pending = await prisma.importJob.findMany({
      where: { status: "queued" }, orderBy: { createdAt: "asc" }, select: { id: true }, take: 10,
    });
    for (const { id } of pending) {
      await boss.send(queue, { id }, { singletonKey: id, expireInSeconds: 3 * 60 * 60, retryLimit: 0 });
    }
    if (Date.now() - cleaned >= hour) {
      await cleanup();
      cleaned = Date.now();
    }
    await sleep(2000);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
