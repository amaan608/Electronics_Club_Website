import "server-only";
import { isValidObjectId, Types } from "mongoose";
import { ClubEvent, EventRegistration } from "./community-models";
import { InputError } from "./guards";
import { teamOf } from "./events";

export type RegistrationFilter = { event?: string; status?: string };
export function registrationQuery({ event, status = "registered" }: RegistrationFilter) {
  if (event && !isValidObjectId(event)) throw new InputError("Unknown event.", 400);
  if (!["registered", "cancelled", "all"].includes(status)) throw new InputError("Unknown status.", 400);
  return {
    ...(event ? { event: new Types.ObjectId(event) } : {}),
    ...(status === "all" ? {} : { status: status as "registered" | "cancelled" }),
  };
}
// One entry per team, shared by the admin tables and the CSV so both show the same records.
export async function registrationRows(filter: RegistrationFilter, limit?: number) {
  let query = EventRegistration.find(registrationQuery(filter))
    .sort({ event: 1, registeredAt: 1 })
    .select("event teamCode teamName participantId name email phone college department year members details registeredAt status");
  if (limit) query = query.limit(limit);
  const rows = await query.lean();
  const events = await ClubEvent.find({ _id: { $in: [...new Set(rows.map((r) => String(r.event)))] } }).select("name").lean();
  const names = new Map(events.map((e) => [String(e._id), e.name]));
  return rows.map((r) => ({
    id: String(r._id),
    event: names.get(String(r.event)) ?? "",
    registeredAt: r.registeredAt,
    status: r.status,
    ...teamOf(r),
  }));
}
// Spreadsheet apps evaluate cells starting with these characters as formulas.
function cell(value: unknown) {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
// One row per participant, so each person's details sit in their own columns.
export function toCsv(rows: Awaited<ReturnType<typeof registrationRows>>) {
  const header = ["Event", "Team ID", "Team name", "Role", "Participant ID", "Name", "Email", "Phone", "College", "Department", "Year", "Registered at", "Status"];
  const lines: unknown[][] = [header];
  for (const r of rows)
    for (const p of r.participants)
      lines.push([r.event, r.teamCode, r.teamName, p.role, p.participantId, p.name, p.email, p.phone, p.college, p.department, p.year, r.registeredAt, r.status]);
  return "\uFEFF" + lines.map((line) => line.map(cell).join(",")).join("\r\n") + "\r\n";
}
