import { createHash, timingSafeEqual } from "node:crypto";
import { getExportItems } from "@/lib/queries";

/**
 * Read-only closet export for Claude: `Authorization: Bearer <key>` in, JSON
 * out. `proxy.ts` lets this one path past the login redirect, so the key check
 * here is the only thing guarding it.
 *
 * The key is its own secret, not the app password, so it can be rotated or
 * removed without signing anyone out, and it opens nothing else.
 */
const MIN_KEY_LENGTH = 32;
const NO_STORE = { "Cache-Control": "private, no-store" };

/** Hash both sides so the compare is fixed-length regardless of input. */
function matches(candidate: string, expected: string): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(candidate), digest(expected));
}

export async function GET(request: Request) {
  const expected = process.env.WARDROBE_EXPORT_KEY;
  // Fail closed: a missing or guessable key turns the endpoint off.
  if (!expected || expected.length < MIN_KEY_LENGTH) {
    return Response.json(
      { error: "Export is not configured" },
      { status: 503, headers: NO_STORE },
    );
  }

  const key = /^Bearer (.+)$/i.exec(
    request.headers.get("authorization") ?? "",
  )?.[1];
  if (!key || !matches(key, expected)) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { ...NO_STORE, "WWW-Authenticate": "Bearer" } },
    );
  }

  const items = await getExportItems();
  return Response.json(
    { generatedAt: new Date().toISOString(), count: items.length, items },
    { headers: NO_STORE },
  );
}
