"use client";

import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { CATEGORY_LENGTH, spellCategory } from "@/lib/categories";
import { nameKey } from "@/lib/name-key";
import { hasVisibleText } from "@/lib/visible-text";
import type { FieldProps } from "../fields";
import { Icon } from "./icons";

/** A list of categories, with a place below it to add the wedding's own. */
export function CategoryField({
  label,
  categories,
  spelledByOthers,
  onPick,
  ...field
}: FieldProps & {
  label: string;
  categories: string[];
  /** The ones to spell the same way when someone types them. */
  spelledByOthers: string[];
  onPick: (category: string) => void;
}) {
  const { name, edited, error } = field;
  const [value, setValue] = useState(field.initial);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const listId = useId();

  const isValue = (category: string) => nameKey(category) === nameKey(value);
  // The one chosen is shown as it is spelled here, which can differ in capitals.
  const options = categories.some(isValue)
    ? categories.map((category) => (isValue(category) ? value : category))
    : value
      ? [...categories, value]
      : categories;

  useEffect(() => {
    if (!isOpen) return;
    list.current?.focus({ preventScroll: true });
    popup.current?.scrollIntoView({ block: "nearest" });
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document
        .getElementById(`${listId}-${active}`)
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, active, listId]);

  function open() {
    setActive(Math.max(0, options.indexOf(value)));
    setDraft(null);
    setIsOpen(true);
  }

  function pick(category: string, returnsFocus = true) {
    setValue(category);
    setDraft(null);
    setIsOpen(false);
    onPick(category);
    if (returnsFocus) button.current?.focus();
  }

  /** What was typed is used, also without pressing "Add", so it can't get lost. */
  function takeDraft(returnsFocus = true) {
    if (draft === null || !hasVisibleText(draft)) return false;
    pick(spellCategory(draft, spelledByOthers), returnsFocus);
    return true;
  }

  function onListKeyDown(event: KeyboardEvent) {
    const last = options.length - 1;
    const moves: Record<string, number> = {
      ArrowDown: Math.min(active + 1, last),
      ArrowUp: Math.max(active - 1, 0),
      Home: 0,
      End: last,
    };
    if (event.key in moves) {
      event.preventDefault();
      setActive(moves[event.key]!);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      pick(options[active]!);
    } else if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      const typed = event.key.toLowerCase();
      const after = options.findIndex(
        (option, index) => index > active && option.toLowerCase().startsWith(typed),
      );
      const found =
        after >= 0
          ? after
          : options.findIndex((option) => option.toLowerCase().startsWith(typed));
      if (found >= 0) setActive(found);
    }
  }

  return (
    <div
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!isOpen || currentTarget.contains(relatedTarget)) return;
        if (!takeDraft(false)) setIsOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.preventDefault(); // closes only the list, not the panel around it
        event.stopPropagation();
        setIsOpen(false);
        button.current?.focus();
      }}
    >
      <FieldLabel name={name} edited={edited}>
        {label}
      </FieldLabel>
      <input type="hidden" name={name} value={value} />
      <div className="relative">
        <button
          ref={button}
          id={name}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-controls={isOpen ? listId : undefined}
          aria-expanded={isOpen}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${name}-value${error ? ` ${name}-note` : ""}`}
          // Keeps the keyboard here, so a press on the open field closes it only once.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (!isOpen) open();
            else if (!takeDraft()) setIsOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            event.preventDefault();
            if (!isOpen) open();
          }}
          className={`${inputClass(Boolean(error), edited)} min-h-12.5 truncate pr-10 text-left short:min-h-10.5 ${value ? "" : "text-placeholder"}`}
        >
          <span id={`${name}-value`}>{value || "Select a category"}</span>
        </button>
        <Icon
          name="down"
          className={`text-muted pointer-events-none absolute inset-y-0 right-3.5 my-auto size-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
        />
        {isOpen && (
          <div
            ref={popup}
            // Safari doesn't focus a button that is pressed. Without this, the press would
            // count as leaving the list, and close it before the click arrives.
            onMouseDown={(event) => {
              if (!(event.target instanceof HTMLInputElement)) event.preventDefault();
            }}
            className="bg-card border-line absolute inset-x-0 top-full z-10 mt-2 scroll-mb-4 overflow-hidden rounded-lg border shadow-[0_16px_40px_-8px_rgb(14_75_59/0.2)]"
          >
            <div
              ref={list}
              id={listId}
              role="listbox"
              aria-label={label}
              tabIndex={0}
              aria-activedescendant={`${listId}-${active}`}
              onKeyDown={onListKeyDown}
              className="focus-visible:outline-main max-h-55 overflow-y-auto overscroll-contain py-1 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2"
            >
              {options.map((category, index) => (
                <div
                  key={category}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={category === value}
                  onClick={() => pick(category)}
                  className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-1.5 wrap-anywhere ${index === active ? "bg-chip" : "hover:bg-section"} ${category === value ? "text-heading font-semibold" : ""}`}
                >
                  {category}
                </div>
              ))}
            </div>
            <div className="bg-section border-line/60 border-t p-2">
              {draft === null ? (
                <button
                  type="button"
                  onClick={() => setDraft("")}
                  className="text-main hover:text-heading flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-[15px] font-semibold"
                >
                  <Icon name="add" className="size-4.5" />
                  Add your own category
                </button>
              ) : (
                <div className="flex gap-2">
                  <input
                    autoFocus
                    aria-label="Your own category"
                    type="text"
                    value={draft}
                    maxLength={CATEGORY_LENGTH}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                      event.preventDefault(); // doesn't send the form around it
                      takeDraft();
                    }}
                    placeholder="Enter category name"
                    autoComplete="off"
                    className={`${inputClass(false)} min-w-0 flex-1 pr-3`}
                  />
                  <button
                    type="button"
                    onClick={() => takeDraft()}
                    className="bg-main text-card hover:bg-heading rounded-lg px-5 text-[15px] font-semibold transition-colors"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
    </div>
  );
}
