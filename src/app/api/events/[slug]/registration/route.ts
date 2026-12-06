// Registration confirmation emails are paused for now (only sign-up/recovery codes are emailed).
// To restore them, uncomment the two imports below and the block marked "Confirmation email" further down.
// import { after } from "next/server";
import { currentSession } from "@/lib/member-access";
import { failure, InputError, rateLimit, requestBody } from "@/lib/guards";
import { changeRegistration } from "@/lib/events";
import { eventSlug } from "@/lib/community-models";
// import { sendRegistrationEmail } from "@/lib/mail";
import { isProfileComplete } from "@/lib/profile";

export const runtime = "nodejs";
// Leaves time for the confirmation email (currently paused), including a fallback to the backup SMTP account.
export const maxDuration = 60;
export async function POST(req: Request, ctx: RouteContext<"/api/events/[slug]/registration">) {
  try {
    const { slug } = await ctx.params;
    if (!eventSlug.test(slug)) throw new InputError("This event could not be found.", 404);
    const session = await currentSession();
    if (!session) throw new InputError("Sign in to register for this event.", 401);
    const { user } = session;
    if (!user.emailVerified || !isProfileComplete(user))
      throw new InputError("Complete your profile before registering.", 403);
    const data = await requestBody(req);
    const { intent } = data;
    if (intent !== "register" && intent !== "cancel") throw new InputError("Unknown registration action.");
    await rateLimit("event-registration:" + user.id, 20, 900);
    const result = await changeRegistration(slug, user, intent, data);
    // Confirmation email (paused). The confirmation goes to the signed-in leader once, when the team first registers.
    // if (result.status === "registered" && result.team) {
    //   const team = result.team;
    //   after(async () => {
    //     try {
    //       await sendRegistrationEmail(user.email, result.event, team);
    //     } catch {
    //       console.error("Registration confirmation email could not be delivered.");
    //     }
    //   });
    // }
    return Response.json(
      { status: result.status, team: result.team, whatsappLink: result.event.whatsappLink ?? null },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
