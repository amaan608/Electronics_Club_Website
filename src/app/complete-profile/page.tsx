import { ScrambleText } from "@/components/motion";
import { redirect } from "next/navigation";
import { pendingEnrollment } from "@/lib/enrollment";
import { currentSession } from "@/lib/member-access";
import { MemberForm } from "@/components/member-form";
import { returnPath } from "@/lib/return-path";
import { isProfileComplete } from "@/lib/profile";

export const metadata = { title: "Complete your profile", robots: { index: false } };
// Shown after Google sign-up, and to existing accounts that are missing profile details.
export default async function CompleteProfile({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await currentSession();
  const next = returnPath((await searchParams).next);
  if (isProfileComplete(session?.user)) redirect(next);
  const pending = session ? null : await pendingEnrollment();
  if (!session && !pending) redirect("/login?profile=expired");
  const user = session?.user;
  return (
    <div className="auth-wrap">
      <section className="auth-panel">
        <p className="sup"><span className="square" />{session ? "YOUR PROFILE" : "NEW ACCOUNT"}</p>
        <h1 className="display"><ScrambleText text="Complete profile" /></h1>
        <p>{user?.email ?? pending?.email}</p>
        <p>
          {session
            ? "Add the missing details to keep using your account. You’ll get a User ID once your profile is complete."
            : "Check the name from your Google account and add the rest of your details. You’ll get a User ID when you finish."}{" "}
          Club admins see these details when you register for an event or send a query.
        </p>
        <MemberForm
          mode={session ? "profile" : "google"}
          values={user ? { name: user.name, phone: user.phone, college: user.college, department: user.department, year: user.year } : { name: pending?.name ?? "" }}
          next={next}
        />
      </section>
    </div>
  );
}
