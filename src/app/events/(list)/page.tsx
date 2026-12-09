import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import { EventCard } from "@/components/event-card";
import { publishedEvents } from "@/lib/events";

export const metadata = { title: "Events" };
export default async function Events() {
  const events = await publishedEvents().catch(() => null);
  return (
    <div className="wrap inner-page">
      <PageHeading
        section="Events"
        title="Events"
        description="Courses, workshops, and competitions for people who learn by building."
      />
      {events === null ? (
        <p role="status" className="events-status">Events are temporarily unavailable.</p>
      ) : events.length ? (
        <div className="event-list">
          {events.map((e, i) => <EventCard key={e.slug} event={e} priority={i === 0} />)}
        </div>
      ) : (
        <p className="events-status">New events will be announced soon. Check the <Link className="text-link" href="/announcements">announcements</Link>.</p>
      )}
    </div>
  );
}
