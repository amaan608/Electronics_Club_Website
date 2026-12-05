"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ProfileUser } from "@/lib/profile";
import { ProfileFields } from "./profile-fields";

type Mode = "google" | "profile" | "query";
export function MemberForm({
  mode,
  values,
  editing = false,
  next = "/account",
}: {
  mode: Mode;
  values?: ProfileUser & { name?: string | null };
  editing?: boolean;
  next?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setBusy(true);
    setMessage("");
    try {
      const path = mode === "google" ? "/api/auth/complete-profile" : mode === "profile" ? "/api/profile" : "/api/queries";
      const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || body.message || "Please try again.");
      }
      if (mode === "query") {
        form.reset();
        setMessage("Your query was sent. You can read the reply here.");
        router.refresh();
      } else window.location.assign(next);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to submit. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} aria-busy={busy} className="member-form">
      {mode === "query" ? (
        <>
          <label className="field">Subject<input name="subject" required maxLength={120} /></label>
          <label className="field">Your question<textarea name="message" rows={5} required maxLength={2000} /></label>
        </>
      ) : (
        <ProfileFields values={values} />
      )}
      {message && <p className="feedback" role="status">{message}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? "Submitting…" : mode === "query" ? "Send query" : mode === "google" ? "Create account" : editing ? "Save changes" : "Save profile"}
      </button>
    </form>
  );
}
