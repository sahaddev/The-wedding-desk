const GOOGLE = /^(www\.|maps\.)?google\.(com|co\.in|co\.uk|ae|ca|com\.au|com\.sg)$/;

/**
 * The address of a Google Maps link, or `null` for anything else. Invited families will
 * open these links, so a link that only looks like a map must not get through.
 */
export function readMapLink(value: string): string | null {
  if (!URL.canParse(value)) return null;
  const url = new URL(value);
  const { protocol, hostname, pathname, port, username, password } = url;
  if (protocol !== "https:" || port || username || password) return null;

  const isShort =
    (hostname === "maps.app.goo.gl" && pathname.length > 1) ||
    (hostname === "goo.gl" && /^\/maps\/./.test(pathname));
  const isFull =
    GOOGLE.test(hostname) &&
    (/^\/maps(\/|$)/.test(pathname) ||
      (hostname.startsWith("maps.") && pathname === "/" && url.search !== ""));
  return isShort || isFull ? url.href : null;
}
