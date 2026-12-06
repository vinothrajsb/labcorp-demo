import { z } from "zod";
import { handle } from "@/lib/http";
import { currentUser } from "@/lib/users";
import { review } from "@/lib/workflow";

const Body = z.object({ decision: z.enum(["APPROVE", "REQUEST_CHANGES"]), comment: z.string().max(2000).optional(), effectiveFrom: z.string().optional(), signatureMeaning: z.string().optional() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return handle(async () => review(id, await currentUser(), Body.parse(await req.json())));
}
