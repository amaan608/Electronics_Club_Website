import Link from "next/link";
import { CornerMarks } from "./mark";
import { ClubImage } from "./club-image";
import { statusLabel } from "./event-registration";
import { eventDate } from "@/lib/format";
import { teamRange, type publishedEvent } from "@/lib/events";

export type EventRecord = NonNullable<Awaited<ReturnType<typeof publishedEvent>>>;

export function teamSizeLabel(event: EventRecord) {
  const { min, max } = teamRange(event);
  return max === 1 ? "Solo" : min === max ? `Teams of ${min}` : `Teams of ${min}–${max}`;
}

// The event's poster from Cloudinary, or its name in dot-matrix type until one is added.
export function EventVisual({ event, priority = false }: { event: EventRecord; priority?: boolean }) {
  return (
    <div className="event-art">
      <CornerMarks />
      {event.image ? (
        <ClubImage src={event.image} alt={`Poster for ${event.name}`} width={1200} height={675} priority={priority} className="event-poster" />
      ) : (
        <div className="event-placeholder" aria-hidden="true">
          <span className="event-art-head"><span>{statusLabel(event)}</span><span>{eventDate(event.startsAt)}</span></span>
          <b>{event.name}</b>
        </div>
      )}
    </div>
  );
}

export function EventCard({ event, priority = false }: { event: EventRecord; priority?: boolean }) {
  const open = event.registrationStatus === "open";
  return (
    <article className="event-card">
      <EventVisual event={event} priority={priority} />
      <div className="event-copy">
        <p className="sup">
          <span className="square" />
          {statusLabel(event)}
        </p>
        <h3>{event.name}</h3>
        <p>{event.summary}</p>
        <div className="tags">
          <span>{eventDate(event.startsAt)}</span>
          {event.venue && <span>{event.venue}</span>}
          <span>{teamSizeLabel(event)}</span>
        </div>
        <div className="card-actions">
          {open && (
            <Link className="button primary" href={`/events/${event.slug}/register`}>
              Register now
            </Link>
          )}
          <Link className="text-link" href={`/events/${event.slug}`}>
            View event details
          </Link>
        </div>
      </div>
    </article>
  );
}
