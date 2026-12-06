import type { Team } from "@/lib/events";

// Confirmation shown after registering: Team ID, everyone's Participant ID and the WhatsApp group.
export function TeamSummary({ eventName, team, whatsappLink }: { eventName: string; team: Team; whatsappLink?: string | null }) {
  return (
    <section className="surface team-summary" aria-labelledby="summary-title">
      <p className="sup"><span className="square" />REGISTERED</p>
      <h2 id="summary-title">You’re registered for {eventName}</h2>
      {/* Confirmation emails are paused; restore this line together with the email in the registration route.
      <p className="register-note">
        A confirmation with these details was sent to your email. If it isn’t in your inbox, check your spam or junk folder.
        Everything is also saved here and under My account.
      </p> */}
      <p className="register-note">Your team details are saved here and under My account.</p>
      <dl className="summary-ids">
        {team.teamCode && <div><dt>Team ID</dt><dd>{team.teamCode}</dd></div>}
        {team.teamName && <div><dt>Team name</dt><dd>{team.teamName}</dd></div>}
      </dl>
      <div className="table-wrap">
        <table className="admin-table">
          <thead><tr><th>Role</th><th>Member</th><th>Participant ID</th></tr></thead>
          <tbody>
            {team.participants.map((p) => (
              <tr key={p.email}>
                <td>{p.role}</td>
                <td><span className="item-title">{p.name}</span><span className="item-meta">{p.email}</span></td>
                <td className="mono">{p.participantId || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {whatsappLink && (
        <a className="button whatsapp" href={whatsappLink} target="_blank" rel="noopener noreferrer">
          Join the WhatsApp group
        </a>
      )}
    </section>
  );
}
