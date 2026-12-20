import Link from "next/link";
import { Announcement } from "@/lib/community-models";
import { database } from "@/lib/db";

// How many announcements the home page shows, and how long each preview may be. The preview is
// also capped at three lines in CSS, so "Read more" appears for anything that may not fit them.
const homeCount = 3;
const previewLength = 110;
const readMoreAfter = 70;

// Every published announcement, newest first. Used by the home page and /announcements.
export async function publishedAnnouncements() {
  if (!process.env.MONGODB_URI) return [];
  await database();
  return Announcement.find({ published: true }).sort({ createdAt: -1, _id: -1 }).select("title message createdAt").lean();
}

// The anchor of one announcement on /announcements, so a link can jump straight to it.
export function announcementAnchor(id: unknown) {
  return `a-${String(id)}`;
}

export function AnnouncementDate({ date }: { date: Date }) {
  return (
    <time dateTime={date.toISOString()}>
      {date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}
    </time>
  );
}

// First part of the message on one line, cut at a word so it never stops mid-word.
function preview(message: string) {
  const flat = message.replace(/\s+/g, " ").trim();
  if (flat.length <= previewLength) return { text: flat, cut: flat.length > readMoreAfter };
  const end = flat.lastIndexOf(" ", previewLength);
  return { text: flat.slice(0, end > 80 ? end : previewLength).replace(/[\s.,;:!?-]+$/, "") + "…", cut: true };
}

// Home page notice board: the latest few announcements as a title and a short preview.
export async function Announcements() {
  const all = await publishedAnnouncements().catch(() => null);
  const items = all?.slice(0, homeCount);
  return (
    <section id="announcements" className="notice-board" aria-labelledby="notice-title">
      <div className="notice-heading">
        <span className="notice-icon" aria-hidden="true">≋</span>
        <h2 id="notice-title">Announcements</h2>
        {!!all?.length && <Link className="text-link notice-all" href="/announcements">View all</Link>}
      </div>
      {!items ? (
        <p role="status">Updates are temporarily unavailable.</p>
      ) : items.length ? (
        <div className="notice-list">
          {items.map((item) => {
            const href = `/announcements#${announcementAnchor(item._id)}`;
            const { text, cut } = preview(item.message);
            return (
              <article key={String(item._id)}>
                <AnnouncementDate date={item.createdAt} />
                <h3><Link href={href}>{item.title}</Link></h3>
                <p>{text}</p>
                {cut && (
                  <Link className="notice-more" href={href} aria-label={`Read more: ${item.title}`}>
                    Read more <span aria-hidden="true">→</span>
                  </Link>
                )}
              </article>
            );
          })}
          {all!.length > homeCount && (
            <Link className="notice-older" href="/announcements">
              {all!.length - homeCount} older {all!.length - homeCount === 1 ? "announcement" : "announcements"} <span aria-hidden="true">→</span>
            </Link>
          )}
        </div>
      ) : (
        <div className="notice-empty">
          <h3>No announcements yet</h3>
          <p>Workshop dates and updates from the club will appear here.</p>
        </div>
      )}
    </section>
  );
}
