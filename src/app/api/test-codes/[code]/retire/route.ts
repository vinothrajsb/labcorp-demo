import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";
import { retire } from "@/lib/workflow";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handle(async () => {
    const b = await req.json();
    await retire(code, await currentUser(), b.reason ?? "", b.replacementCode || null, b.signatureMeaning ?? "");
    return { ok: true };
  });
}
