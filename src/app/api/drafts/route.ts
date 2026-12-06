import { createDraft, DraftError, DraftInput, draftInputFromRequest } from "@/lib/drafts";
import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";

// Create a draft: from an agent request (pre-filled), or from a full input.
export async function POST(req: Request) {
  return handle(async () => {
    const body = await req.json().catch(() => ({}));
    const user = await currentUser();
    if (user.role !== "REQUESTER") throw new DraftError("Switch to the Requester role to create drafts");
    const input = body.input ? DraftInput.parse(body.input) : body.fromRequestId ? await draftInputFromRequest(body.fromRequestId) : null;
    if (!input) throw new DraftError("Send fromRequestId or input");
    if (body.duplicateOverride && !String(body.justification ?? "").trim()) throw new DraftError("Explain why a new code is needed when a matching code exists (A-22)");
    const versionId = await createDraft(input, user, { sourceRequestId: body.fromRequestId, justification: body.justification ?? null });
    return { versionId };
  });
}
