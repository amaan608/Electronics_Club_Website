import { isValidObjectId } from "mongoose";
import { currentSession } from "@/lib/member-access";
import { failure, InputError, requestBody } from "@/lib/guards";
import { MemberQuery } from "@/lib/community-models";

// Members delete their own queries (answered or not) to free a slot. Deletion is permanent.
export async function POST(req: Request, ctx: RouteContext<"/api/queries/[id]">) {
  try {
    const session = await currentSession();
    if (!session) throw new InputError("Sign in to manage your queries.", 401);
    const { id } = await ctx.params;
    const { intent } = await requestBody(req);
    if (intent !== "delete") throw new InputError("Unknown query action.");
    if (!isValidObjectId(id)) throw new InputError("This query could not be found.", 404);
    const removed = await MemberQuery.deleteOne({ _id: id, userId: session.user.id });
    if (!removed.deletedCount) throw new InputError("This query could not be found.", 404);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
