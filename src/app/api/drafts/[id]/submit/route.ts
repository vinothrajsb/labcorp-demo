import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";
import { submitForReview } from "@/lib/workflow";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(async () => submitForReview(id, await currentUser()));
}
