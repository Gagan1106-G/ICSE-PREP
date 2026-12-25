import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";

export type StorageBucket = "official-pdfs" | "question-diagrams";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage");

function resolveSafePath(bucket: StorageBucket, relPath: string): string {
  const cleanRel = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const fullPath = path.resolve(STORAGE_ROOT, bucket, cleanRel);
  const bucketRoot = path.resolve(STORAGE_ROOT, bucket);
  if (!fullPath.startsWith(bucketRoot)) {
    throw new Error("Invalid storage path");
  }
  return fullPath;
}

export function storageFileExistsSync(bucket: StorageBucket, relPath: string): boolean {
  if (!relPath) return false;
  try {
    const fullPath = resolveSafePath(bucket, relPath);
    return fsSync.existsSync(fullPath);
  } catch {
    return false;
  }
}

export async function saveStorageFile(
  bucket: StorageBucket,
  relPath: string,
  buffer: Buffer
): Promise<string> {
  const fullPath = resolveSafePath(bucket, relPath);
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, buffer);
  return relPath.replace(/\\/g, "/");
}

export async function readStorageFile(
  bucket: StorageBucket,
  relPath: string
): Promise<Buffer> {
  const fullPath = resolveSafePath(bucket, relPath);
  return fs.readFile(fullPath);
}

export async function deleteStorageFile(
  bucket: StorageBucket,
  relPath: string
): Promise<void> {
  if (!relPath) return;
  try {
    const fullPath = resolveSafePath(bucket, relPath);
    await fs.rm(fullPath, { force: true });
  } catch {
    // Ignore missing file or invalid path during cleanup
  }
}

export async function deleteStorageDir(
  bucket: StorageBucket,
  relDir: string
): Promise<void> {
  if (!relDir) return;
  try {
    const fullPath = resolveSafePath(bucket, relDir);
    await fs.rm(fullPath, { recursive: true, force: true });
  } catch {
    // Ignore missing directory during cleanup
  }
}

export function getStorageApiUrl(bucket: StorageBucket, relPath: string): string {
  const encoded = relPath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `/api/files/${bucket}/${encoded}`;
}
