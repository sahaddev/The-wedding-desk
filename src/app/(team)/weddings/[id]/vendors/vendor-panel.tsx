"use client";

import { useState } from "react";
import { Field } from "@/app/(auth)/form-parts";
import { type CategoryChoices, spelledByOthers } from "@/lib/categories";
import { checkPhone, readPhone } from "@/lib/phone";
import type { Result } from "@/lib/result";
import type { Vendor, VendorDetails } from "@/modules/vendors/types";
import { findMistakes, readField } from "../../answers";
import { TextAreaField } from "../../fields";
import { newId } from "../../new-id";
import { CategoryField } from "../category-field";
import { RecordPanel } from "../record-panel";
import {
  createVendorAction,
  deleteVendorAction,
  getLatestVendorAction,
  updateVendorAction,
} from "./actions";

const LABELS = {
  name: "Name",
  category: "Category",
  phone: "Phone number",
  note: "Note",
};

type Answers = Record<keyof typeof LABELS, string>;

const EMPTY: Answers = { name: "", category: "", phone: "", note: "" };

const toAnswers = ({ name, category, phone, note }: VendorDetails): Answers => ({
  name,
  category,
  phone,
  note: note ?? "",
});

const toDetails = ({ note, ...rest }: Answers) => ({ ...rest, note: note || null });

const read = (form: HTMLFormElement): Answers => {
  const phone = readField(form, "phone");
  return {
    name: readField(form, "name"),
    category: readField(form, "category"),
    // Other spaces in the same number are no edit.
    phone: readPhone(phone) ?? phone,
    note: readField(form, "note"),
  };
};

function check(form: HTMLFormElement, answers: Answers) {
  const wrong = findMistakes(form, answers, ["name", "category", "phone"]) ?? {};
  if (!answers.category) wrong.category = "Choose a category";
  const phone = checkPhone(answers.phone);
  if (!wrong.phone && "problem" in phone) wrong.phone = phone.problem;
  return Object.keys(wrong).length > 0 ? wrong : null;
}

/** Adds a vendor, or edits the `saved` one. */
export function VendorPanel({
  weddingId,
  saved,
  choices,
  page,
  onClose,
  onDone,
}: {
  weddingId: string;
  saved?: Vendor;
  choices: CategoryChoices;
  page: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [vendorId] = useState(newId);
  const [first] = useState<Answers>(() => (saved ? toAnswers(saved) : EMPTY));
  return (
    <RecordPanel
      subject="vendor"
      labels={LABELS}
      first={first}
      read={read}
      check={check}
      add={(answers) =>
        createVendorAction(weddingId, { ...toDetails(answers), vendorId })
      }
      saved={
        saved && {
          save: (answers, opened) =>
            updateVendorAction(weddingId, saved.id, {
              ...toDetails(answers),
              opened: toDetails(opened),
            }),
          readLatest: async (): Promise<Result<Answers>> => {
            const latest = await getLatestVendorAction(weddingId, saved.id);
            return latest.ok ? { ok: true, data: toAnswers(latest.data) } : latest;
          },
          deletion: {
            remove: () => deleteVendorAction(weddingId, saved.id),
            summary: `${saved.name}, ${saved.phone}.`,
          },
        }
      }
      page={page}
      onClose={onClose}
      onDone={onDone}
    >
      {(field, pick) => (
        <>
          <Field
            {...field("name")}
            type="text"
            placeholder="Such as: Lakshmi Caterers"
            autoComplete="off"
            required
          />
          <CategoryField
            {...field("category")}
            categories={choices.categories}
            spelledByOthers={spelledByOthers(choices, saved?.category)}
            onPick={(category) => pick("category", category)}
          />
          <Field
            {...field("phone")}
            type="tel"
            placeholder="98765 43210"
            autoComplete="off"
            required
          />
          <TextAreaField
            {...field("note")}
            rows={2}
            placeholder="Such as: Ask for Suresh"
          />
        </>
      )}
    </RecordPanel>
  );
}
