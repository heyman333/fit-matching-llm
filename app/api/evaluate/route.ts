import {
  buildMeetingOutlook,
  evaluateCandidates,
  LlmEvaluationError,
  validateEvaluateRequest,
} from "@/lib/fit-match-evaluator";

export async function POST(request: Request) {
  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { message: "JSON 요청 본문을 읽을 수 없습니다." },
      { status: 400 },
    );
  }

  const validation = validateEvaluateRequest(payload);

  if (!validation.ok) {
    return Response.json({ message: validation.message }, { status: 400 });
  }

  try {
    const evaluations = await evaluateCandidates(validation.data);
    const recommendedCount = evaluations.filter((item) => item.recommended).length;
    const meetingOutlook = buildMeetingOutlook(validation.data.group, evaluations);

    return Response.json({
      evaluation: validation.singleCandidate ? evaluations[0]?.evaluation : undefined,
      evaluations,
      meetingOutlook,
      capacity: validation.data.capacity,
      recommendedCount,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "LLM 평가 중 알 수 없는 오류가 발생했습니다.";
    const status = error instanceof LlmEvaluationError ? error.status : 500;

    return Response.json({ message }, { status });
  }
}
