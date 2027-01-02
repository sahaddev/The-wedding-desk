import type { Storage } from "@/modules/photos/types";
import { Icon } from "../icons";

const MB = 1024 ** 2;
const GB = 1024 ** 3;

const inWords = (bytes: number) => {
  if (bytes >= GB) return `${(bytes / GB).toFixed(1).replace(/\.0$/, "")} GB`;
  if (bytes > 0 && bytes < MB) return "Less than 1 MB";
  return `${Math.round(bytes / MB)} MB`;
};

/** Less than one ordinary photo would still fit. */
export const isFull = ({ usedBytes, limitBytes }: Storage) =>
  limitBytes - usedBytes < 500_000;

export function StorageBar({ storage }: { storage: Storage }) {
  const { usedBytes, limitBytes } = storage;
  const full = isFull(storage);
  const text = `${full ? inWords(limitBytes) : inWords(usedBytes)} of ${inWords(limitBytes)} used`;
  return (
    <div className="w-full md:w-72">
      <div className="flex items-baseline justify-between gap-3 text-sm leading-5">
        <span className="text-muted">Storage</span>
        <span className={`font-medium ${full ? "text-error-deep" : "text-heading"}`}>
          {text}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Storage used"
        aria-valuenow={Math.round((usedBytes / limitBytes) * 100)}
        aria-valuetext={text}
        className="bg-chip mt-2 h-1.5 overflow-hidden rounded-full"
      >
        <div
          style={{
            width: `${full ? 100 : Math.max(usedBytes > 0 ? 1 : 0, (usedBytes / limitBytes) * 100)}%`,
          }}
          className={`h-full rounded-full ${full ? "bg-error" : "bg-main"}`}
        />
      </div>
    </div>
  );
}

export function StorageFull({ limitBytes }: Pick<Storage, "limitBytes">) {
  return (
    <div className="border-error/30 bg-error-light/60 text-error-deep mt-6 flex items-start gap-3 rounded-xl border px-5 py-4 text-[15px] leading-6">
      <Icon name="warning" className="mt-0.5 size-5" />
      <p>
        <span className="font-semibold">Your {inWords(limitBytes)} is full.</span> Delete
        some photos to add more. Guests can’t add any until then.
      </p>
    </div>
  );
}
