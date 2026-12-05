"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeleteQuery({ id, subject }: { id: string; subject: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    if (!window.confirm(`Delete “${subject}”? The question and any reply are removed permanently.`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/queries/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intent: "delete" }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error || "Please try again.");
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" className="link-button delete-query" onClick={remove} disabled={busy}>
        {busy ? "Deleting…" : "Delete"}
      </button>
      {error && <span className="form-status error" role="alert">{error}</span>}
    </>
  );
}
