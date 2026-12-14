export type ImportFileResult = {
  filename: string;
  format: "xml" | "greppable" | "nessus" | "unknown";
  ok: boolean;
  error?: string;
  hostsSeen: number;
  hostsCreated: number;
  hostsUpdated: number;
  servicesCreated: number;
  servicesUpdated: number;
  findingsCreated: number;
  findingsLinked: number;
  findingsSkipped: number;
  warnings: string[];
};

export type Job = {
  id: string;
  filename: string;
  status: "queued" | "running" | "failed" | "cancelled" | "completed";
  progress: number;
  hosts: number;
  createdAt: string;
  result: ImportFileResult | null;
  error: string | null;
  retryable: boolean;
};
