"use client";

import { type ReactNode, useRef } from "react";

/** A button that opens the phone's photos, or a computer's files. */
export function ChoosePhotos({
  onChoose,
  one = false,
  disabled,
  className,
  children,
}: {
  onChoose: (files: File[]) => void;
  /** Only one photo can be chosen. */
  one?: boolean;
  disabled?: boolean;
  className: string;
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className={className}
      >
        {children}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple={!one}
        hidden
        onChange={(event) => {
          event.stopPropagation(); // a form around it has its own fields to watch
          const files = [...(event.target.files ?? [])];
          event.target.value = ""; // so the same photo can be chosen again
          if (files.length > 0) onChoose(files);
        }}
      />
    </>
  );
}
