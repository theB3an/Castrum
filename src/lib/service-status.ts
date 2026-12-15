import { z } from "zod";
import { HOST_STATUSES } from "./host-meta";
import { prisma } from "./prisma";

const statusChange = z.object({
  projectId: z.string().min(1),
  hostId: z.string().min(1),
  serviceId: z.string().min(1),
  status: z.enum(HOST_STATUSES),
});

// The caller authorizes the write. Match all three IDs in the update itself.
export async function setServiceStatus(change: {
  projectId: string; hostId: string; serviceId: string; status: string;
}) {
  const parsed = statusChange.safeParse(change);
  if (!parsed.success) return { error: "Invalid service or status." };
  const { projectId, hostId, serviceId, status } = parsed.data;
  const result = await prisma.service.updateMany({
    where: { id: serviceId, hostId, host: { projectId } },
    data: { status },
  });
  return result.count ? { success: true } : { error: "Service not found." };
}
