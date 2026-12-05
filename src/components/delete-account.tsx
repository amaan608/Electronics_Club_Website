"use client";
import { useState, type FormEvent } from "react";

export function DeleteAccount({ email, teams }: { email: string; teams: number }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirm = String(new FormData(event.currentTarget).get("confirm") ?? "");
    if (!window.confirm("Delete your account permanently? This can’t be undone.")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Please try again.");
      }
      window.location.assign("/login?deleted=1");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
      setBusy(false);
    }
  }
  return (
    <details className="danger-zone">
      <summary>Delete my account</summary>
      <p>This permanently deletes:</p>
      <ul>
        <li>your profile, User ID and sign-in (email and password or Google);</li>
        <li>
          {teams
            ? `${teams === 1 ? "the team" : `all ${teams} teams`} you registered as leader, including every teammate, and their event spots;`
            : "any team you register as leader, including its teammates;"}
        </li>
        <li>your queries and the club’s replies.</li>
      </ul>
      <p className="form-hint">
        If another leader added you as a teammate, you stay on their team; ask them to remove you. This can’t be undone.
      </p>
      <form className="member-form" onSubmit={submit} aria-busy={busy}>
        <label className="field">
          Type your email to confirm
          <input name="confirm" type="email" required autoComplete="off" placeholder={email} />
        </label>
        {message && <p className="feedback" role="alert">{message}</p>}
        <button className="button danger" disabled={busy}>{busy ? "Deleting…" : "Delete my account permanently"}</button>
      </form>
    </details>
  );
}
