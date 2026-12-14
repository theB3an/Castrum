import path from "node:path";

export const directory = path.resolve(process.env.IMPORT_PATH || "data/imports");
export const filePath = (id: string) => path.join(directory, id);
const limit = Number(process.env.IMPORT_MAX_MB || 1024);
export const maxBytes = (Number.isSafeInteger(limit) && limit > 0 ? limit : 1024) * 1024 ** 2;
export const retention = 24 * 3600 * 1000;
