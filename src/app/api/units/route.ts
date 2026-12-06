import { handle } from "@/lib/http";
import { ucumUnits } from "@/lib/standards";

export async function GET() {
  return handle(async () => ({ units: await ucumUnits() }));
}
