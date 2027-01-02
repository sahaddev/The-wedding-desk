import { afterEach, beforeEach, vi } from "vitest";

/** Stands in for Cloudflare R2. No test can reach the real bucket. */
export function fakeStorage() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const storage = {
    files,
    isDown: false,
    /** Saving or deleting a file whose name matches fails. */
    broken: null as RegExp | null,
    /** The name inside a link, after the bucket's. */
    keyOf: (link: string) => new URL(link).pathname.replace("/photos-test/", ""),
    /** What a browser does with an upload link. R2 itself checks the size. */
    put: (link: string, file: Uint8Array<ArrayBuffer>) =>
      files.set(storage.keyOf(link), file),
  };
  beforeEach(() => {
    files.clear();
    storage.isDown = false;
    storage.broken = null;
    vi.stubEnv("R2_ACCOUNT_ID", "a".repeat(32));
    vi.stubEnv("R2_ACCESS_KEY_ID", "b".repeat(32));
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "c".repeat(64));
    vi.stubEnv("R2_BUCKET", "photos-test");
    vi.stubGlobal("fetch", async (link: string, init: RequestInit) => {
      if (new URL(link).host !== `${"a".repeat(32)}.r2.cloudflarestorage.com`) {
        throw new Error("Unexpected request");
      }
      if (storage.isDown) throw new Error("no connection");
      const key = storage.keyOf(link);
      if (init.method !== "GET" && storage.broken?.test(key)) throw new Error("timeout");
      if (init.method === "PUT") files.set(key, init.body as Uint8Array<ArrayBuffer>);
      if (init.method === "DELETE") files.delete(key);
      const file = files.get(key);
      if (init.method === "GET") {
        return file ? new Response(file) : new Response(null, { status: 404 });
      }
      return new Response(null, { status: init.method === "DELETE" ? 204 : 200 });
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  return storage;
}

/** The smallest file that says it is a JPEG of this size, filled up to `bytes`. */
export function jpeg(
  width: number,
  height: number,
  bytes = 200,
): Uint8Array<ArrayBuffer> {
  const file = new Uint8Array(bytes);
  file.set([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8]);
  new DataView(file.buffer).setUint16(7, height);
  new DataView(file.buffer).setUint16(9, width);
  file.set([0xff, 0xd9], bytes - 2);
  return file;
}
