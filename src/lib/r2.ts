import "server-only";
import { createHash, createHmac } from "node:crypto";
import { getPhotoSettings } from "./env";

// Photo files live in a private Cloudflare R2 bucket. Browsers reach one file at a time,
// through a link that is signed here and soon ends. R2 speaks Amazon's S3 language, so this
// is its "Signature Version 4" for links, which needs no package.

type Method = "GET" | "PUT" | "DELETE";

type Options = {
  expiresInSeconds: number;
  /** The request must carry exactly these, or R2 refuses it. */
  headers?: Record<string, string>;
  query?: Record<string, string>;
  now?: Date;
};

const hmac = (key: string | Buffer, value: string) =>
  createHmac("sha256", key).update(value).digest();
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

// Amazon's rules also encode these four, which `encodeURIComponent` leaves alone.
const encode = (value: string) =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (letter) => `%${letter.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export function signLink(
  method: Method,
  key: string,
  { expiresInSeconds, headers = {}, query = {}, now = new Date() }: Options,
): string {
  const settings = getPhotoSettings();
  const host = `${settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const path = `/${settings.R2_BUCKET}/${key.split("/").map(encode).join("/")}`;
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = time.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;

  const signed = Object.entries({ ...headers, host })
    .map(([name, value]) => [name.toLowerCase(), value.trim()] as const)
    .sort(([one], [other]) => (one < other ? -1 : 1));
  const signedNames = signed.map(([name]) => name).join(";");
  const search = Object.entries({
    ...query,
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${settings.R2_ACCESS_KEY_ID}/${scope}`,
    "X-Amz-Date": time,
    "X-Amz-Expires": String(expiresInSeconds),
    "X-Amz-SignedHeaders": signedNames,
  })
    .map(([name, value]) => `${encode(name)}=${encode(value)}`)
    .sort()
    .join("&");

  const request = [
    method,
    path,
    search,
    ...signed.map(([name, value]) => `${name}:${value}`),
    "",
    signedNames,
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const signingKey = ["auto", "s3", "aws4_request"].reduce<Buffer>(
    hmac,
    hmac(`AWS4${settings.R2_SECRET_ACCESS_KEY}`, day),
  );
  const signature = hmac(
    signingKey,
    ["AWS4-HMAC-SHA256", time, scope, sha256(request)].join("\n"),
  ).toString("hex");
  return `https://${host}${path}?${search}&X-Amz-Signature=${signature}`;
}

const QUARTER_HOUR_MS = 15 * 60_000;

/**
 * A link that shows a photo, for 45 to 60 minutes. It stays the same for a quarter of an
 * hour, so a browser can reuse the photo it already has.
 */
export function viewLink(key: string, now = Date.now()): string {
  return signLink("GET", key, {
    expiresInSeconds: 60 * 60,
    now: new Date(Math.floor(now / QUARTER_HOUR_MS) * QUARTER_HOUR_MS),
  });
}

/** A link that saves the photo to the phone or computer instead of opening it. */
export function downloadLink(key: string, fileName: string): string {
  return signLink("GET", key, {
    expiresInSeconds: 5 * 60,
    query: { "response-content-disposition": `attachment; filename="${fileName}"` },
  });
}

/** A link that takes one JPEG file of exactly this size. */
export function uploadLink(key: string, sizeBytes: number): string {
  return signLink("PUT", key, {
    expiresInSeconds: UPLOAD_SECONDS,
    headers: { "content-type": "image/jpeg", "content-length": String(sizeBytes) },
  });
}

export const UPLOAD_SECONDS = 10 * 60;

/** Never holds the link, because that would let whoever reads the log use it. */
export class StorageError extends Error {
  override name = "StorageError";
}

async function request(
  method: Method,
  key: string,
  init: { headers?: Record<string, string>; body?: Uint8Array<ArrayBuffer> } = {},
): Promise<Response> {
  const link = signLink(method, key, { expiresInSeconds: 60, headers: init.headers });
  let response: Response;
  try {
    response = await fetch(link, {
      method,
      ...init,
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new StorageError(`R2 didn't answer a ${method} request.`);
  }
  if (response.ok || response.status === 404) return response;
  throw new StorageError(`R2 refused a ${method} request with ${response.status}.`);
}

/** The file, or `null` when it isn't there. Reads no more than `maxBytes`. */
export async function readFile(
  key: string,
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const response = await request("GET", key);
  if (response.status === 404) return null;
  if (Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    return new Uint8Array(0); // not a file that anyone was allowed to send
  }
  return new Uint8Array(await response.arrayBuffer());
}

export async function saveFile(
  key: string,
  body: Uint8Array<ArrayBuffer>,
): Promise<void> {
  const { status } = await request("PUT", key, {
    headers: { "content-type": "image/jpeg" },
    body,
  });
  if (status === 404) throw new StorageError("R2 doesn't have this bucket.");
}

/** Deleting a file that is already gone is fine. */
export async function deleteFile(key: string): Promise<void> {
  await request("DELETE", key);
}
