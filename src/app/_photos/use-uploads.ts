"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ActionError, Result } from "@/lib/result";
import type { CancelOutcome, UploadOutcome, UploadTicket } from "@/modules/photos/types";
import { shrinkPhoto, UnreadablePhoto } from "./shrink";

/** Where the photos go. */
export type UploadPlace =
  | { uploadToken: string }
  | { weddingId: string; eventId: string }
  | { weddingId: string; purpose: "couple" };

export type UploadItem = {
  id: string;
  name: string;
  /** The chosen photo itself, on this device. */
  preview: string;
  state: "chosen" | "queued" | "sending" | "done" | "failed";
  /** From 0 to 1, while it is being sent. */
  progress: number;
  message: string | null;
  /** This browser can't open the file, so trying again can't help. */
  isUnreadable: boolean;
};

const AT_ONCE = 3;
const FAILED = "Couldn’t upload. Try again";
const UNREADABLE = "This photo can’t be opened here. Try a JPG or PNG";

/** Trying the others makes no sense after one of these. */
const STOPS_ALL = ["STORAGE_FULL", "LINK_EXPIRED", "TOO_MANY_REQUESTS", "NOT_LOGGED_IN"];

class Refused extends Error {
  readonly reason: ActionError;
  constructor(reason: ActionError) {
    super(reason.message);
    this.reason = reason;
  }
}

/**
 * Sends photos, a few at a time. Each goes by itself, so one that fails doesn't hold up
 * the others and can be tried again.
 */
export function useUploads(place: UploadPlace) {
  const [items, setItems] = useState<UploadItem[]>([]);
  /** Why nothing more can be sent, such as a full album. */
  const [problem, setProblem] = useState<ActionError | null>(null);
  const files = useRef(new Map<string, File>());
  const previews = useRef(new Set<string>());
  /** The ID that the server gave to a photo on its way, until it has arrived. */
  const started = useRef(new Map<string, string>());
  const queue = useRef<string[]>([]);
  const running = useRef(0);
  /** Photos are made smaller one by one, because several at once can fill a phone's memory. */
  const lastShrink = useRef<Promise<unknown>>(Promise.resolve());
  /** Ends the photos on their way. Sending again starts with a new one. */
  const stopper = useRef(new AbortController());
  const target = useRef(place);
  useEffect(() => {
    target.current = place;
  });

  const change = useCallback((id: string, changes: Partial<UploadItem>) => {
    setItems((all) => all.map((one) => (one.id === id ? { ...one, ...changes } : one)));
  }, []);

  const work = useCallback(() => {
    function finish(id: string) {
      files.current.delete(id);
      started.current.delete(id);
      change(id, { state: "done", progress: 1 });
    }

    /** Ends a try that broke off. True if the photo arrived, and only the answer got lost. */
    async function endTry(id: string): Promise<boolean> {
      const photoId = started.current.get(id);
      if (!photoId) return false;
      const { results } = await post<{ results: CancelOutcome[] }>(
        "/api/uploads/cancel",
        { ...target.current, photoIds: [photoId] },
        10_000,
      );
      started.current.delete(id);
      return results[0]?.status === "saved";
    }

    async function sendOne(id: string, file: File) {
      const { signal } = stopper.current;
      try {
        change(id, { state: "sending", progress: 0, message: null });
        // Without a connection, the last try couldn't be ended when it failed.
        if (await endTry(id)) return finish(id);
        const shrink = lastShrink.current.then(() => shrinkPhoto(file));
        lastShrink.current = shrink.catch(() => {});
        await sendPhoto(
          target.current,
          await shrink,
          signal,
          (photoId) => started.current.set(id, photoId),
          (progress) => change(id, { progress }),
        );
        finish(id);
      } catch (error) {
        if (await endTry(id).catch(() => false)) return finish(id);
        const reason = error instanceof Refused ? error.reason : null;
        const isUnreadable = error instanceof UnreadablePhoto;
        const message = reason?.message ?? (isUnreadable ? UNREADABLE : FAILED);
        change(id, { state: "failed", message, isUnreadable });
        if (reason && STOPS_ALL.includes(reason.code)) {
          const left = new Set(queue.current.splice(0));
          setProblem(reason);
          setItems((all) =>
            all.map((one) =>
              left.has(one.id)
                ? { ...one, state: "failed", message: reason.message }
                : one,
            ),
          );
        }
      }
    }

    async function sendNext() {
      for (let id = queue.current.shift(); id; id = queue.current.shift()) {
        const file = files.current.get(id);
        if (file) await sendOne(id, file);
      }
      running.current--;
    }

    while (running.current < AT_ONCE && queue.current.length > 0) {
      running.current++;
      void sendNext();
    }
  }, [change]);

  const enqueue = useCallback(
    (ids: string[]) => {
      const wanted = new Set(ids);
      if (stopper.current.signal.aborted) stopper.current = new AbortController();
      setProblem(null);
      setItems((all) =>
        all.map((one) =>
          wanted.has(one.id) ? { ...one, state: "queued", message: null } : one,
        ),
      );
      queue.current.push(...ids);
      work();
    },
    [work],
  );

  /** Stops everything that hasn't arrived. The server is told, so it gives back the space. */
  const stop = useCallback(() => {
    stopper.current.abort();
    const left = new Set(queue.current.splice(0));
    setItems((all) =>
      all.map((one) =>
        left.has(one.id) ? { ...one, state: "failed", message: FAILED } : one,
      ),
    );
  }, []);

  // Otherwise the photos would go on by themselves after someone has left the page.
  useEffect(() => {
    const made = previews.current;
    return () => {
      stop();
      made.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [stop]);

  const add = useCallback((chosen: Iterable<File>): string[] => {
    const added = [...chosen].map((file) => {
      const id = crypto.randomUUID();
      const preview = URL.createObjectURL(file);
      files.current.set(id, file);
      previews.current.add(preview);
      return {
        id,
        name: file.name,
        preview,
        state: "chosen",
        progress: 0,
        message: null,
        isUnreadable: false,
      } satisfies UploadItem;
    });
    setItems((all) => [...all, ...added]);
    return added.map(({ id }) => id);
  }, []);

  /** Forgets photos that aren't being sent right now. */
  const forget = useCallback((which: (item: UploadItem) => boolean) => {
    setItems((all) =>
      all.filter((one) => {
        if (one.state === "queued" || one.state === "sending" || !which(one)) return true;
        URL.revokeObjectURL(one.preview);
        previews.current.delete(one.preview);
        files.current.delete(one.id);
        started.current.delete(one.id);
        return false;
      }),
    );
  }, []);

  return useMemo(() => {
    const count = (...states: UploadItem["state"][]) =>
      items.filter(({ state }) => states.includes(state)).length;
    return {
      items,
      problem,
      isSending: count("queued", "sending") > 0,
      done: count("done"),
      failed: count("failed"),
      add,
      send: enqueue,
      stop,
      forget,
    };
  }, [items, problem, add, enqueue, stop, forget]);
}

export type Uploads = ReturnType<typeof useUploads>;

async function sendPhoto(
  place: UploadPlace,
  { photo, thumbnail, width, height }: Awaited<ReturnType<typeof shrinkPhoto>>,
  signal: AbortSignal,
  onStart: (photoId: string) => void,
  onProgress: (share: number) => void,
): Promise<void> {
  signal.throwIfAborted();
  // This part isn't stopped halfway, because only its answer says what to give back.
  const { uploads } = await post<{ uploads: UploadTicket[] }>("/api/uploads", {
    ...place,
    files: [
      {
        contentType: "image/jpeg",
        sizeBytes: photo.size,
        thumbnailSizeBytes: thumbnail.size,
        width,
        height,
      },
    ],
  });
  const ticket = uploads[0]!;
  onStart(ticket.photoId);
  signal.throwIfAborted();
  await Promise.all([
    // The last part stays open until the server has checked the photo.
    putFile(ticket.photoUrl, photo, signal, (share) => onProgress(share * 0.95)),
    putFile(ticket.thumbnailUrl, thumbnail, signal),
  ]);
  signal.throwIfAborted();
  const { results } = await post<{ results: UploadOutcome[] }>("/api/uploads/complete", {
    ...place,
    photoIds: [ticket.photoId],
  });
  if (results[0]?.status !== "saved") throw new Error("The photo wasn't saved.");
}

async function post<T>(path: string, body: unknown, timeoutMs = 60_000): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const result = (await response.json()) as Result<T>;
  if (!result.ok) throw new Refused(result.error);
  return result.data;
}

/** The older way to send, because `fetch` can't say how far it is. */
function putFile(
  url: string,
  file: Blob,
  signal: AbortSignal,
  onProgress?: (share: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", "image/jpeg");
    request.timeout = 5 * 60_000;
    request.upload.onprogress = ({ loaded, total }) => onProgress?.(loaded / total);
    request.onload = () =>
      request.status === 200 ? resolve() : reject(new Error("The upload was refused."));
    request.onerror = request.ontimeout = () => reject(new Error("The upload stopped."));
    request.onabort = () => reject(new Error("The upload was ended."));
    signal.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });
}
