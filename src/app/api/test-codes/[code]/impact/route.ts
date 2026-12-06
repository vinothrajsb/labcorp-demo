import { handle } from "@/lib/http";
import { impactAnalysis } from "@/lib/workflow";

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return handle(() => impactAnalysis(code));
}
