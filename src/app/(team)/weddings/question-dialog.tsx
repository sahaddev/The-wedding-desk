import type { ReactNode, Ref } from "react";
import { SaveErrorBanner } from "@/app/(auth)/form-parts";
import type { ActionError } from "@/lib/result";

const buttonClass =
  "rounded-lg px-6 py-3 text-[15px] leading-5 font-semibold transition active:scale-[0.99] disabled:opacity-70";

/** Asks before something that loses work, or that may be a mistake. Open it with `showModal()`. */
export function QuestionDialog({
  ref,
  title,
  children,
  stay,
  goOn,
  onGoOn,
  onClose,
  pending = false,
  isHarmless = false,
  error,
}: {
  ref: Ref<HTMLDialogElement>;
  title: string;
  children: ReactNode;
  /** The safe answer, which only closes the question. */
  stay: string;
  goOn: string;
  onGoOn: () => void;
  onClose?: () => void;
  pending?: boolean;
  /** Going on loses nothing, so its button isn't red. */
  isHarmless?: boolean;
  error?: ActionError | null;
}) {
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="bg-card shadow-soft backdrop:bg-body/40 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl p-6 text-left md:p-8"
    >
      <h2 className="text-heading font-serif text-2xl leading-8 text-balance wrap-anywhere">
        {title}
      </h2>
      <p className="text-muted mt-2 mb-6">{children}</p>
      {error && <SaveErrorBanner error={error} />}
      {/* Not a form, because the question can be inside one. */}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          autoFocus
          onClick={(event) => event.currentTarget.closest("dialog")?.close()}
          disabled={pending}
          className={`border-line text-heading hover:border-heading border ${buttonClass}`}
        >
          {stay}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onGoOn}
          className={`text-card ${isHarmless ? "bg-main hover:bg-heading" : "bg-error hover:bg-error-deep"} ${buttonClass}`}
        >
          {goOn}
        </button>
      </div>
    </dialog>
  );
}
