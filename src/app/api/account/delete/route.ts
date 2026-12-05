import { NextResponse } from "next/server";
import { currentSession } from "@/lib/member-access";
import { failure, InputError, rateLimit, requestBody } from "@/lib/guards";
import { deleteAccount } from "@/lib/account-deletion";

export const runtime = "nodejs";
// The member confirms by typing their email address. Same-origin JSON only (checked by requestBody).
export async function POST(req: Request) {
  try {
    const session = await currentSession();
    if (!session) throw new InputError("Sign in to delete your account.", 401);
    const { confirm } = await requestBody(req);
    if (typeof confirm !== "string" || confirm.trim().toLowerCase() !== session.user.email.toLowerCase())
      throw new InputError("Type your account email exactly to confirm.");
    await rateLimit("delete-account:" + session.user.id, 5, 900);
    await deleteAccount(session.user.id);
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    // The session is already gone from the database; also clear the browser's cookies.
    for (const name of ["better-auth.session_token", "__Secure-better-auth.session_token"])
      response.cookies.set(name, "", { path: "/", maxAge: 0, secure: name.startsWith("__Secure-"), httpOnly: true });
    return response;
  } catch (error) {
    return failure(error);
  }
}
