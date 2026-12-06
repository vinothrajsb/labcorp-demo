import { createNewVersion, DraftError } from "@/lib/drafts";
import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handle(async () => {
    const user = await currentUser();
    if (user.role !== "REQUESTER") throw new DraftError("Switch to the Requester role to start a new version");
    const { summary } = await req.json().catch(() => ({}));
    return { versionId: await createNewVersion(code, user, summary ?? "") };
  });
}
