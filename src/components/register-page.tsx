import { ScrambleText } from "./motion";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentSession } from "@/lib/member-access";
import { eventSlug } from "@/lib/community-models";
import { publishedEvent, registrationOf, teamOf, teamRange } from "@/lib/events";
import { eventDate } from "@/lib/format";
import { isProfileComplete, studyYears } from "@/lib/profile";
import { RegistrationForm } from "./registration-form";
import { seatsLeft, statusLabel } from "./event-registration";
import { TeamSummary } from "./team-summary";
import { CornerMarks } from "./mark";

// The registration form for /events/[slug]/register. Members must be signed in.
export async function RegisterPage({ slug }: { slug: string }) {
  if (!eventSlug.test(slug)) notFound();
  const here = `/events/${slug}/register`;
  const session = await currentSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(here)}`);
  const { user } = session;
  if (!isProfileComplete(user)) redirect(`/complete-profile?next=${encodeURIComponent(here)}`);
  const event = await publishedEvent(slug);
  if (!event) notFound();
  const registration = await registrationOf(event._id, user.id);
  const registered = registration?.status === "registered";
  const team = registered && registration ? teamOf(registration) : null;
  const open = event.registrationStatus === "open";
  const left = seatsLeft(event);
  const { min, max } = teamRange(event);
  return (
    <div className="wrap inner-page">
      <div className="crumb">
        <Link href="/events">Events</Link>
        <span>/</span>
        <Link href={`/events/${slug}`}>{event.name}</Link>
        <span>/</span>
        Register
      </div>
      <div className="register-layout">
        <div className="register-main-col">
          {team && <TeamSummary eventName={event.name} team={team} whatsappLink={event.whatsappLink} />}
          <section className="surface register-main" aria-labelledby="register-title">
            <p className="sup"><span className="square" />{registered ? "EDIT REGISTRATION" : statusLabel(event)}</p>
            <h1 id="register-title" className="display register-title"><ScrambleText text={registered ? "Your team" : "Register"} /></h1>
            {open && (registered || left !== 0) ? (
              <>
                {!registered && (
                  <p className="register-note">
                    {max > 1
                      ? "You’re the team leader. Add your team name and your teammates’ details. Everyone gets a Participant ID."
                      : "Check your details on the right and submit to reserve your spot."}
                  </p>
                )}
                <RegistrationForm
                  slug={slug}
                  min={min}
                  max={max}
                  years={studyYears}
                  leaderCollege={user.college ?? ""}
                  initial={team ? { teamName: team.teamName, members: team.participants.slice(1) } : null}
                  registered={registered}
                />
              </>
            ) : (
              <p className="register-note">
                {!open
                  ? event.registrationStatus === "closed"
                    ? "Registration for this event has closed."
                    : "Registration hasn’t opened yet. Check the announcements for dates."
                  : "All team spots are taken."}
                {registered && " Contact the club through Queries to change your registration."}
              </p>
            )}
          </section>
        </div>
        <aside className="register-side">
          <section className="surface">
            <CornerMarks />
            <p className="sup">Event</p>
            <h2>{event.name}</h2>
            <dl className="mini-sheet">
              <div><dt>When</dt><dd>{eventDate(event.startsAt)}</dd></div>
              {event.venue && <div><dt>Where</dt><dd>{event.venue}</dd></div>}
              <div><dt>Team size</dt><dd>{max === 1 ? "Solo" : min === max ? `${min} members` : `${min}–${max} members`}</dd></div>
              {left !== null && <div><dt>Team spots left</dt><dd>{left}</dd></div>}
            </dl>
          </section>
          <section className="surface">
            <p className="sup">{max > 1 ? "Team leader" : "Registering as"}</p>
            <h2>{user.name}</h2>
            <dl className="mini-sheet">
              <div><dt>User ID</dt><dd className="mono">{user.userCode}</dd></div>
              <div><dt>Email</dt><dd>{user.email}</dd></div>
              <div><dt>Mobile</dt><dd>{user.phone}</dd></div>
              <div><dt>College</dt><dd>{user.college}</dd></div>
              <div><dt>Department</dt><dd>{user.department} · {user.year}</dd></div>
            </dl>
            <p className="form-hint">Your User ID is also your Participant ID for every event.</p>
            <Link className="text-link" href="/account#profile">Edit profile</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
