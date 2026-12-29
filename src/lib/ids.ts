import "server-only";
import { ObjectId } from "mongodb";
import { z } from "zod";

/** IDs arrive as text and become ObjectIds. */
export const objectId = z
  .string("This ID isn’t valid")
  .regex(/^[0-9a-f]{24}$/i, "This ID isn’t valid")
  .transform((id) => new ObjectId(id));
