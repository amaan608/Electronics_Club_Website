import "server-only";
import mongoose, { type ClientSession } from "mongoose";

// Readable IDs such as EC26-U00042 (user), EC26-T0007 (team) and EC26-P00123 (participant).
// Each kind has its own counter per year; the atomic $inc means two requests never get the same number.
const kinds = { user: ["U", 5], team: ["T", 4], participant: ["P", 5] } as const;
export type IdKind = keyof typeof kinds;

export async function nextId(kind: IdKind, session?: ClientSession) {
  const year = String(new Date().getFullYear()).slice(-2);
  const [letter, width] = kinds[kind];
  const counter = await mongoose.connection.db!
    .collection<{ _id: string; seq: number }>("id_counters")
    .findOneAndUpdate({ _id: `${kind}-${year}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after", session });
  return `EC${year}-${letter}${String(counter!.seq).padStart(width, "0")}`;
}
