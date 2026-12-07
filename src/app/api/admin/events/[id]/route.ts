import { ClubEvent, EventRegistration } from "@/lib/community-models";
import { eventInput } from "@/lib/admin";
import { adminWrite, found, recordId } from "@/lib/admin-route";

export const runtime = "nodejs";
// The seat counter is never written here; registrations maintain it.
export async function POST(req: Request, ctx: RouteContext<"/api/admin/events/[id]">) {
  return adminWrite(req, async (data) => {
    const id = recordId((await ctx.params).id);
    const input = eventInput(data);
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(input)) {
      if (value === undefined || value === "") unset[key] = 1;
      else set[key] = value;
    }
    // Returns the event as it was before this update.
    const before = found(await ClubEvent.findByIdAndUpdate(id, { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) }, { runValidators: true }).lean());
    const previousLink = before?.whatsappLink;
    // Switching to a new WhatsApp group: teams already registered stay in the group they were given.
    // Only registrations without a saved group need it written down; new teams get the new link.
    if (previousLink && previousLink !== (input.whatsappLink || undefined))
      await EventRegistration.updateMany(
        { event: id, status: "registered", whatsappLink: { $exists: false } },
        { $set: { whatsappLink: previousLink } },
      );
    // Only one event holds the home page's featured slot.
    if (input.featured) await ClubEvent.updateMany({ _id: { $ne: id }, featured: true }, { $set: { featured: false } });
    return {};
  });
}
