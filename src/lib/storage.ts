import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getConfig } from "@/lib/config";

export type StoredObject = {
  body: Uint8Array;
  contentType: string;
  size: number;
};

const KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9/_.-]*$/;

export function isValidStorageKey(key: string): boolean {
  if (!KEY_RE.test(key)) return false;
  if (key.includes("..")) return false;
  if (key.split("/").some((part) => part === "")) return false;
  return true;
}

function localRoot(): string {
  const config = getConfig();
  return path.resolve(process.cwd(), config.LOCAL_STORAGE_DIR);
}

function localPath(key: string): string {
  if (!isValidStorageKey(key)) throw new Error("Invalid storage key");
  const root = localRoot();
  const full = path.resolve(root, key);
  if (full !== root && !full.startsWith(root + path.sep)) {
    throw new Error("Path traversal detected");
  }
  return full;
}

function s3Client(): { client: S3Client; bucket: string } {
  const config = getConfig();
  if (!config.R2_ACCOUNT_ID || !config.R2_ACCESS_KEY_ID || !config.R2_SECRET_ACCESS_KEY) {
    throw new Error("R2 storage is selected but credentials are not configured");
  }
  if (!config.R2_BUCKET_NAME) throw new Error("R2_BUCKET_NAME is not configured");

  const client = new S3Client({
    region: "auto",
    endpoint: `https://${config.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.R2_ACCESS_KEY_ID,
      secretAccessKey: config.R2_SECRET_ACCESS_KEY,
    },
  });
  return { client, bucket: config.R2_BUCKET_NAME };
}

export async function putObject(
  key: string,
  body: Uint8Array,
  contentType: string,
): Promise<void> {
  if (!isValidStorageKey(key)) throw new Error("Invalid storage key");
  const config = getConfig();

  if (config.STORAGE_DRIVER === "local") {
    const full = localPath(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body, { mode: 0o600 });
    return;
  }

  const { client, bucket } = s3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

export async function getObject(key: string): Promise<StoredObject | null> {
  if (!isValidStorageKey(key)) return null;
  const config = getConfig();

  if (config.STORAGE_DRIVER === "local") {
    try {
      const full = localPath(key);
      const info = await stat(full);
      if (!info.isFile()) return null;
      const body = await readFile(full);
      return {
        body: new Uint8Array(body),
        contentType: mimeForKey(key),
        size: info.size,
      };
    } catch {
      return null;
    }
  }

  try {
    const { client, bucket } = s3Client();
    const response = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    );
    if (!response.Body) return null;
    const body = await response.Body.transformToByteArray();
    return {
      body,
      contentType: response.ContentType ?? mimeForKey(key),
      size: body.byteLength,
    };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string): Promise<void> {
  if (!isValidStorageKey(key)) return;
  const config = getConfig();

  if (config.STORAGE_DRIVER === "local") {
    await rm(localPath(key), { force: true });
    return;
  }

  const { client, bucket } = s3Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export type ListedObject = { key: string; lastModified?: Date };

export async function listObjects(prefix: string): Promise<ListedObject[]> {
  const config = getConfig();
  if (config.STORAGE_DRIVER === "local") {
    const results: ListedObject[] = [];
    const root = localRoot();
    async function walk(dir: string) {
      let entries;
      try {
        entries = await readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full);
        else if (entry.isFile()) {
          const key = path.relative(root, full).split(path.sep).join("/");
          if (key.startsWith(prefix)) {
            const info = await stat(full);
            results.push({ key, lastModified: info.mtime });
          }
        }
      }
    }
    await walk(path.resolve(root, prefix.split("/")[0] ?? ""));
    return results;
  }

  const { client, bucket } = s3Client();
  const listed: ListedObject[] = [];
  let token: string | undefined;
  do {
    const response = await client.send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    for (const object of response.Contents ?? []) {
      if (object.Key) listed.push({ key: object.Key, lastModified: object.LastModified });
    }
    token = response.IsTruncated ? response.NextContinuationToken : undefined;
  } while (token);
  return listed;
}

export function mimeForKey(key: string): string {
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  return "image/webp";
}
