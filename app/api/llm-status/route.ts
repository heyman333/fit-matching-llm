import { getLlmStatus } from "@/lib/fit-match-evaluator";

export async function GET() {
  return Response.json(getLlmStatus());
}
