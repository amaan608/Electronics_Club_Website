import "server-only";
import mongoose from "mongoose";
import { setting } from "./config";
import { User, Account, Challenge, RateBucket, GoogleEnrollment } from "./models";
import { Announcement, MemberQuery, ClubEvent, EventRegistration, TeamMember, Project } from "./community-models";
import { brochureProjects, demoProjectSlugs, team2026 } from "./seed-data";

// Runs a seed once per database. The marker insert is atomic, so concurrent servers cannot both seed.
async function seedOnce(db: NonNullable<typeof mongoose.connection.db>, id: string, insert: () => Promise<unknown>) {
  try {
    await db.collection<{ _id: string }>("seed_markers").insertOne({ _id: id });
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return;
    throw error;
  }
  try {
    await insert();
  } catch (error) {
    await db.collection<{ _id: string }>("seed_markers").deleteOne({ _id: id });
    throw error;
  }
}

async function connect() {
  await mongoose.connect(setting("MONGODB_URI"), {
    maxPoolSize: 8,
    serverSelectionTimeoutMS: 8000,
    // A connection the network has silently dropped would otherwise hang every page that reuses it.
    // Replace connections left idle, and give up on any request that gets no answer.
    maxIdleTimeMS: 30000,
    socketTimeoutMS: 15000,
    autoIndex: false,
    autoCreate: false,
    // The campus network drops the larger post-quantum TLS handshake Node sends by default,
    // so connections to Atlas hang. Offer only the classic key exchanges.
    ecdhCurve: "X25519:prime256v1:secp384r1",
  });
  // Await uniqueness before the first OAuth callback or concurrent OTP request.
  await Promise.all(
    [User, Account, Challenge, RateBucket, GoogleEnrollment, Announcement, MemberQuery, ClubEvent, EventRegistration, TeamMember, Project].map((m) => m.createIndexes()),
  );
  const db = mongoose.connection.db!;
  await Promise.all([
    db.collection("session").createIndex({ token: 1 }, { unique: true }),
    db
      .collection("session")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db
      .collection("verification")
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  // Team and projects start from the seed data; deleting entries later does not bring them back.
  await Promise.all([
    // Events created with a single "team size" get the same minimum and maximum.
    seedOnce(db, "event-team-range", () =>
      db.collection("events").updateMany({ teamSize: { $exists: true } }, [
        { $set: { minTeam: { $ifNull: ["$minTeam", "$teamSize"] }, maxTeam: { $ifNull: ["$maxTeam", "$teamSize"] } } },
        { $unset: "teamSize" },
      ]),
    ),
    // Registrations saved before the one-team-per-person rule get their participant email list.
    // A registration that already clashes with another is skipped rather than failing startup.
    seedOnce(db, "participant-emails", async () => {
      const rows = await db.collection("event_registrations").find({ participantEmails: { $exists: false } }).toArray();
      for (const r of rows) {
        const mates = (r.members ?? r.details?.teammates ?? []) as { email?: string }[];
        const emails = [...new Set([r.email, ...mates.map((m) => m.email)].filter(Boolean).map((e) => String(e).toLowerCase()))];
        try {
          await db.collection("event_registrations").updateOne({ _id: r._id }, { $set: { participantEmails: emails } });
        } catch {
          console.warn("A registration shares a participant with another team and was left unchanged.");
        }
      }
    }),
    seedOnce(db, "team-2026-27", () => TeamMember.insertMany(team2026)),
    // Replaces the old demo projects with the club's real ones. Projects added in the admin panel are kept,
    // and a slug that already exists is left as it is.
    seedOnce(db, "brochure-projects-2026", async () => {
      await Project.deleteMany({ slug: { $in: demoProjectSlugs } });
      await Project.bulkWrite(
        brochureProjects.map((project) => ({
          updateOne: { filter: { slug: project.slug }, update: { $setOnInsert: project }, upsert: true },
        })),
      );
    }),
  ]);
  return mongoose.connection;
}
const cache = globalThis as typeof globalThis & {
  electronicsDatabase?: ReturnType<typeof connect>;
};
export function database() {
  return (cache.electronicsDatabase ??= connect().catch((error) => {
    delete cache.electronicsDatabase;
    throw error;
  }));
}
