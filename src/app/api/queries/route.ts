import { currentSession } from "@/lib/member-access";
import { failure, InputError, rateLimit, requestBody } from "@/lib/guards";
import { MemberQuery } from "@/lib/community-models";
import { isProfileComplete } from "@/lib/profile";
import { MAX_LIVE_QUERIES } from "@/lib/limits";

const full = () =>
  new InputError(`You can have up to ${MAX_LIVE_QUERIES} queries at a time. Delete one of your queries to ask another.`, 409);

// A member keeps at most MAX_LIVE_QUERIES queries. Each one claims a numbered slot, and the unique
// (userId, slot) index stops two simultaneous requests from going over the limit.
export async function POST(req: Request) {
  try {
    const session = await currentSession();
    if (!session) throw new InputError("Sign in to send a query.", 401);
    const { user } = session;
    if (!isProfileComplete(user) || !user.emailVerified)
      throw new InputError("Complete your member profile before sending a query.", 403);
    const data = await requestBody(req);
    const subject = typeof data.subject === "string" ? data.subject.trim() : "";
    const message = typeof data.message === "string" ? data.message.trim() : "";
    if (!subject || subject.length > 120 || !message || message.length > 2000)
      throw new InputError("Enter a subject (up to 120 characters) and a question (up to 2,000 characters).");
    await rateLimit("queries:" + user.id, 10, 900);
    const existing = await MemberQuery.find({ userId: user.id }).select("slot").lean();
    if (existing.length >= MAX_LIVE_QUERIES) throw full();
    const taken = new Set(existing.map((q) => q.slot));
    const slot = Array.from({ length: MAX_LIVE_QUERIES }, (_, i) => i).find((i) => !taken.has(i));
    if (slot === undefined) throw full();
    try {
      await MemberQuery.create({ userId: user.id, name: user.name, email: user.email, phone: user.phone!, subject, message, slot });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw full();
      throw error;
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
