import "server-only";
import { Types } from "mongoose";
import { database } from "./db";
import { ClubEvent, EventRegistration } from "./community-models";
import { emailAddress, InputError, phoneNumber, studyYear } from "./guards";
import { nextId } from "./ids";
import { isProfileComplete } from "./profile";

export type Member = {
  id: string; name: string; email: string; phone?: string | null;
  college?: string | null; department?: string | null; year?: string | null; userCode?: string | null;
};
export type Participant = {
  participantId: string; role: "Leader" | "Member"; name: string; email: string;
  phone: string; college: string; department: string; year: string;
};
export type Team = { teamCode: string; teamName: string; participants: Participant[] };

const listed = "slug name summary description startsAt venue capacity minTeam maxTeam whatsappLink image featured registeredCount registrationStatus";
const teamFields = "status registeredAt teamCode teamName participantId name email phone college department year members details whatsappLink";

export function teamRange(event: { minTeam?: number | null; maxTeam?: number | null }) {
  const min = event.minTeam ?? 1;
  return { min, max: Math.max(min, event.maxTeam ?? min) };
}

export async function publishedEvents() {
  if (!process.env.MONGODB_URI) return [];
  await database();
  return ClubEvent.find({ published: true }).sort({ startsAt: 1, createdAt: -1 }).select(listed).lean();
}
// The home page's featured event: the one an admin marked, otherwise the next open event.
export async function featuredEvent() {
  if (!process.env.MONGODB_URI) return null;
  await database();
  return (
    (await ClubEvent.findOne({ published: true, featured: true }).select(listed).lean()) ??
    (await ClubEvent.findOne({ published: true, registrationStatus: "open" }).sort({ startsAt: 1, createdAt: -1 }).select(listed).lean())
  );
}
export async function publishedEvent(slug: string) {
  if (!process.env.MONGODB_URI) return null;
  await database();
  return ClubEvent.findOne({ slug, published: true }).select(listed).lean();
}

type StoredRegistration = {
  teamCode?: string | null; teamName?: string | null; participantId?: string | null;
  name: string; email: string; phone: string;
  college?: string | null; department?: string | null; year?: string | null;
  members?: Omit<Participant, "role">[] | null;
  details?: { college?: string; year?: string; teamName?: string; teammates?: { name: string; email: string }[] } | null;
};
// One shape for every registration, including ones saved before Team and Participant IDs existed.
export function teamOf(r: StoredRegistration): Team {
  const legacy = r.details ?? {};
  const leader: Participant = {
    participantId: r.participantId ?? "", role: "Leader", name: r.name, email: r.email, phone: r.phone,
    college: r.college ?? legacy.college ?? "", department: r.department ?? "", year: r.year ?? legacy.year ?? "",
  };
  const members: Participant[] = r.members?.length
    ? r.members.map((m) => ({ ...m, role: "Member" as const }))
    : (legacy.teammates ?? []).map((m) => ({ participantId: "", role: "Member" as const, name: m.name, email: m.email, phone: "", college: "", department: "", year: "" }));
  return { teamCode: r.teamCode ?? "", teamName: r.teamName ?? legacy.teamName ?? "", participants: [leader, ...members] };
}

// The WhatsApp group a team should see: the one saved when it registered, else the event's current one.
export function groupLink(registration: { whatsappLink?: string | null } | null | undefined, event: { whatsappLink?: string | null }) {
  return registration?.whatsappLink || event.whatsappLink || null;
}
export async function registrationOf(eventId: Types.ObjectId, userId: string) {
  return EventRegistration.findOne({ event: eventId, user: userId }).select(teamFields).lean();
}
export async function registrationsOf(userId: string) {
  await database();
  const rows = await EventRegistration.find({ user: userId, status: "registered" })
    .sort({ registeredAt: -1 }).select("event registeredAt teamCode teamName details").lean();
  const events = await ClubEvent.find({ _id: { $in: rows.map((r) => r.event) }, published: true })
    .select("slug name startsAt venue registrationStatus whatsappLink").lean();
  const byId = new Map(events.map((e) => [String(e._id), e]));
  return rows.flatMap((r) => {
    const event = byId.get(String(r.event));
    const teamName = r.teamName ?? (r.details as StoredRegistration["details"])?.teamName;
    return event ? [{ id: String(r._id), registeredAt: r.registeredAt, teamCode: r.teamCode, teamName, event }] : [];
  });
}

function text(value: unknown, message: string, max: number) {
  const result = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!result || result.length > max) throw new InputError(message);
  return result;
}
type TeammateInput = Omit<Participant, "role" | "participantId">;
// Validates the team for an event. Team size counts the leader, so a team of 3 has 2 teammates.
export function teamInput(data: Record<string, unknown>, range: { min: number; max: number }, leaderEmail: string) {
  const list = Array.isArray(data.members) ? data.members : [];
  const fewest = range.min - 1, most = range.max - 1;
  if (list.length < fewest || list.length > most)
    throw new InputError(
      fewest === most
        ? `This event needs exactly ${range.min} team members, including you.`
        : `This event allows ${range.min} to ${range.max} team members, including you.`,
    );
  const teamName = range.max > 1 ? text(data.teamName, "Enter a team name (up to 80 characters).", 80) : "";
  const seen = new Set([leaderEmail.toLowerCase()]);
  const members: TeammateInput[] = list.map((raw, i) => {
    const m = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const who = `teammate ${i + 1}’s`;
    let email: string;
    try { email = emailAddress(m.email); } catch { throw new InputError(`Enter ${who} email address.`); }
    if (seen.has(email)) throw new InputError("Each team member needs a different email address, including yours.");
    seen.add(email);
    return {
      name: text(m.name, `Enter ${who} full name.`, 120),
      email,
      phone: phoneNumber(m.phone, who),
      college: text(m.college, `Enter ${who} college.`, 160),
      department: text(m.department, `Enter ${who} department.`, 120),
      year: studyYear(m.year, who),
    };
  });
  return { teamName, members };
}

export type RegistrationResult = {
  status: "registered" | "updated" | "cancelled";
  event: { name: string; slug: string; startsAt?: Date | null; venue?: string | null; whatsappLink?: string | null };
  team?: Team;
};
export async function changeRegistration(
  slug: string,
  member: Member,
  intent: "register" | "cancel",
  data: Record<string, unknown> = {},
): Promise<RegistrationResult> {
  if (!isProfileComplete(member)) throw new InputError("Complete your profile before registering.", 403);
  const conn = await database();
  try {
    return await saveRegistration(conn, slug, member, intent, data);
  } catch (error) {
    // Two teams saved the same person at the same moment: the unique index lets only one of them through.
    const e = error as { code?: number; keyPattern?: Record<string, unknown> };
    if (e.code === 11000 && e.keyPattern && "participantEmails" in e.keyPattern)
      throw new InputError("Someone on this team was just registered in another team for this event. Check your team and try again.", 409);
    throw error;
  }
}

async function saveRegistration(
  conn: Awaited<ReturnType<typeof database>>,
  slug: string,
  member: Member,
  intent: "register" | "cancel",
  data: Record<string, unknown>,
): Promise<RegistrationResult> {
  return conn.transaction(async (session) => {
    const event = await ClubEvent.findOne({ slug, published: true }).session(session);
    if (!event) throw new InputError("This event could not be found.", 404);
    const info = { name: event.name, slug: event.slug, startsAt: event.startsAt, venue: event.venue, whatsappLink: event.whatsappLink };
    if (event.registrationStatus !== "open")
      throw new InputError(intent === "register" ? "Registration is not open for this event." : "Registration for this event has closed. Contact the club to change it.", 409);
    const current = await EventRegistration.findOne({ event: event._id, user: member.id }).session(session);
    if (intent === "cancel") {
      if (current?.status === "registered") {
        await EventRegistration.updateOne({ _id: current._id }, { $set: { status: "cancelled", cancelledAt: new Date() } }, { session });
        await ClubEvent.updateOne({ _id: event._id, registeredCount: { $gt: 0 } }, { $inc: { registeredCount: -1 } }, { session });
      }
      return { status: "cancelled", event: info };
    }

    const { teamName, members } = teamInput(data, teamRange(event), member.email);
    // One person, one team per event: nobody on this team may be the leader or a teammate of another active team.
    const emails = [member.email.toLowerCase(), ...members.map((m) => m.email)];
    const clash = await EventRegistration.findOne({
      event: event._id, status: "registered", user: { $ne: member.id },
      $or: [{ participantEmails: { $in: emails } }, { email: { $in: emails } }, { "members.email": { $in: emails } }, { "details.teammates.email": { $in: emails } }],
    }).select("email participantEmails members details").session(session).lean();
    if (clash) {
      const legacy = (clash.details as StoredRegistration["details"])?.teammates ?? [];
      const theirs = new Set(
        [clash.email, ...(clash.participantEmails ?? []), ...(clash.members ?? []).map((m) => m.email), ...legacy.map((m) => m.email)]
          .map((e) => String(e).toLowerCase()),
      );
      const taken = emails.find((e) => theirs.has(e));
      throw new InputError(
        taken === emails[0]
          ? "You’re already in another team for this event. Ask that team’s leader to remove you before registering your own team."
          : `${taken} is already in another team for this event. Each person can be in only one team.`,
        409,
      );
    }
    // Teammates keep their Participant ID across edits (matched by email); new teammates get a new one.
    const previous = new Map((current?.members ?? []).map((m) => [m.email, m.participantId]));
    const withIds = [];
    for (const m of members) withIds.push({ ...m, participantId: previous.get(m.email) ?? (await nextId("participant", session)) });
    const teamCode = current?.teamCode ?? (await nextId("team", session));
    const record = {
      name: member.name, email: member.email, phone: member.phone!, participantId: member.userCode!,
      college: member.college!, department: member.department!, year: member.year!,
      teamCode, members: withIds, participantEmails: emails, ...(teamName ? { teamName } : {}),
    };
    const unset = { ...(teamName ? {} : { teamName: 1 }), details: 1 };
    const team = teamOf(record);

    if (current?.status === "registered") {
      // Edits keep the WhatsApp group the team registered with.
      await EventRegistration.updateOne({ _id: current._id }, { $set: record, $unset: unset }, { session, runValidators: true });
      return { status: "updated", event: { ...info, whatsappLink: groupLink(current, event) }, team };
    }
    // The conditional increment holds the seat; concurrent claims conflict on this document.
    const seat = await ClubEvent.updateOne(
      { _id: event._id, ...(event.capacity ? { registeredCount: { $lt: event.capacity } } : {}) },
      { $inc: { registeredCount: 1 } },
      { session },
    );
    if (!seat.modifiedCount) throw new InputError("This event is full.", 409);
    await EventRegistration.updateOne(
      { event: event._id, user: member.id },
      {
        // A new (or renewed) registration joins the event's current WhatsApp group.
        $set: { ...record, status: "registered", registeredAt: new Date(), ...(event.whatsappLink ? { whatsappLink: event.whatsappLink } : {}) },
        $unset: { ...unset, cancelledAt: 1, ...(event.whatsappLink ? {} : { whatsappLink: 1 }) },
      },
      { upsert: true, session, runValidators: true },
    );
    return { status: "registered", event: info, team };
  });
}
