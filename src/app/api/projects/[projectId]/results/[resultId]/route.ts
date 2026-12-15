import { checkApiAccess } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import type { NessusMetadata } from "@prisma/client";

type Context = { params: Promise<{ projectId: string; resultId: string }> };

export async function GET(request: Request, { params }: Context) {
  const denied = await checkApiAccess(request);
  if (denied) return denied;
  const { projectId, resultId } = await params;
  const mode = new URL(request.url).searchParams.get("mode") ?? "preview";
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const missing = () => new Response("Report result unavailable. Refresh the finding.", { status: 404, headers });

  if (mode === "preview") {
    // PostgreSQL slices by character. No large output crosses the DB boundary here.
    const [row] = await prisma.$queryRaw<{
      preview: string | null; length: number; metadata: NessusMetadata | null;
    }[]>`
      SELECT left(r.output, 2000) AS preview, coalesce(char_length(r.output), 0) AS length,
             to_jsonb(m) AS metadata
      FROM "ReportResult" r
      JOIN "Finding" f ON f.id = r."findingId"
      LEFT JOIN "NessusMetadata" m ON m.id = r."metadataId"
      WHERE r.id = ${resultId} AND f."projectId" = ${projectId}
    `;
    return row ? Response.json(row, { headers }) : missing();
  }
  if (mode !== "full" && mode !== "download") return new Response(null, { status: 400 });
  const row = await prisma.reportResult.findFirst({
    where: { id: resultId, occurrence: { finding: { projectId } } },
    select: { output: true },
  });
  if (!row) return missing();
  return new Response(row.output ?? "", {
    headers: {
      ...headers,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": mode === "download" ? 'attachment; filename="report-output.txt"' : "inline",
    },
  });
}
