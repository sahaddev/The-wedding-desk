"use client";

import { type KeyboardEvent, useId, useState } from "react";
import { FieldError, FieldLabel, inputClass } from "@/app/(auth)/form-parts";
import { hasVisibleText } from "@/lib/visible-text";
import { nameKey } from "@/modules/tasks/types";
import { describedBy, type FieldProps } from "../../fields";
import { Icon } from "../icons";
import { Initial } from "./initial";

/** One field for a team member, a name used before, or any other name. */
export function PersonField({
  label,
  team,
  usedBefore,
  onPick,
  ...field
}: FieldProps & {
  label: string;
  team: string[];
  usedBefore: string[];
  /** A choice from the list. Typing reaches the form by itself. */
  onPick: (name: string) => void;
}) {
  const { name, edited, error } = field;
  const [value, setValue] = useState(field.initial);
  const [isOpen, setIsOpen] = useState(false);
  // The whole list shows until the person types, also when a name is already there.
  const [isSearching, setIsSearching] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();

  const typed = nameKey(value);
  const matches = (names: string[]) =>
    isSearching ? names.filter((person) => nameKey(person).includes(typed)) : names;
  const groups = [
    { title: "Team", names: matches(team) },
    { title: "Used before", names: matches(usedBefore) },
  ].filter(({ names }) => names.length > 0);
  const isNew =
    hasVisibleText(value) &&
    ![...team, ...usedBefore].some((person) => nameKey(person) === typed);
  const newName = value.trim();
  const options = [...groups.flatMap(({ names }) => names), ...(isNew ? [newName] : [])];
  const showsList = isOpen && options.length > 0;

  function open() {
    if (isOpen) return;
    setIsOpen(true);
    setIsSearching(false);
    setActive(-1);
  }

  function pick(person: string) {
    setValue(person);
    setIsOpen(false);
    onPick(person);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!showsList) return open();
      const step = event.key === "ArrowDown" ? 1 : -1;
      const next =
        active < 0 && step < 0
          ? options.length - 1
          : (active + step + options.length) % options.length;
      setActive(next);
      document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && showsList && options[active]) {
      event.preventDefault();
      pick(options[active]);
    } else if (event.key === "Escape" && showsList) {
      event.preventDefault(); // closes only the list, not the panel around it
      event.stopPropagation();
      setIsOpen(false);
    }
  }

  const option = (index: number, person: string) => ({
    id: `${listId}-${index}`,
    role: "option",
    "aria-selected": index === active,
    onClick: () => pick(person),
    className: `flex min-h-11 cursor-pointer items-center gap-3 px-4 py-1.5 ${index === active ? "bg-chip" : "hover:bg-section"}`,
  });

  return (
    <div>
      <FieldLabel name={name} edited={edited} optional>
        {label}
      </FieldLabel>
      <div className="relative">
        <input
          {...describedBy(field)}
          type="text"
          role="combobox"
          aria-expanded={showsList}
          aria-controls={showsList ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            showsList && active >= 0 ? `${listId}-${active}` : undefined
          }
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setIsOpen(true);
            setIsSearching(true);
            setActive(-1);
          }}
          onClick={open}
          onBlur={() => setIsOpen(false)}
          onKeyDown={onKeyDown}
          placeholder="Choose or type a name"
          autoComplete="off"
          className={`${inputClass(Boolean(error), edited)} pr-10`}
        />
        <Icon
          name="down"
          className={`text-muted pointer-events-none absolute inset-y-0 right-3.5 my-auto size-4 transition-transform ${showsList ? "rotate-180" : ""}`}
        />
        {showsList && (
          <div
            id={listId}
            role="listbox"
            aria-label={label}
            // Keeps the keyboard in the field, so a press doesn't close the list first.
            onMouseDown={(event) => event.preventDefault()}
            className="bg-card border-line absolute inset-x-0 top-full z-10 mt-2 max-h-72 overflow-y-auto overscroll-contain rounded-lg border shadow-[0_16px_40px_-8px_rgb(14_75_59/0.2)]"
          >
            {groups.map(({ title, names }, group) => {
              const first = group === 0 ? 0 : groups[0]!.names.length;
              return (
                <div
                  key={title}
                  role="group"
                  aria-labelledby={`${listId}-${title}`}
                  className="border-line/60 border-b py-2 last:border-b-0"
                >
                  <p
                    id={`${listId}-${title}`}
                    className="text-muted px-4 pt-1.5 pb-1 text-sm font-medium"
                  >
                    {title}
                  </p>
                  {names.map((person, index) => (
                    <div key={person} {...option(first + index, person)}>
                      <Initial name={person} isTeam={title === "Team"} />
                      <span className="min-w-0 wrap-anywhere">{person}</span>
                    </div>
                  ))}
                </div>
              );
            })}
            {isNew && (
              <div {...option(options.length - 1, newName)}>
                <Icon name="add" className="text-main size-5" />
                <span className="text-heading min-w-0 font-semibold wrap-anywhere">
                  Use “{newName}”
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      {error && <FieldError id={`${name}-note`}>{error}</FieldError>}
    </div>
  );
}
