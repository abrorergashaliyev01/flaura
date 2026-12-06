import { getObject, isValidStorageKey } from "@/lib/storage";

export const dynamic = "force-dynamic";

const KEY_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|png|jpg|jpeg)$/i;

/**
 * Serves product media from the configured storage driver. Keys are random and
 * validated against a strict shape, so traversal and foreign objects fail.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ key: string[] }> },
) {
  const { key: segments } = await params;
  const key = segments.join("/");
  if (!KEY_RE.test(key) || !isValidStorageKey(key)) {
    return new Response("Not found", { status: 404 });
  }

  const object = await getObject(key);
  if (!object) return new Response("Not found", { status: 404 });

  return new Response(object.body as unknown as BodyInit, {
    headers: {
      "Content-Type": object.contentType,
      "Content-Length": String(object.size),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
