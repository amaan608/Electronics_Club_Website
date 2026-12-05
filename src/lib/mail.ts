import "server-only";
import nodemailer from "nodemailer";
import { origin, setting } from "./config";
import type { Team } from "./events";

export type Purpose = "register" | "recover";
type Message = { subject: string; text: string; html: string };
type EventInfo = { name: string; slug: string; startsAt?: Date | null; venue?: string | null; whatsappLink?: string | null };

function transport() {
  const port = Number(setting("SMTP_PORT"));
  return nodemailer.createTransport({
    host: setting("SMTP_HOST"),
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: setting("SMTP_USER"), pass: setting("SMTP_PASSWORD") },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

// The one-time code email, used for email sign-up and for password recovery.
export function codeMessage(purpose: Purpose, code: string): Message {
  const action = purpose === "register" ? "verify your email" : "reset your password";
  const instructions =
    "This code expires in five minutes. Keep it private. If you did not request it, you can ignore this email.";
  return {
    subject: `Electronics Club · Code to ${action}`,
    text: `Electronics Club · IIT Guwahati\n\nUse this code to ${action}: ${code}\n\n${instructions}`,
    html: `<div style="background:#111;color:#eee;padding:30px;font:16px/1.6 monospace;max-width:520px"><strong>ELECTRONICS CLUB · IIT GUWAHATI</strong><hr><p>Use this code to ${action}.</p><p style="font-size:36px;letter-spacing:7px">${code}</p><p>${instructions}</p></div>`,
  };
}
export async function deliverCode(email: string, purpose: Purpose, code: string) {
  await transport().sendMail({ from: setting("SMTP_FROM"), to: { name: "", address: email }, ...codeMessage(purpose, code) });
}

// Everything members typed is escaped before it goes into the HTML email.
const escape = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendRegistrationEmail(to: string, event: EventInfo, team: Team) {
  await transport().sendMail({
    from: setting("SMTP_FROM"),
    to: { name: team.participants[0].name, address: to },
    ...registrationMessage(event, team, origin()),
  });
}

// The confirmation sent once to the team leader after a successful registration.
export function registrationMessage(event: EventInfo, team: Team, site: string): Message {
  const when = event.startsAt
    ? event.startsAt.toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) + " IST"
    : "Date to be announced";
  const page = `${site}/events/${event.slug}/register`;
  const leader = team.participants[0];
  const lines = team.participants.map((p) => `${p.role}: ${p.name} (${p.participantId}) · ${p.email} · ${p.phone}`);
  const text = [
    `Hi ${leader.name},`,
    "",
    `You're registered for ${event.name}.`,
    "",
    `Team ID: ${team.teamCode}`,
    ...(team.teamName ? [`Team name: ${team.teamName}`] : []),
    `When: ${when}`,
    ...(event.venue ? [`Where: ${event.venue}`] : []),
    "",
    "Team:",
    ...lines,
    "",
    ...(event.whatsappLink ? [`Join the WhatsApp group: ${event.whatsappLink}`, ""] : []),
    `View or change your registration: ${page}`,
    "",
    "Electronics Club · IIT Guwahati",
  ].join("\n");
  const cell = "padding:8px 10px;border-bottom:1px solid #333;text-align:left;vertical-align:top";
  const rows = team.participants
    .map((p) => `<tr><td style="${cell}">${p.role}</td><td style="${cell}"><strong>${escape(p.name)}</strong><br><span style="color:#aaa">${escape(p.email)} · ${escape(p.phone)}</span></td><td style="${cell};font-family:monospace;white-space:nowrap">${escape(p.participantId)}</td></tr>`)
    .join("");
  const button = (href: string, label: string, primary: boolean) =>
    `<a href="${escape(href)}" style="display:inline-block;margin:6px 8px 6px 0;padding:12px 18px;text-decoration:none;font-weight:bold;${primary ? "background:#25d366;color:#08130c" : "border:1px solid #666;color:#eee"}">${label}</a>`;
  const html = `<div style="background:#111;color:#eee;padding:28px;font:15px/1.6 Arial,sans-serif;max-width:600px">
<p style="font:bold 13px monospace;letter-spacing:2px;color:#ff874c;margin:0">ELECTRONICS CLUB · IIT GUWAHATI</p>
<h1 style="font-size:22px;margin:14px 0 6px">You're registered for ${escape(event.name)}</h1>
<p style="margin:0 0 16px;color:#bbb">Hi ${escape(leader.name)}, your registration is complete. Keep this email for your team's IDs.</p>
<table style="border-collapse:collapse;margin:0 0 14px;color:#eee">
<tr><td style="padding:3px 16px 3px 0;color:#999">Team ID</td><td style="font:bold 16px monospace">${escape(team.teamCode)}</td></tr>
${team.teamName ? `<tr><td style="padding:3px 16px 3px 0;color:#999">Team name</td><td>${escape(team.teamName)}</td></tr>` : ""}
<tr><td style="padding:3px 16px 3px 0;color:#999">When</td><td>${escape(when)}</td></tr>
${event.venue ? `<tr><td style="padding:3px 16px 3px 0;color:#999">Where</td><td>${escape(event.venue)}</td></tr>` : ""}
</table>
<table style="border-collapse:collapse;width:100%;margin:0 0 18px;color:#eee"><tr><th style="${cell};color:#999">Role</th><th style="${cell};color:#999">Member</th><th style="${cell};color:#999">Participant ID</th></tr>${rows}</table>
${event.whatsappLink ? button(event.whatsappLink, "Join the WhatsApp group", true) : ""}${button(page, "View registration", false)}
${event.whatsappLink ? `<p style="color:#999;font-size:13px">WhatsApp link: ${escape(event.whatsappLink)}</p>` : ""}
</div>`;
  return {
    subject: `Registered: ${event.name}${team.teamName ? ` · ${team.teamName}` : ""} (${team.teamCode})`,
    text,
    html,
  };
}
