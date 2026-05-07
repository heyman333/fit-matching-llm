export type GroupProfile = {
  purpose: string;
  hostProfile: string;
  participantTraits: string;
  values: string;
  preferredActivities: string;
  nonNegotiables: string;
  avoidTraits: string;
};

export type ApplicantAnswer = {
  question: string;
  answer: string;
};

export type CandidateProfile = {
  name: string;
  gender: string;
  occupation: string;
  selfIntroduction: string;
  personalValues: string;
  preferredActivities: string;
  answers: ApplicantAnswer[];
};

export type FitDecision = "fit" | "concern";

export type FitEvaluation = {
  decision: FitDecision;
  score: number;
  summary: string;
  reasons: string[];
  concerns: string[];
  followUpQuestions: string[];
  source: "llm";
  model?: string;
  evaluatedAt: string;
};

export type CandidateEvaluation = {
  candidateIndex: number;
  candidateName: string;
  candidateGender: string;
  evaluation: FitEvaluation;
  profileSimilarity: number;
  rank: number;
  recommended: boolean;
};

export type MeetingOutlook = {
  summary: string;
  expectedAtmosphere: string[];
  genderRatio: string[];
  likelyFlow: string[];
  hostNotes: string[];
};

export type EvaluateRequest = {
  group: GroupProfile;
  candidate: CandidateProfile;
};

export type EvaluateBatchRequest = {
  group: GroupProfile;
  candidates: CandidateProfile[];
  capacity?: number;
};

export type EvaluateResponse = {
  evaluation?: FitEvaluation;
  evaluations: CandidateEvaluation[];
  meetingOutlook: MeetingOutlook;
  capacity: number;
  recommendedCount: number;
};

export const MAX_CANDIDATES = 5;

export const DEFAULT_GROUP_PROFILE: GroupProfile = {
  purpose:
    "정해진 주제나 활동을 함께 경험하고, 각자의 생각과 취향을 부담 없이 나누는 소규모 모임",
  hostProfile:
    "호스트는 모임 목적과 진행 방식을 분명히 안내하고, 참여자들이 편하게 합류할 수 있도록 분위기를 조율합니다.",
  participantTraits:
    "모임 목적을 이해하고, 서로의 취향과 속도를 존중하며, 약속과 기본 매너를 지키는 사람",
  values:
    "상호 존중, 약속 준수, 부담 없는 대화, 새로운 관점에 대한 호기심",
  preferredActivities:
    "대화, 전시, 산책, 커피, 취향 공유, 가벼운 경험 활동",
  nonNegotiables:
    "늦거나 불참하면 미리 알리기, 타인의 취향을 평가하지 않기, 진행 흐름을 과하게 방해하지 않기, 영업이나 홍보 목적으로 참여하지 않기",
  avoidTraits:
    "과한 논쟁, 일방적인 자기 홍보, 타인의 취향 평가, 잦은 잠수, 모임 목적과 다른 네트워킹 목적",
};

export const DEFAULT_QUESTIONNAIRE = [
  "이 모임에 참여하려는 가장 큰 이유는 무엇인가요?",
  "이 모임에서 기대하는 분위기나 진행 방식은 무엇인가요?",
  "본인의 가치관이나 선호 활동이 이 모임과 맞는 지점은 무엇인가요?",
  "모임에서 본인이 지킬 수 있는 기준이나 매너는 무엇인가요?",
  "호스트나 다른 참여자와 어떤 방식으로 소통하는 것이 편한가요?",
];

export function createDefaultAnswers(): ApplicantAnswer[] {
  return DEFAULT_QUESTIONNAIRE.map((question) => ({
    question,
    answer: "",
  }));
}

export function getDecisionLabel(decision: FitDecision) {
  if (decision === "fit") {
    return "적합";
  }

  return "우려";
}

export function getDecisionTone(decision: FitDecision) {
  if (decision === "fit") {
    return "border-[#c7f0da] bg-[#f6f6f3] text-[#103c25]";
  }

  return "border-[#cc001f] bg-[#fbfbf9] text-[#9e0a0a]";
}
