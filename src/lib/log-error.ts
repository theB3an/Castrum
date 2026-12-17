// Database errors can include query values and connection strings. Only emit
// an application-defined operation and a recognized diagnostic code.
export function logError(operation: string, error: unknown) {
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
  const safeCode = typeof code === "string" &&
    /^(?:P[0-9]{4}|23505|23503|40001|40P01|ECONNREFUSED|ETIMEDOUT|ENOSPC|EACCES|ENOENT)$/.test(code)
    ? code : "unknown";
  console.error(operation, "failed", safeCode);
}

// Only constructed from application-owned CLI usage and validation messages.
export class CommandError extends Error {}
