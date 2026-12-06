import { handle } from "@/lib/http";
import { suggestStandards } from "@/lib/standards";

export async function POST(req: Request) {
  return handle(async () => {
    const { semantics, names } = await req.json();
    return { suggestions: await suggestStandards(semantics, names ?? []) };
  });
}
