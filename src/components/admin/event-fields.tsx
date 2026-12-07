import { toIstInput } from "@/lib/admin";

type EventValues = {
  slug?: string;
  name?: string;
  summary?: string;
  description?: string | null;
  venue?: string | null;
  startsAt?: Date | null;
  capacity?: number | null;
  minTeam?: number | null;
  maxTeam?: number | null;
  whatsappLink?: string | null;
  image?: string | null;
  featured?: boolean | null;
  registrationStatus?: string | null;
  published?: boolean | null;
};
export function EventFields({ event = {} }: { event?: EventValues }) {
  return (
    <>
      <fieldset>
        <legend>Basics</legend>
        <div className="form-row">
          <label className="field">Event name<input name="name" required maxLength={120} defaultValue={event.name ?? ""} /></label>
          <label className="field">
            URL slug
            <input name="slug" required maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" defaultValue={event.slug ?? ""} placeholder="soldering-workshop" />
          </label>
        </div>
        <label className="field">Summary<textarea name="summary" required maxLength={240} rows={2} defaultValue={event.summary ?? ""} /></label>
        <label className="field">Description<textarea name="description" maxLength={5000} rows={5} defaultValue={event.description ?? ""} /></label>
      </fieldset>
      <fieldset>
        <legend>Schedule and seats</legend>
        <div className="form-row">
          <label className="field">Starts (IST)<input type="datetime-local" name="startsAt" defaultValue={toIstInput(event.startsAt)} /></label>
          <label className="field">Venue<input name="venue" maxLength={120} defaultValue={event.venue ?? ""} placeholder="Online, or a room on campus" /></label>
          <label className="field">Maximum teams<input type="number" name="capacity" min={1} defaultValue={event.capacity ?? ""} placeholder="No limit" /></label>
        </div>
        <p className="form-hint">Maximum teams is how many registrations the event accepts; a team of any size counts once. Leave it empty for no limit.</p>
        <div className="form-row">
          <label className="field">
            Minimum team members
            <input type="number" name="minTeam" min={1} max={20} required defaultValue={event.minTeam ?? 1} />
          </label>
          <label className="field">
            Maximum team members
            <input type="number" name="maxTeam" min={1} max={20} defaultValue={event.maxTeam ?? event.minTeam ?? 1} />
          </label>
        </div>
        <p className="form-hint">Both numbers include the team leader. Use 1 and 1 for a solo event. With a maximum above 1, the form asks for a team name and every teammate’s details.</p>
        <label className="field">
          WhatsApp group link
          <input name="whatsappLink" maxLength={300} defaultValue={event.whatsappLink ?? ""} placeholder="https://chat.whatsapp.com/…" />
        </label>
        <p className="form-hint">Shown to the team after they register. Changing it only affects new registrations: teams already registered keep the group they were given. Leave empty if there is no group.</p>
      </fieldset>
      <fieldset>
        <legend>Poster</legend>
        <label className="field">
          Image URL (Cloudinary)
          <input name="image" maxLength={500} defaultValue={event.image ?? ""} placeholder="https://res.cloudinary.com/your-cloud/image/upload/v1/events/poster.jpg" />
        </label>
        <p className="form-hint">Shown on the event card and page. Leave empty for a dot-matrix placeholder with the event name.</p>
      </fieldset>
      <fieldset>
        <legend>Visibility</legend>
        <div className="form-row">
          <label className="field">
            Registration
            <select name="registrationStatus" defaultValue={event.registrationStatus ?? "planned"}>
              <option value="planned">Opens soon</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
            </select>
          </label>
          <label className="check align-end">
            <input type="checkbox" name="published" defaultChecked={!!event.published} /> Published on the website
          </label>
          <label className="check">
            <input type="checkbox" name="featured" defaultChecked={!!event.featured} /> Feature on the home page
          </label>
        </div>
      </fieldset>
    </>
  );
}
