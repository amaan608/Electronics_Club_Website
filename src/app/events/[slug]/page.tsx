import Link from "next/link";
import { notFound } from "next/navigation";
import { ScrambleText } from "@/components/motion";
import { EventRegistration, statusLabel } from "@/components/event-registration";
import { EventVisual, teamSizeLabel } from "@/components/event-card";
import { eventSlug } from "@/lib/community-models";
import { publishedEvent } from "@/lib/events";
import { eventDate } from "@/lib/format";

async function load(params: PageProps<"/events/[slug]">["params"]) {
  const { slug } = await params;
  return eventSlug.test(slug) ? publishedEvent(slug) : null;
}
export async function generateMetadata({ params }: PageProps<"/events/[slug]">) {
  const event = await load(params).catch(() => null);
  return { title: event?.name ?? "Event", description: event?.summary };
}
// Every event page is rendered from its database record.
export default async function EventPage({ params }: PageProps<"/events/[slug]">) {
  const event = await load(params);
  if (!event) notFound();
  const open = event.registrationStatus === "open";
  return (
    <div className="wrap inner-page">
      <div className="crumb">
        <Link href="/events">Events</Link>
        <span>/</span>
        {event.name}
      </div>
      <div className="detail-grid">
        <div>
          <p className="sup"><span className="square" />{statusLabel(event)}</p>
          <h1 className="display"><ScrambleText text={event.name} /></h1>
          <p className="lede">{event.summary}</p>
          <div className="actions">
            {open && <Link className="button primary" href={`/events/${event.slug}/register`}>Register now</Link>}
            <a className="button" href="#registration">Registration details</a>
          </div>
        </div>
        <EventVisual event={event} priority />
      </div>
      <h2 className="block-title">Event datasheet</h2>
      <dl className="datasheet">
        <div><dt>When</dt><dd>{eventDate(event.startsAt)}</dd></div>
        {event.venue && <div><dt>Where</dt><dd>{event.venue}</dd></div>}
        <div><dt>Team size</dt><dd>{teamSizeLabel(event)} (including the leader)</dd></div>
        {event.capacity && <div><dt>Maximum teams</dt><dd>{event.capacity}</dd></div>}
        <div><dt>Registration</dt><dd>{statusLabel(event)}</dd></div>
        {event.description && <div><dt>About</dt><dd className="prose">{event.description}</dd></div>}
      </dl>
      <div className="event-registration-row" id="registration">
        <EventRegistration event={event} />
      </div>
    </div>
  );
}
