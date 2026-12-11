import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const PUBLIC_DIR = path.join(ROOT_DIR, "public");
export const SCHEMA_DIR = path.join(ROOT_DIR, "db", "schema");
export const DATA_DIR = process.env.DATA_DIR ?? path.join(ROOT_DIR, "db", "data");
export const PORT = Number(process.env.PORT ?? 3000);
