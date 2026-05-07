import type {
  CandidateEvaluation,
  CandidateProfile,
  EvaluateRequest,
  FitDecision,
  FitEvaluation,
  GroupProfile,
  MeetingOutlook,
} from "./fit-match";
import { MAX_CANDIDATES } from "./fit-match";

const MAX_TEXT_LENGTH = 2_000;
export const DEFAULT_MODEL = "gpt-5.4-mini";

type ValidationResult =
  | {
      ok: true;
      data: {
        group: GroupProfile;
        candidates: CandidateProfile[];
        capacity: number;
      };
      singleCandidate: boolean;
    }
  | { ok: false; message: string };

type OpenAITextContent = {
  text?: string;
  json?: unknown;
};

type OpenAIOutputItem = {
  content?: OpenAITextContent[];
};

type OpenAIResponseBody = {
  output_text?: string;
  output?: OpenAIOutputItem[];
};

export class LlmEvaluationError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "LlmEvaluationError";
    this.status = status;
  }
}

export function getLlmStatus() {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  return {
    configured: Boolean(apiKey),
    endpoint: "responses",
    model: process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
    provider: "openai",
  };
}

const evaluationSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "decision",
    "score",
    "summary",
    "reasons",
    "concerns",
    "followUpQuestions",
  ],
  properties: {
    decision: {
      type: "string",
      enum: ["fit", "concern"],
    },
    score: {
      type: "number",
      minimum: 0,
      maximum: 100,
    },
    summary: {
      type: "string",
    },
    reasons: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: { type: "string" },
    },
    concerns: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: { type: "string" },
    },
    followUpQuestions: {
      type: "array",
      minItems: 2,
      maxItems: 4,
      items: { type: "string" },
    },
  },
};

export function validateEvaluateRequest(payload: unknown): ValidationResult {
  if (!isRecord(payload) || !isRecord(payload.group)) {
    return { ok: false, message: "요청 형식이 올바르지 않습니다." };
  }

  const group = sanitizeGroup(payload.group);
  const singleCandidate = isRecord(payload.candidate);
  const rawCandidates = Array.isArray(payload.candidates)
    ? payload.candidates
    : singleCandidate
      ? [payload.candidate]
      : [];
  const candidates = rawCandidates.filter(isRecord).map(sanitizeCandidate);
  const capacity = normalizeCapacity(payload.capacity);

  if (!group.purpose || !group.participantTraits) {
    return {
      ok: false,
      message: "모임 목적과 어울리는 참여자 성향은 반드시 입력해야 합니다.",
    };
  }

  if (candidates.length === 0) {
    return { ok: false, message: "분석할 신청자를 1명 이상 입력해야 합니다." };
  }

  if (candidates.length > MAX_CANDIDATES) {
    return { ok: false, message: "신청자는 최대 5명까지 분석할 수 있습니다." };
  }

  for (const [index, candidate] of candidates.entries()) {
    if (!candidate.name) {
      return { ok: false, message: `후보 ${index + 1}의 이름을 입력해야 합니다.` };
    }

    const answered = candidate.answers.filter(
      (item) => item.question && item.answer,
    );

    if (answered.length < 2) {
      return {
        ok: false,
        message: `후보 ${index + 1}의 답변은 최소 2개 이상 필요합니다.`,
      };
    }
  }

  return {
    ok: true,
    data: {
      group,
      candidates: candidates.map((candidate) => ({
        ...candidate,
        answers: candidate.answers.filter((item) => item.question && item.answer),
      })),
      capacity,
    },
    singleCandidate,
  };
}

export async function evaluateCandidates(request: {
  group: GroupProfile;
  candidates: CandidateProfile[];
  capacity: number;
}): Promise<CandidateEvaluation[]> {
  const evaluated = await Promise.all(
    request.candidates.map(async (candidate, index) => ({
      candidateIndex: index,
      candidateName: candidate.name,
      candidateGender: candidate.gender,
      profileSimilarity: calculateCandidateSimilarity({
        group: request.group,
        candidate,
      }),
      evaluation: await evaluateCandidate({
        group: request.group,
        candidate,
      }),
    })),
  );

  const sorted = [...evaluated].sort(
    (a, b) => b.evaluation.score - a.evaluation.score,
  );

  return sorted.map((item, index) => ({
    ...item,
    rank: index + 1,
    recommended: index < request.capacity && item.evaluation.decision === "fit",
  }));
}

export async function evaluateCandidate(
  request: EvaluateRequest,
): Promise<FitEvaluation> {
  return evaluateWithOpenAI(request);
}

async function evaluateWithOpenAI(request: EvaluateRequest): Promise<FitEvaluation> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    throw new LlmEvaluationError(
      "OpenAI API 키가 설정되어 있지 않습니다. .env.local에 OPENAI_API_KEY를 추가한 뒤 개발 서버를 재시작하세요.",
      503,
    );
  }

  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        instructions: [
          "You evaluate whether an applicant fits the meetup described in the group profile using only the meetup's stated purpose, host profile, norms, candidate profile fields, and questionnaire answers.",
          "Treat the group profile as the source of truth. Do not assume a fixed topic, venue, activity type, or host persona unless it is explicitly written there.",
          "Weight the evidence approximately as follows: questionnaire answers 40%, candidate profile fields 40%, profileSimilarity 20%.",
          "Within candidate profile fields, weigh self-introduction most heavily: self-introduction 20%, everyday values 10%, preferred activities 7%, occupation 3% of the total evaluation.",
          "Questionnaire answers should be the primary evidence because they reveal the applicant's motivation, expectations, communication style, and concrete commitment to the meetup norms.",
          "Candidate profile fields include occupation, self-introduction, everyday values, and preferred activities. Use them as context, not as status signals.",
          "Use the host profile only to evaluate whether the applicant's communication expectations fit the stated facilitation style.",
          "Use profileSimilarity as a weak auxiliary consistency signal only. It should never override concrete questionnaire evidence or explicit risk signals.",
          "Use exactly two decision stages: fit or concern. fit means the applicant appears suitable for the stated meetup. concern means the host should be cautious before accepting or should verify important mismatches.",
          "Use score only as an internal 0-100 suitability ranking signal: fit should normally be 65-100 and concern should normally be 0-64. Higher means more suitable among applicants.",
          "Do not infer or score protected traits such as age, gender, ethnicity, disability, religion, nationality, or family status. Focus on behavior, motivation, participation attitude, respect for norms, availability, communication style, and stated expectations.",
          "Choose concern when there are clear mismatches, thin or evasive answers, sales or self-promotion intent, disregard for the stated meetup format, disruptive behavior, contempt for others' preferences, no-show risk, or expectations that conflict with the group profile.",
          "When the decision is concern, concerns must be concrete, applicant-specific risk points. State what is worrying, which answer/profile field suggests it, and what the host should verify next.",
          "When the decision is fit, concerns should still name small remaining checks or uncertainties rather than generic praise.",
          "Do not mention numeric scores in Korean-facing summary, reasons, concerns, or follow-up questions. Explain the fit only as 적합 or 우려.",
          "Respond in Korean. Be fair, concrete, and explicit about uncertainty.",
        ].join("\n"),
        input: JSON.stringify({
          group: request.group,
          candidate: getEvaluationCandidate(request.candidate),
          profileSimilarity: calculateCandidateSimilarity(request),
        }),
        text: {
          format: {
            type: "json_schema",
            name: "fit_match_evaluation",
            strict: true,
            schema: evaluationSchema,
          },
        },
      }),
    });

    if (!response.ok) {
      throw new LlmEvaluationError(
        `LLM 호출에 실패했습니다. OpenAI 응답 상태: ${response.status}`,
      );
    }

    const body = (await response.json()) as OpenAIResponseBody;
    const parsed = parseEvaluationText(extractResponseText(body));

    if (!parsed) {
      throw new LlmEvaluationError("LLM 응답을 해석하지 못했습니다.");
    }

    return {
      ...normalizeEvaluation(parsed),
      source: "llm",
      model,
      evaluatedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof LlmEvaluationError) {
      throw error;
    }

    throw new LlmEvaluationError("LLM 요청 중 네트워크 오류가 발생했습니다.");
  }
}

function sanitizeGroup(raw: Record<string, unknown>): GroupProfile {
  return {
    purpose: sanitizeText(raw.purpose),
    hostProfile: sanitizeText(raw.hostProfile),
    participantTraits: sanitizeText(raw.participantTraits),
    values: sanitizeText(raw.values),
    preferredActivities: sanitizeText(raw.preferredActivities),
    nonNegotiables: sanitizeText(raw.nonNegotiables),
    avoidTraits: sanitizeText(raw.avoidTraits),
  };
}

function sanitizeCandidate(raw: Record<string, unknown>): CandidateProfile {
  const answers = Array.isArray(raw.answers) ? raw.answers : [];

  return {
    name: sanitizeText(raw.name),
    gender: sanitizeText(raw.gender),
    occupation: sanitizeText(raw.occupation),
    selfIntroduction: sanitizeText(raw.selfIntroduction),
    personalValues: sanitizeText(raw.personalValues),
    preferredActivities: sanitizeText(raw.preferredActivities),
    answers: answers
      .filter(isRecord)
      .map((item) => ({
        question: sanitizeText(item.question),
        answer: sanitizeText(item.answer),
      }))
      .filter((item) => item.question || item.answer),
  };
}

export function buildMeetingOutlook(
  group: GroupProfile,
  evaluations: CandidateEvaluation[],
): MeetingOutlook {
  const recommended = evaluations.filter((item) => item.recommended);
  const outlookBase = recommended.length > 0 ? recommended : evaluations;
  const averageSimilarity = recommended.length
    ? Math.round(
        recommended.reduce((sum, item) => sum + item.profileSimilarity, 0) /
          recommended.length,
      )
    : 0;
  const atmosphereSimilarityNote = getAtmosphereSimilarityNote({
    recommendedCount: recommended.length,
    averageSimilarity,
  });

  return {
    summary:
      recommended.length > 0
        ? "추천 후보 기준으로, 입력된 모임 목적과 운영 기준에 맞춘 분위기가 형성될 가능성이 큽니다."
        : "현재 추천 후보가 없어 모임 분위기를 안정적으로 예측하기 어렵습니다.",
    expectedAtmosphere: [
      "초반에는 호스트가 모임 목적과 진행 기준을 짧게 공유하면 참여자들이 더 편하게 합류할 가능성이 높습니다.",
      "대화와 활동은 넓은 친목보다 입력된 모임 목적, 참여자 답변, 서로의 기대치를 중심으로 흐를 가능성이 큽니다.",
      atmosphereSimilarityNote,
    ],
    genderRatio: buildGenderRatioNotes(outlookBase),
    likelyFlow: [
      "도착 또는 입장 후 간단한 인사",
      "호스트가 모임 목적과 진행 규칙 안내",
      "모임 목적에 맞는 핵심 활동 진행",
      "참여자별 경험, 생각, 기대치 공유",
      "다음 일정이나 후속 안내에 대한 짧은 합의",
    ],
    hostNotes: [
      group.hostProfile
        ? `호스트 정보: ${group.hostProfile} 이 내용을 바탕으로, 설명보다 질문 중심으로 참여자들의 기대치를 확인하는 편이 좋습니다.`
        : "호스트의 진행 방식이 비어 있으므로, 첫 안내에서 모임 목적과 참여 기준을 더 분명히 공유하는 편이 좋습니다.",
      "성비는 개별 적합도나 성격 추정이 아니라, 참여자가 편하게 말할 수 있는 운영 장치를 점검하는 참고 정보로만 사용합니다.",
      "특정 후보가 흐름을 독점하지 않도록 발언, 활동, 피드백 기회를 균등하게 배분하세요.",
    ],
  };
}

function getAtmosphereSimilarityNote({
  recommendedCount,
  averageSimilarity,
}: {
  recommendedCount: number;
  averageSimilarity: number;
}) {
  if (recommendedCount === 0) {
    return "추천 후보가 없어, 호스트가 모임 목적과 참여 기준을 다시 확인한 뒤 후보를 재검토하는 편이 좋습니다.";
  }

  if (averageSimilarity >= 30) {
    return "추천 후보들의 가치관/선호 활동이 모임 기준과 어느 정도 겹쳐 분위기 형성이 비교적 수월해 보입니다.";
  }

  return "추천 후보 사이에서도 선호 활동 차이가 있어 호스트가 활동 범위와 대화 기준을 좁혀주는 편이 좋습니다.";
}

function buildGenderRatioNotes(evaluations: CandidateEvaluation[]) {
  if (evaluations.length === 0) {
    return ["성비를 계산할 후보가 없습니다."];
  }

  const counts = new Map<string, number>();

  for (const evaluation of evaluations) {
    const label = evaluation.candidateGender || "미입력";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const total = evaluations.length;
  const breakdown = Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .map(([gender, count]) => `${gender} ${count}명 (${Math.round((count / total) * 100)}%)`);
  const largestShare = Math.max(...counts.values()) / total;
  const basis =
    evaluations.some((item) => item.recommended) ? "추천 후보" : "분석 후보";

  return [
    `${basis} 기준 성비: ${breakdown.join(" · ")}`,
    largestShare >= 0.8
      ? "성비가 한쪽으로 기울어져 있어, 첫 모임에서는 소개 순서와 발언 시간을 명확히 나누는 편이 좋습니다."
      : "성비가 크게 한쪽으로 몰리지는 않아도, 초반 진행 규칙을 분명히 두면 참여자가 더 편하게 합류할 수 있습니다.",
    "성비만으로 성격, 대화량, 취향을 추정하지 않고 실제 답변과 모임 규칙 준수 의사를 우선합니다.",
  ];
}

function getEvaluationCandidate(candidate: CandidateProfile) {
  return {
    name: candidate.name,
    occupation: candidate.occupation,
    selfIntroduction: candidate.selfIntroduction,
    personalValues: candidate.personalValues,
    preferredActivities: candidate.preferredActivities,
    answers: candidate.answers,
  };
}

export function calculateCandidateSimilarity(request: EvaluateRequest) {
  const groupText = [
    request.group.purpose,
    request.group.participantTraits,
    request.group.values,
    request.group.preferredActivities,
  ].join(" ");
  const candidateText = [
    request.candidate.occupation,
    request.candidate.selfIntroduction,
    request.candidate.personalValues,
    request.candidate.preferredActivities,
  ].join(" ");

  return Math.round(cosineSimilarity(groupText, candidateText) * 100);
}

function cosineSimilarity(left: string, right: string) {
  const leftVector = getTermVector(left);
  const rightVector = getTermVector(right);
  const terms = new Set([...leftVector.keys(), ...rightVector.keys()]);
  let dot = 0;
  let leftMagnitude = 0;
  let rightMagnitude = 0;

  for (const term of terms) {
    const leftValue = leftVector.get(term) ?? 0;
    const rightValue = rightVector.get(term) ?? 0;
    dot += leftValue * rightValue;
    leftMagnitude += leftValue * leftValue;
    rightMagnitude += rightValue * rightValue;
  }

  if (leftMagnitude === 0 || rightMagnitude === 0) {
    return 0;
  }

  return dot / (Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude));
}

function getTermVector(text: string) {
  const vector = new Map<string, number>();

  for (const keyword of getKeywords(text)) {
    vector.set(keyword, (vector.get(keyword) ?? 0) + 1);
  }

  return vector;
}

function normalizeCapacity(value: unknown) {
  const capacity = typeof value === "number" ? value : MAX_CANDIDATES;

  if (!Number.isFinite(capacity)) {
    return MAX_CANDIDATES;
  }

  return Math.max(1, Math.min(MAX_CANDIDATES, Math.round(capacity)));
}

function sanitizeText(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim().slice(0, MAX_TEXT_LENGTH);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractResponseText(body: OpenAIResponseBody) {
  if (typeof body.output_text === "string") {
    return body.output_text;
  }

  for (const item of body.output ?? []) {
    for (const content of item.content ?? []) {
      if (typeof content.text === "string") {
        return content.text;
      }

      if (content.json) {
        return JSON.stringify(content.json);
      }
    }
  }

  return "";
}

function parseEvaluationText(text: string) {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as Partial<FitEvaluation>;
  } catch {
    return null;
  }
}

function normalizeEvaluation(evaluation: Partial<FitEvaluation>): FitEvaluation {
  const rawScore = Math.max(
    0,
    Math.min(100, Math.round(Number(evaluation.score) || 0)),
  );
  const decision = isFitDecision(evaluation.decision)
    ? evaluation.decision
    : getDecision(rawScore);
  const score = alignScoreWithDecision(rawScore, decision);

  return {
    decision,
    score,
    summary: stringOrFallback(evaluation.summary, "모임 적합도 판정을 완료했습니다."),
    reasons: normalizeList(evaluation.reasons, [
      "모임 목적과 신청자 답변을 함께 검토했습니다.",
    ]),
    concerns: normalizeList(evaluation.concerns, [
      "운영자가 직접 확인해야 할 맥락이 남아 있습니다.",
    ]),
    followUpQuestions: normalizeList(evaluation.followUpQuestions, [
      "정기 참석 가능성은 어느 정도인가요?",
      "모임에서 기대하는 피드백 방식은 무엇인가요?",
    ]),
    source: "llm",
    evaluatedAt: new Date().toISOString(),
  };
}

function normalizeList(value: unknown, fallback: string[]) {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const items = value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);

  return items.length > 0 ? items : fallback;
}

function stringOrFallback(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function isFitDecision(value: unknown): value is FitDecision {
  return value === "fit" || value === "concern";
}

function getDecision(score: number): FitDecision {
  if (score >= 65) {
    return "fit";
  }

  return "concern";
}

function alignScoreWithDecision(score: number, decision: FitDecision) {
  if (decision === "fit") {
    return Math.max(score, 65);
  }

  return Math.min(score, 64);
}

function getKeywords(text: string) {
  const stopwords = new Set([
    "그리고",
    "하지만",
    "있는",
    "없는",
    "합니다",
    "해요",
    "대한",
    "위해",
    "모임",
    "참여",
    "사람",
  ]);

  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .map((word) => word.trim())
        .filter((word) => word.length >= 2 && !stopwords.has(word)),
    ),
  ).slice(0, 40);
}
