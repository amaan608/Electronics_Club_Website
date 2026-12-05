"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Mate = { name?: string; email?: string; phone?: string; college?: string; department?: string; year?: string };
type Row = { key: number; values: Mate };

export function RegistrationForm({
  slug,
  min,
  max,
  years,
  initial,
  registered,
}: {
  slug: string;
  min: number;
  max: number;
  years: readonly string[];
  initial?: { teamName?: string; members?: Mate[] } | null;
  registered: boolean;
}) {
  const router = useRouter();
  const fewest = Math.max(0, min - 1), most = Math.max(0, max - 1);
  const nextKey = useRef(0);
  // New teammate rows start empty, so every teammate's college is typed in.
  const row = (values: Mate = {}): Row => ({ key: nextKey.current++, values });
  const [rows, setRows] = useState<Row[]>(() => {
    const start = (initial?.members ?? []).slice(0, most).map((m) => row(m));
    while (start.length < fewest) start.push(row());
    return start;
  });
  const [busy, setBusy] = useState<"" | "save" | "cancel">("");
  const [message, setMessage] = useState("");

  async function send(body: Record<string, unknown>) {
    const response = await fetch(`/api/events/${slug}/registration`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof result.error === "string" ? result.error : "Please try again.");
    return result;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    setBusy("save");
    setMessage("");
    try {
      await send({
        intent: "register",
        teamName: value("teamName"),
        members: rows.map((r) => ({
          name: value(`m${r.key}-name`), email: value(`m${r.key}-email`), phone: value(`m${r.key}-phone`),
          college: value(`m${r.key}-college`), department: value(`m${r.key}-department`), year: value(`m${r.key}-year`),
        })),
      });
      router.refresh();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }
  async function cancel() {
    if (!window.confirm("Cancel your team’s registration? Your team’s spot will be released.")) return;
    setBusy("cancel");
    setMessage("");
    try {
      await send({ intent: "cancel" });
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally {
      setBusy("");
    }
  }

  const sizeText = min === max ? `exactly ${min}` : `${min} to ${max}`;
  return (
    <form className="member-form registration-form" onSubmit={submit} aria-busy={!!busy}>
      {max > 1 && (
        <fieldset>
          <legend>Team</legend>
          <p className="form-hint">Teams have {sizeText} members, including you as the leader. Each person needs a different email address.</p>
          <label className="field">
            Team name
            <input name="teamName" required maxLength={80} defaultValue={initial?.teamName ?? ""} />
          </label>
        </fieldset>
      )}
      {rows.map((r, i) => (
        <fieldset key={r.key} className="teammate">
          <legend>{`Teammate ${i + 1}`}</legend>
          {rows.length > fewest && (
            <button type="button" className="link-button remove-mate" onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
              Remove
            </button>
          )}
          <div className="form-row">
            <label className="field">Full name<input name={`m${r.key}-name`} required maxLength={120} defaultValue={r.values.name ?? ""} /></label>
            <label className="field">Email<input name={`m${r.key}-email`} type="email" required maxLength={254} defaultValue={r.values.email ?? ""} /></label>
            <label className="field">Mobile number<input name={`m${r.key}-phone`} type="tel" required maxLength={24} placeholder="+91 98765 43210" defaultValue={r.values.phone ?? ""} /></label>
            <label className="field">College<input name={`m${r.key}-college`} required maxLength={160} defaultValue={r.values.college ?? ""} /></label>
            <label className="field">Department<input name={`m${r.key}-department`} required maxLength={120} defaultValue={r.values.department ?? ""} /></label>
            <label className="field">
              Current year
              <select name={`m${r.key}-year`} required defaultValue={r.values.year ?? ""}>
                <option value="" disabled>Choose…</option>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
          </div>
        </fieldset>
      ))}
      {rows.length < most && (
        <button type="button" className="button add-mate" onClick={() => setRows([...rows, row()])}>
          + Add teammate ({rows.length + 1} of {most})
        </button>
      )}
      {message && <p className="feedback" role="alert">{message}</p>}
      <div className="actions">
        <button className="button primary" disabled={!!busy}>
          {busy === "save" ? "Saving…" : registered ? "Save changes" : "Submit registration"}
        </button>
        {registered && (
          <button type="button" className="button" disabled={!!busy} onClick={cancel}>
            {busy === "cancel" ? "Cancelling…" : "Cancel registration"}
          </button>
        )}
      </div>
    </form>
  );
}
