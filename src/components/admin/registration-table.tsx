import type { registrationRows } from "@/lib/registration-export";

type Row = Awaited<ReturnType<typeof registrationRows>>[number];
// One row per team; each participant is listed with their Participant ID and contact details.
export function RegistrationTable({ rows, showEvent = true }: { rows: Row[]; showEvent?: boolean }) {
  if (!rows.length) return <p className="empty-state">No registrations match.</p>;
  return (
    <div className="table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>Team</th>
            {showEvent && <th>Event</th>}
            <th>Participants</th>
            <th>Registered</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <span className="item-title mono">{r.teamCode || "—"}</span>
                {r.teamName && <span className="item-meta">{r.teamName}</span>}
              </td>
              {showEvent && <td>{r.event}</td>}
              <td>
                <ul className="participant-list">
                  {r.participants.map((p) => (
                    <li key={p.email}>
                      <span className="item-title">
                        {p.name} <span className="mono">{p.participantId}</span>
                        {p.role === "Leader" && <span className="badge">Leader</span>}
                      </span>
                      <span className="item-meta">
                        <a href={`mailto:${p.email}`}>{p.email}</a>{p.phone && ` · ${p.phone}`}
                      </span>
                      {(p.college || p.department) && (
                        <span className="item-meta">{[p.college, p.department, p.year].filter(Boolean).join(" · ")}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </td>
              <td>
                {r.registeredAt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
              </td>
              <td><span className={r.status === "registered" ? "badge" : "badge muted"}>{r.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
