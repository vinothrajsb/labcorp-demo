import { readDraftInput, updateDraft } from "@/lib/drafts";
import { q } from "@/lib/db";
import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";
import { validateVersion } from "@/lib/validation";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(async () => ({
    draft: await readDraftInput(id),
    validation: await validateVersion(id, "publish"),
    history: await q(`SELECT 'approval' kind, approval_role role, user_name who, action, comments detail, signature_meaning meaning, signed_at at FROM approval WHERE test_code_version_id=$1
      UNION ALL SELECT 'audit', NULL, user_id, action, coalesce(reason_code, new_value), NULL, timestamp_utc FROM audit_event WHERE test_code_version_id=$1 ORDER BY at DESC`, [id]),
  }));
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(async () => {
    const { input } = await req.json();
    await updateDraft(id, input, await currentUser());
    return { draft: await readDraftInput(id), validation: await validateVersion(id, "publish") };
  });
}
