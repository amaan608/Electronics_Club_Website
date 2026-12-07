import { currentSession } from "@/lib/member-access";
import { failure, InputError, profileDetails, rateLimit, requestBody } from "@/lib/guards";
import { User } from "@/lib/models";
import { nextId } from "@/lib/ids";

// Saves the signed-in member's profile. Accounts created before User IDs existed receive one here.
export async function POST(req: Request) {
  try {
    const session = await currentSession();
    if (!session) throw new InputError("Sign in to complete your profile.", 401);
    const details = profileDetails(await requestBody(req));
    await rateLimit("profile:" + session.user.id, 20, 900);
    await User.updateOne({ _id: session.user.id }, { $set: details }, { runValidators: true });
    if (!session.user.userCode) {
      const userCode = await nextId("user");
      await User.updateOne({ _id: session.user.id, userCode: { $exists: false } }, { $set: { userCode } });
    }
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
