import { ClubEvent } from "@/lib/community-models";
import { eventInput } from "@/lib/admin";
import { adminWrite } from "@/lib/admin-route";

export const runtime = "nodejs";
export async function POST(req: Request) {
  return adminWrite(req, async (data) => {
    const input = eventInput(data);
    const fields = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined && v !== ""));
    const created = await ClubEvent.create({ ...fields, registeredCount: 0 });
    // Only one event holds the home page's featured slot.
    if (input.featured) await ClubEvent.updateMany({ _id: { $ne: created._id }, featured: true }, { $set: { featured: false } });
    return { id: String(created._id) };
  }, 201);
}
