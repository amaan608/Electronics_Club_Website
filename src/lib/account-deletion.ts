import "server-only";
import { Types } from "mongoose";
import { database } from "./db";
import { Account, Challenge, GoogleEnrollment, User } from "./models";
import { ClubEvent, EventRegistration, MemberQuery } from "./community-models";
import { InputError } from "./guards";

// Permanently deletes a member's account and the data that belongs to it, in one transaction:
// the profile, sign-in methods and sessions, every team they registered (with its teammates, freeing
// the event spot), and their queries. Teams led by someone else, where this member is only a teammate,
// belong to that leader and are left as they are.
export async function deleteAccount(userId: string) {
  const conn = await database();
  const id = new Types.ObjectId(userId);
  await conn.transaction(async (session) => {
    const user = await User.findById(id).session(session);
    if (!user) throw new InputError("This account no longer exists.", 404);
    if (user.role === "admin" && (await User.countDocuments({ role: "admin", _id: { $ne: id } }).session(session)) === 0)
      throw new InputError("You’re the only administrator. Make someone else an admin in Admin → Members before deleting your account.", 409);

    const teams = await EventRegistration.find({ user: id }).select("event status").session(session).lean();
    for (const team of teams)
      if (team.status === "registered")
        await ClubEvent.updateOne({ _id: team.event, registeredCount: { $gt: 0 } }, { $inc: { registeredCount: -1 } }, { session });
    await EventRegistration.deleteMany({ user: id }, { session });
    await MemberQuery.deleteMany({ userId: id }, { session });
    await Challenge.deleteMany({ email: user.email }, { session });
    await GoogleEnrollment.deleteMany({ email: user.email }, { session });
    await Account.deleteMany({ userId: id }, { session });
    await conn.db!.collection("session").deleteMany({ userId: id }, { session });
    await User.deleteOne({ _id: id }, { session });
  });
}
