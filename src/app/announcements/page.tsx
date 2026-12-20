import { PageHeading } from "@/components/page-heading";
import { AnnouncementDate, announcementAnchor, publishedAnnouncements } from "@/components/announcements";

export const metadata = {
  title: "Announcements",
  description: "Workshop dates, event updates and news from the Electronics Club, IIT Guwahati.",
};

// Every published announcement in full, newest first. The home page links to each one by its anchor.
export default async function AnnouncementsPage() {
  const items = await publishedAnnouncements().catch(() => null);
  return (
    <div className="wrap inner-page">
      <PageHeading
        section="Announcements"
        crumb={false}
        title="Announcements"
        description="Workshop dates, event updates and news from the club."
      />
      {items === null ? (
        <p role="status" className="events-status">Announcements are temporarily unavailable.</p>
      ) : items.length ? (
        <div className="announcement-list">
          {items.map((item) => (
            <article key={String(item._id)} id={announcementAnchor(item._id)} className="announcement">
              <AnnouncementDate date={item.createdAt} />
              <h2>{item.title}</h2>
              <p>{item.message}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="events-status">No announcements yet. Workshop dates and updates from the club will appear here.</p>
      )}
    </div>
  );
}
