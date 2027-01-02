"use client";

import { useState } from "react";
import type { Removal } from "@/modules/team/team";
import { closeRemovalsAction } from "./actions";
import { Notice } from "./[id]/notice";
import { send } from "./send";

/** Tells someone who was removed from a team, wherever they land after login. */
export function RemovalNotice({ removals }: { removals: Removal[] }) {
  const [isClosed, setIsClosed] = useState(false);
  if (isClosed || removals.length === 0) return null;

  function close() {
    setIsClosed(true);
    // If this fails, the message only comes back on the next visit.
    void send(() => closeRemovalsAction(removals.map(({ weddingId }) => weddingId)));
  }

  return (
    <Notice onClose={close}>
      {removals.map(({ weddingId, couple: { brideName, groomName } }) => (
        <p key={weddingId} className="wrap-anywhere">
          <strong className="text-heading font-semibold">
            You’re no longer in {brideName} &amp; {groomName}’s team.
          </strong>{" "}
          If that’s a mistake, ask them to add you again.
        </p>
      ))}
    </Notice>
  );
}
