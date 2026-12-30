import "server-only";
import { isIP } from "node:net";

/**
 * Names where a request came from, for attempt limits.
 *
 * Vercel overwrites `x-forwarded-for`, so a caller can't fake it there. Anywhere else
 * a caller could, so everyone shares one name, and one limit, instead.
 */
export function callerFrom(
  headers: Pick<Headers, "get">,
  env: Record<string, string | undefined> = process.env,
): string {
  if (env.VERCEL !== "1") return "shared";
  const address = headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (isIP(address) === 4) return address;
  if (isIP(address) === 6) return ipv6Network(address);
  return "shared";
}

/** One home or phone can use any address in its /64 network, so count that as one. */
function ipv6Network(address: string): string {
  // The URL parser writes every IPv6 address in one standard way.
  const plain = new URL(`http://[${address.split("%")[0]}]`).hostname.slice(1, -1);
  const [start = "", end] = plain.split("::");
  const groups = start.split(":").filter(Boolean);
  if (end !== undefined) {
    const last = end.split(":").filter(Boolean);
    groups.push(...Array<string>(8 - groups.length - last.length).fill("0"), ...last);
  }
  return `${groups.slice(0, 4).join(":")}::/64`;
}
