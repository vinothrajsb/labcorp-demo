import { discardDraft } from "@/lib/drafts";
import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(async () => {
    const { reason } = await req.json().catch(() => ({}));
    await discardDraft(id, await currentUser(), reason ?? "");
    return { ok: true };
  });
}
