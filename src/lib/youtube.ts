const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);

/**
 * The video's id from a YouTube link, or `null` for anything else. It takes the links
 * that YouTube's Share button, address bar and live control room give. A link to a whole
 * channel doesn't name a video, so it isn't accepted.
 */
export function readYouTubeId(value: string): string | null {
  const link = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  if (!URL.canParse(link)) return null;
  const { hostname, pathname, searchParams, port, username, password } = new URL(link);
  if (port || username || password) return null;

  let id: string | null | undefined;
  if (hostname === "youtu.be") id = /^\/([^/]+)\/?$/.exec(pathname)?.[1];
  else if (hostname === "studio.youtube.com")
    id = /^\/video\/([^/]+)(\/|$)/.exec(pathname)?.[1];
  else if (HOSTS.has(hostname))
    id = /^\/watch\/?$/.test(pathname)
      ? searchParams.get("v")
      : /^\/(?:live|embed|shorts)\/([^/]+)\/?$/.exec(pathname)?.[1];
  return id && /^[\w-]{11}$/.test(id) && id !== "live_stream" ? id : null;
}

/** The link that the team sees again after saving. */
export const youTubeLink = (id: string) => `https://www.youtube.com/live/${id}`;

/** The player. This address sets no tracking cookies until someone presses play. */
export const youTubePlayer = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`;
