import "server-only";
import {
  BlobNotFoundError,
  BlobPreconditionFailedError,
  get,
  head,
  put,
} from "@vercel/blob";
import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import os from "os";

const BLOB_PREFIX = "velawear-data";
const BLOB_WRITE_ATTEMPTS = 6;

/** Vercel’s app directory is read-only; use /tmp there. Local/dev keeps ./data. */
function defaultDataDir(): string {
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "velawear-data");
  }
  return path.join(process.cwd(), "data");
}

let dataDir = defaultDataDir();
let forceDisk = false;
let chain: Promise<unknown> = Promise.resolve();

/** Warm-instance cache so a failed disk write still serves the latest value in-process. */
const memory = new Map<string, string>();
const blobEtags = new Map<string, string>();

class StoreConflictError extends Error {
  constructor() {
    super("Store write conflict");
    this.name = "StoreConflictError";
  }
}

export function setDataDirForTests(next: string | null): void {
  forceDisk = Boolean(next);
  dataDir = next ?? defaultDataDir();
  memory.clear();
  blobEtags.clear();
}

export function dataFile(name: string): string {
  return path.join(dataDir, name);
}

export function currentDataDir(): string {
  return dataDir;
}

export function isIsolatedTestStore(): boolean {
  return dataDir.includes(".test-store-");
}

export function usingBlobStore(): boolean {
  if (forceDisk || isIsolatedTestStore() || !process.env.VERCEL) return false;
  if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) return true;
  return Boolean(process.env.BLOB_STORE_ID?.trim());
}

function blobAccess(): "private" | "public" {
  return process.env.BLOB_ACCESS === "public" ? "public" : "private";
}

function blobPath(name: string): string {
  return `${BLOB_PREFIX}/${name}`;
}

function isConflict(error: unknown): boolean {
  if (error instanceof StoreConflictError || error instanceof BlobPreconditionFailedError) return true;
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  return message.includes("already exists") || message.includes("precondition") || message.includes("overwrite");
}

async function runWithRetry<T>(fn: () => Promise<T>): Promise<T> {
  if (!usingBlobStore()) return fn();
  let lastError: unknown;
  for (let attempt = 0; attempt < BLOB_WRITE_ATTEMPTS; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isConflict(error) || attempt === BLOB_WRITE_ATTEMPTS - 1) throw error;
      blobEtags.clear();
    }
  }
  throw lastError;
}

export function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(
    () => runWithRetry(fn),
    () => runWithRetry(fn),
  );
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readBlobJson<T>(name: string, fallback: T): Promise<T> {
  const result = await get(blobPath(name), { access: blobAccess(), useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    blobEtags.delete(name);
    return fallback;
  }
  const raw = await new Response(result.stream).text();
  blobEtags.set(name, result.blob.etag);
  return JSON.parse(raw) as T;
}

async function currentBlobEtag(name: string): Promise<string | null> {
  const known = blobEtags.get(name);
  if (known) return known;
  try {
    const metadata = await head(blobPath(name));
    blobEtags.set(name, metadata.etag);
    return metadata.etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) {
      blobEtags.delete(name);
      return null;
    }
    throw error;
  }
}

async function writeBlobJson(name: string, serialized: string): Promise<void> {
  const etag = await currentBlobEtag(name);
  try {
    const saved = await put(blobPath(name), serialized, {
      access: blobAccess(),
      addRandomSuffix: false,
      allowOverwrite: Boolean(etag),
      cacheControlMaxAge: 60,
      contentType: "application/json",
      ...(etag ? { ifMatch: etag } : {}),
    });
    blobEtags.set(name, saved.etag);
  } catch (error) {
    if (isConflict(error)) throw new StoreConflictError();
    throw error;
  }
}

async function readDiskJson<T>(name: string, fallback: T): Promise<T> {
  const cached = memory.get(name);
  if (cached !== undefined) {
    try {
      return JSON.parse(cached) as T;
    } catch {
      memory.delete(name);
    }
  }
  try {
    const raw = await readFile(dataFile(name), "utf8");
    memory.set(name, raw);
    return JSON.parse(raw) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

async function writeDiskJson(name: string, serialized: string): Promise<void> {
  memory.set(name, serialized);
  const file = dataFile(name);
  try {
    await mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.tmp`;
    await writeFile(temporary, serialized);
    await rename(temporary, file);
  } catch (error) {
    // On a read-only host without /tmp, keep the in-memory value so the request can still succeed.
    if (process.env.VERCEL) {
      console.warn("persist.writeJson disk failed; using memory only", name, (error as Error).message);
      return;
    }
    throw error;
  }
}

export async function readJson<T>(name: string, fallback: T): Promise<T> {
  if (usingBlobStore()) return readBlobJson(name, fallback);
  return readDiskJson(name, fallback);
}

export async function writeJson(name: string, value: unknown): Promise<void> {
  const serialized = JSON.stringify(value, null, 2);
  if (usingBlobStore()) {
    await writeBlobJson(name, serialized);
    return;
  }
  await writeDiskJson(name, serialized);
}
