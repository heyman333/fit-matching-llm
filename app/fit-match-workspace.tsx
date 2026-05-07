"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  createDefaultAnswers,
  DEFAULT_GROUP_PROFILE,
  type CandidateEvaluation,
  type CandidateProfile,
  type EvaluateResponse,
  type GroupProfile,
  type MeetingOutlook,
  MAX_CANDIDATES,
  getDecisionLabel,
  getDecisionTone,
} from "@/lib/fit-match";

const STORAGE_KEY = "fit-match.group-profile.v2";

type LlmStatus = {
  configured: boolean;
  endpoint: string;
  model: string;
  provider: string;
};

const sampleCandidates = [
  {
    name: "김하린",
    gender: "여성",
    occupation: "콘텐츠 마케터",
    selfIntroduction:
      "정해진 흐름이 있는 모임에서 편하게 참여하는 편이고, 새로운 취향을 발견하는 시간을 좋아합니다.",
    personalValues: "꾸준한 기록, 취향 존중, 부담 없는 대화를 중요하게 생각합니다.",
    preferredActivities: "전시, 대화, 산책, 커피",
    answers: [
      "새로운 취향을 발견하되 너무 과하게 친해져야 하는 분위기는 아니었으면 해서 신청합니다.",
      "가볍게 인사하고 정해진 활동을 함께 한 뒤, 각자 느낀 점을 짧게 나누는 흐름이 편합니다.",
      "기록하는 습관이 있고 다른 사람의 관점을 듣는 걸 좋아해서 모임 목적과 잘 맞을 것 같습니다.",
      "늦거나 못 가게 되면 미리 알리고, 진행 중에는 다른 사람의 이야기를 끊지 않겠습니다.",
      "호스트가 질문을 던져주면 답하기 편하고, 서로의 답을 평가하지 않는 대화가 좋습니다.",
    ],
  },
  {
    name: "박민재",
    gender: "남성",
    occupation: "프리랜서 디자이너",
    selfIntroduction:
      "처음에는 조용히 관찰하는 편이지만, 질문이나 순서가 있으면 편하게 이야기합니다.",
    personalValues: "천천히 관찰하고, 서로의 속도를 맞추는 관계를 선호합니다.",
    preferredActivities: "전시, 산책, 대화, 커피",
    answers: [
      "혼자 하던 활동을 느슨한 모임 안에서 해보고 싶어 신청합니다.",
      "처음부터 깊은 이야기를 많이 하기보다, 활동 후 짧게 소감을 나누는 방식이 좋습니다.",
      "서로 속도를 맞추고 조급하게 친해지지 않아도 되는 관계를 선호합니다.",
      "준비물과 시간을 잘 지키고, 일정 변경이 생기면 바로 공유하겠습니다.",
      "공개적인 평가보다 선택지를 주거나 이유를 묻는 질문이 편합니다.",
    ],
  },
  {
    name: "이서윤",
    gender: "여성",
    occupation: "브랜드 마케터",
    selfIntroduction:
      "새로운 사람들과 관점을 나누는 것을 좋아하고, 모임의 진행 규칙이 있다면 그 흐름을 잘 지키는 편입니다.",
    personalValues: "좋은 표현과 명확한 커뮤니케이션, 새로운 관점을 중요하게 봅니다.",
    preferredActivities: "전시, 와인, 대화, 맛집탐방",
    answers: [
      "비슷한 관심사를 가진 사람들과 관점을 나누고 싶어서 신청합니다.",
      "활동과 대화 시간이 반반이어도 좋습니다. 다만 정해진 순서가 있으면 더 편합니다.",
      "좋은 표현, 명확한 소통, 새로운 관점을 중요하게 여기는 편이라 모임에서 이야기 나누는 시간이 기대됩니다.",
      "일정 변경은 빠르게 공유하고, 분위기가 과열되지 않게 신경 쓰겠습니다.",
      "의도나 선택 이유를 묻는 대화가 좋습니다. 가벼운 피드백도 환영합니다.",
    ],
  },
  {
    name: "최준호",
    gender: "남성",
    occupation: "세일즈 매니저",
    selfIntroduction:
      "사람을 많이 만나고 관계를 넓히는 자리를 선호하며, 모임에서도 네트워킹을 기대합니다.",
    personalValues: "새로운 사람을 많이 만나고 관계를 넓히는 것을 중요하게 생각합니다.",
    preferredActivities: "러닝, 와인, 맛집탐방, 네트워킹, 사진",
    answers: [
      "새로운 사람들을 많이 알고 싶어서 신청합니다. 활동은 현장에서 분위기를 보고 맞추려고 합니다.",
      "자유롭게 말하고 친해지는 분위기를 기대합니다.",
      "정해진 활동 시간이 길면 조금 지루할 것 같고, 대화를 많이 하는 쪽이 좋습니다.",
      "가능하면 참석하겠지만 일정이 자주 바뀌는 편입니다. 늦을 수도 있습니다.",
      "호스트나 참여자들과 일 관련 정보도 많이 나누고 싶습니다.",
    ],
  },
  {
    name: "정다은",
    gender: "여성",
    occupation: "서비스 기획자",
    selfIntroduction:
      "처음 가는 모임은 조금 긴장하지만, 규칙이 분명하고 부담 없는 분위기라면 차분히 참여합니다.",
    personalValues: "약속을 지키고, 부담 없는 대화 안에서 서로를 이해하는 것을 좋아합니다.",
    preferredActivities: "러닝, 산책, 전시, 대화",
    answers: [
      "혼자 하던 관심사를 느슨한 약속 안에서 이어가고 싶어서 신청했습니다.",
      "처음에는 가볍게 참여하고, 이후에 편해지면 조금 더 이야기하는 흐름이 좋습니다.",
      "약속을 지키고 부담 없는 대화 안에서 서로를 이해하는 방식을 좋아합니다.",
      "준비물을 챙기고 필요한 정리를 돕겠습니다. 못 가면 미리 말하겠습니다.",
      "호스트가 질문을 던져주면 오히려 말문을 여는 데 도움이 될 것 같습니다.",
    ],
  },
];

function createCandidate(profile: (typeof sampleCandidates)[number]): CandidateProfile {
  return {
    name: profile.name,
    gender: profile.gender,
    occupation: profile.occupation,
    selfIntroduction: profile.selfIntroduction,
    personalValues: profile.personalValues,
    preferredActivities: profile.preferredActivities,
    answers: createDefaultAnswers().map((item, index) => ({
      ...item,
      answer: profile.answers[index] ?? "",
    })),
  };
}

export default function FitMatchWorkspace() {
  const [group, setGroup] = useState<GroupProfile>(() => {
    if (typeof window === "undefined") {
      return DEFAULT_GROUP_PROFILE;
    }

    const saved = window.localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      return DEFAULT_GROUP_PROFILE;
    }

    try {
      return { ...DEFAULT_GROUP_PROFILE, ...JSON.parse(saved) };
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
      return DEFAULT_GROUP_PROFILE;
    }
  });
  const [candidates, setCandidates] = useState<CandidateProfile[]>(() =>
    sampleCandidates.map(createCandidate),
  );
  const [activeCandidateIndex, setActiveCandidateIndex] = useState(0);
  const [evaluations, setEvaluations] = useState<CandidateEvaluation[]>([]);
  const [meetingOutlook, setMeetingOutlook] = useState<MeetingOutlook | null>(null);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState("");
  const [llmStatus, setLlmStatus] = useState<LlmStatus | null>(null);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(group));
  }, [group]);

  useEffect(() => {
    let ignore = false;

    async function loadLlmStatus() {
      try {
        const response = await fetch("/api/llm-status");
        const status = (await response.json()) as LlmStatus;

        if (!ignore) {
          setLlmStatus(status);
        }
      } catch {
        if (!ignore) {
          setLlmStatus(null);
        }
      }
    }

    void loadLlmStatus();

    return () => {
      ignore = true;
    };
  }, []);

  const profileStatus =
    group.purpose.trim() && group.hostProfile.trim() && group.participantTraits.trim()
      ? "저장됨"
      : "필요";

  const answerProgress = useMemo(() => {
    const allAnswers = candidates.flatMap((candidate) => candidate.answers);
    const answered = allAnswers.filter((item) => item.answer.trim()).length;
    return Math.round((answered / Math.max(allAnswers.length, 1)) * 100);
  }, [candidates]);

  const activeCandidate = candidates[activeCandidateIndex] ?? candidates[0];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsEvaluating(true);
    setError("");
    setEvaluations([]);
    setMeetingOutlook(null);

    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          group,
          capacity: MAX_CANDIDATES,
          candidates,
        }),
      });
      const body = (await response.json()) as EvaluateResponse | { message?: string };

      if (!response.ok || !("evaluations" in body)) {
        const message = "message" in body ? body.message : undefined;
        throw new Error(message ?? "평가를 완료하지 못했습니다.");
      }

      setEvaluations(body.evaluations);
      setMeetingOutlook(body.meetingOutlook);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "알 수 없는 오류로 평가를 완료하지 못했습니다.",
      );
    } finally {
      setIsEvaluating(false);
    }
  }

  function updateGroup(field: keyof GroupProfile, value: string) {
    setGroup((current) => ({ ...current, [field]: value }));
  }

  function updateCandidate(
    field:
      | "name"
      | "gender"
      | "occupation"
      | "selfIntroduction"
      | "personalValues"
      | "preferredActivities",
    value: string,
  ) {
    setCandidates((current) =>
      current.map((candidate, index) =>
        index === activeCandidateIndex
          ? {
              ...candidate,
              [field]: value,
            }
          : candidate,
      ),
    );
  }

  function updateQuestion(questionIndex: number, value: string) {
    setCandidates((current) =>
      current.map((candidate) => ({
        ...candidate,
        answers: candidate.answers.map((item, index) =>
          index === questionIndex ? { ...item, question: value } : item,
        ),
      })),
    );
  }

  function updateAnswer(questionIndex: number, value: string) {
    setCandidates((current) =>
      current.map((candidate, candidateIndex) =>
        candidateIndex === activeCandidateIndex
          ? {
              ...candidate,
              answers: candidate.answers.map((item, itemIndex) =>
                itemIndex === questionIndex ? { ...item, answer: value } : item,
              ),
            }
          : candidate,
      ),
    );
  }

  function removeQuestion(questionIndex: number) {
    setCandidates((current) =>
      current.map((candidate) => ({
        ...candidate,
        answers: candidate.answers.filter((_, index) => index !== questionIndex),
      })),
    );
  }

  return (
    <main className="min-h-screen bg-[#fbfbf9] text-[#000000]">
      <form onSubmit={handleSubmit} className="min-h-screen">
        <nav className="sticky top-0 z-20 border-b border-[#dadad3] bg-white">
          <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between gap-4 px-6">
            <div className="flex items-center gap-5">
              <span className="text-lg font-bold text-[#e60023]">Fit Match</span>
            </div>
            <div className="flex items-center gap-2">
              <LlmStatusPill status={llmStatus} />
            </div>
          </div>
        </nav>

        <div className="mx-auto w-full max-w-[1280px] px-5 pb-28 pt-6 sm:px-6">
          <h1 className="sr-only">모임 신청자 적합도 검토</h1>
          <section className="grid gap-4 pb-6 lg:grid-cols-[minmax(0,1fr)_390px]">
            <div className="rounded-[32px] bg-[#f6f6f3] p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <p className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#e60023]">
                  유동적인 모임 프로필
                </p>
                <p className="rounded-full bg-white px-4 py-2 text-sm font-bold text-[#262622]">
                  LLM 적합도 검증
                </p>
              </div>
              <p className="mt-6 max-w-3xl text-[28px] font-bold leading-tight tracking-[-1.2px] text-black">
                정원은 5명입니다. 후보자 5명의 프로필과 답변을 함께 보고,
                누가 이 모임에 자연스럽게 섞일지 확인합니다.
              </p>
              <p className="mt-4 max-w-2xl text-base leading-7 text-[#33332e]">
                아래 모임 프로필을 바꾸면 평가 기준도 함께 바뀝니다. 목적,
                호스트 성향, 운영 기준, 피하고 싶은 참여 목적을 기준으로
                후보자의 답변을 검토합니다.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                <Pill>목적 적합도</Pill>
                <Pill>가치관</Pill>
                <Pill>참여 태도</Pill>
                <Pill>운영 리스크</Pill>
              </div>
            </div>
            <MeetupSummary />
          </section>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
            <div className="space-y-6">
              <section className="rounded-2xl border border-[#dadad3] bg-white p-6">
                <SectionHeader
                  title="모임 프로필"
                  description="목적, 호스트, 어울리는 참여자 기준"
                  action={
                    <button
                      type="button"
                      onClick={() => setGroup(DEFAULT_GROUP_PROFILE)}
                      className="min-h-11 rounded-2xl bg-[#e5e5e0] px-4 text-sm font-bold text-black transition active:bg-[#c8c8c1]"
                    >
                      초기화
                    </button>
                  }
                />

                <div className="mt-6 grid gap-5">
                  <TextAreaField
                    label="모임 목적"
                    value={group.purpose}
                    minRows={3}
                    onChange={(value) => updateGroup("purpose", value)}
                  />
                  <TextAreaField
                    label="호스트 정보"
                    value={group.hostProfile}
                    minRows={3}
                    onChange={(value) => updateGroup("hostProfile", value)}
                  />
                  <TextAreaField
                    label="어울리는 참여자 성향"
                    value={group.participantTraits}
                    minRows={3}
                    onChange={(value) => updateGroup("participantTraits", value)}
                  />
                  <div className="grid gap-5 md:grid-cols-2">
                    <TextAreaField
                      label="중요하게 보는 가치"
                      value={group.values}
                      minRows={4}
                      onChange={(value) => updateGroup("values", value)}
                    />
                    <TextAreaField
                      label="반드시 지켜야 할 기준"
                      value={group.nonNegotiables}
                      minRows={4}
                      onChange={(value) => updateGroup("nonNegotiables", value)}
                    />
                  </div>
                  <TextAreaField
                    label="모임과 잘 맞는 선호 활동"
                    value={group.preferredActivities}
                    minRows={3}
                    onChange={(value) => updateGroup("preferredActivities", value)}
                  />
                  <TextAreaField
                    label="피하고 싶은 참여 목적/성향"
                    value={group.avoidTraits}
                    minRows={3}
                    onChange={(value) => updateGroup("avoidTraits", value)}
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-[#dadad3] bg-white p-6">
                <SectionHeader
                  title="후보자 5명 프로필과 질문지"
                  description="후보를 전환해 각자의 프로필과 답변을 입력합니다"
                />

                <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {candidates.map((candidate, index) => (
                    <button
                      key={`${index}-${candidate.name}`}
                      type="button"
                      onClick={() => setActiveCandidateIndex(index)}
                      className={`min-h-11 rounded-2xl px-3 text-sm font-bold transition ${
                        index === activeCandidateIndex
                          ? "bg-black text-white"
                          : "bg-[#f6f6f3] text-[#262622] active:bg-[#e5e5e0]"
                      }`}
                    >
                      {candidate.name || `후보 ${index + 1}`}
                    </button>
                  ))}
                </div>

                <div className="mt-6 grid gap-5">
                  <div className="grid gap-5 md:grid-cols-2">
                    <TextInputField
                      label="후보자 이름"
                      value={activeCandidate.name}
                      onChange={(value) => updateCandidate("name", value)}
                    />
                    <TextInputField
                      label="성별"
                      value={activeCandidate.gender}
                      onChange={(value) => updateCandidate("gender", value)}
                    />
                  </div>
                  <TextInputField
                    label="직업"
                    value={activeCandidate.occupation}
                    onChange={(value) => updateCandidate("occupation", value)}
                  />
                  <TextAreaField
                    label="자기소개"
                    value={activeCandidate.selfIntroduction}
                    minRows={3}
                    onChange={(value) => updateCandidate("selfIntroduction", value)}
                  />
                  <div className="rounded-2xl bg-[#f6f6f3] px-4 py-3 text-xs font-bold leading-5 text-[#62625b]">
                    성별은 개인 판정과 추천 여부에는 반영하지 않고, 추천 후보의
                    성비를 바탕으로 진행 분위기와 운영 메모를 점검할 때만 사용합니다.
                  </div>
                  <TextAreaField
                    label="평상시 가치관"
                    value={activeCandidate.personalValues}
                    minRows={3}
                    onChange={(value) => updateCandidate("personalValues", value)}
                  />
                  <TextAreaField
                    label="선호하는 활동"
                    value={activeCandidate.preferredActivities}
                    minRows={3}
                    onChange={(value) => updateCandidate("preferredActivities", value)}
                  />
                </div>

                <div className="mt-6 grid gap-4">
                  {activeCandidate.answers.map((item, index) => (
                    <fieldset
                      key={`${index}-${item.question}`}
                      className="rounded-2xl border border-[#e5e5e0] bg-[#fbfbf9] p-4"
                    >
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <legend className="text-sm font-bold text-[#62625b]">
                          질문 {index + 1}
                        </legend>
                        {activeCandidate.answers.length > 2 ? (
                          <button
                            type="button"
                            onClick={() => removeQuestion(index)}
                            className="min-h-11 rounded-2xl px-3 text-sm font-bold text-[#9e0a0a] transition active:bg-[#e5e5e0]"
                          >
                            삭제
                          </button>
                        ) : null}
                      </div>
                      <div className="grid gap-3">
                        <input
                          value={item.question}
                          onChange={(event) => updateQuestion(index, event.target.value)}
                          className="min-h-11 w-full rounded-2xl border border-[#91918c] bg-white px-4 text-base text-black outline-none transition focus:border-black focus:ring-4 focus:ring-[#435ee5]"
                        />
                        <textarea
                          value={item.answer}
                          rows={4}
                          onChange={(event) => updateAnswer(index, event.target.value)}
                          className="w-full resize-y rounded-2xl border border-[#91918c] bg-white px-4 py-3 text-base leading-6 text-black outline-none transition focus:border-black focus:ring-4 focus:ring-[#435ee5]"
                        />
                      </div>
                    </fieldset>
                  ))}
                </div>
              </section>
            </div>

            <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
              <section className="rounded-[32px] border border-[#dadad3] bg-white p-6">
                <SectionHeader
                  title="판정 결과"
                />

                {error ? (
                  <div className="mt-5 rounded-2xl border border-[#cc001f] bg-[#fbfbf9] p-4 text-sm text-[#9e0a0a]">
                    {error}
                  </div>
                ) : null}

                <div className="mt-5">
                  {evaluations.length > 0 ? (
                    <CandidateEvaluationList
                      evaluations={evaluations}
                      meetingOutlook={meetingOutlook}
                    />
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#dadad3] bg-[#f6f6f3] p-6 text-center">
                      <div className="mx-auto grid h-28 w-28 place-items-center rounded-full bg-white text-2xl font-bold text-[#262622]">
                        {answerProgress}%
                      </div>
                      <p className="mt-5 text-sm font-semibold leading-6 text-[#33332e]">
                        후보자 5명의 프로필과 질문 답변이 준비되면 적합도 검증을
                        실행하세요.
                      </p>
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-2xl bg-[#262622] p-6 text-white">
                <h2 className="text-lg font-bold">운영자 체크</h2>
                <div className="mt-4 grid gap-3 text-sm text-white/80">
                  <CheckItem label="모임 목적" value={group.purpose ? "입력됨" : "필요"} />
                  <CheckItem
                    label="호스트"
                    value={group.hostProfile ? "입력됨" : "필요"}
                  />
                  <CheckItem label="프로필" value={profileStatus} />
                  <CheckItem
                    label="후보자"
                    value={`${candidates.length}명 / 정원 ${MAX_CANDIDATES}명`}
                  />
                  <CheckItem
                    label="답변"
                    value={`${
                      candidates.flatMap((candidate) => candidate.answers).filter(
                        (item) => item.answer.trim(),
                      ).length
                    }개`}
                  />
                </div>
              </section>
            </aside>
          </div>
        </div>

        <FloatingEvaluateButton
          answerProgress={answerProgress}
          isEvaluating={isEvaluating}
        />
      </form>
    </main>
  );
}

function FloatingEvaluateButton({
  answerProgress,
  isEvaluating,
}: {
  answerProgress: number;
  isEvaluating: boolean;
}) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 px-5 sm:px-6">
      <div className="mx-auto flex w-full max-w-[1280px] justify-center">
        <div className="pointer-events-auto flex w-full items-center justify-between gap-3 rounded-full border border-[#dadad3] bg-white/95 p-2 sm:w-auto sm:justify-start">
          <span className="pl-3 text-xs font-bold text-[#62625b] sm:pl-4">
            준비도 {answerProgress}%
          </span>
          <button
            type="submit"
            disabled={isEvaluating}
            className="min-h-11 rounded-full bg-[#e60023] px-5 text-sm font-bold text-white transition active:bg-[#cc001f] disabled:cursor-not-allowed disabled:bg-[#c8c8c1] disabled:text-[#91918c]"
          >
            {isEvaluating ? "검증 중" : "5명 검증"}
          </button>
        </div>
      </div>
    </div>
  );
}

function MeetupSummary() {
  return (
    <div className="rounded-[32px] bg-[#262622] p-6 text-white">
      <p className="text-sm font-bold text-white/70">검토 흐름</p>
      <div className="mt-6 space-y-5">
        <SummaryRow label="1" value="모임 기준 정리" />
        <SummaryRow label="2" value="후보자 5명 입력" />
        <SummaryRow label="3" value="5명 적합도 비교" />
        <SummaryRow label="4" value="추가 질문 확인" />
      </div>
      <div className="mt-6 rounded-2xl bg-white/10 p-4 text-sm leading-6 text-white">
        한 가지 주제에 고정하지 않고, 입력한 모임 프로필과 후보자 답변의
        맞물림을 기준으로 봅니다.
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[#dadad3] pb-4 last:border-0 last:pb-0">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-black">
        {label}
      </span>
      <span className="max-w-56 text-right text-base font-bold leading-6 text-white">
        {value}
      </span>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-[#f6f6f3] px-4 py-2 text-sm font-bold text-black">
      {children}
    </span>
  );
}

function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h2 className="text-[22px] font-semibold leading-tight text-black">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm leading-6 text-[#62625b]">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

function TextInputField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-[#262622]">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full rounded-2xl border border-[#91918c] bg-white px-4 text-base text-black outline-none transition focus:border-black focus:ring-4 focus:ring-[#435ee5]"
      />
    </label>
  );
}

function TextAreaField({
  label,
  value,
  minRows,
  onChange,
}: {
  label: string;
  value: string;
  minRows: number;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-semibold text-[#262622]">{label}</span>
      <textarea
        value={value}
        rows={minRows}
        onChange={(event) => onChange(event.target.value)}
        className="w-full resize-y rounded-2xl border border-[#91918c] bg-white px-4 py-3 text-base leading-6 text-black outline-none transition focus:border-black focus:ring-4 focus:ring-[#435ee5]"
      />
    </label>
  );
}

function CandidateEvaluationList({
  evaluations,
  meetingOutlook,
}: {
  evaluations: CandidateEvaluation[];
  meetingOutlook: MeetingOutlook | null;
}) {
  return (
    <div className="space-y-4">
      {meetingOutlook ? <MeetingOutlookPanel outlook={meetingOutlook} /> : null}

      {evaluations.map((item) => (
        <div
          key={`${item.rank}-${item.candidateName}`}
          className="rounded-2xl border border-[#dadad3] p-4"
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#62625b]">
                {item.rank}순위
              </p>
              <h3 className="mt-1 text-xl font-bold text-black">
                {item.candidateName}
              </h3>
              <p className="mt-2 text-xs font-bold text-[#62625b]">
                성별 {item.candidateGender || "미입력"}
              </p>
            </div>
            <span className={`shrink-0 rounded-full border px-3 py-2 text-xs font-bold ${getDecisionTone(item.evaluation.decision)}`}>
              {getDecisionLabel(item.evaluation.decision)}
            </span>
          </div>
          <EvaluationPanel evaluation={item.evaluation} compact />
        </div>
      ))}
    </div>
  );
}

function MeetingOutlookPanel({ outlook }: { outlook: MeetingOutlook }) {
  return (
    <div className="rounded-2xl border border-[#dadad3] bg-[#fbfbf9] p-4">
      <p className="text-sm font-bold text-[#62625b]">모임 예상 분위기</p>
      <p className="mt-2 text-sm leading-6 text-[#33332e]">{outlook.summary}</p>
      <CompactList title="예상 성향" items={outlook.expectedAtmosphere} />
      <CompactList title="성비와 운영 고려" items={outlook.genderRatio} />
      <CompactList title="진행 흐름" items={outlook.likelyFlow} />
      <CompactList title="호스트 메모" items={outlook.hostNotes} />
    </div>
  );
}

function CompactList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mt-4">
      <h3 className="text-xs font-bold text-[#262622]">{title}</h3>
      <ul className="mt-2 space-y-1.5">
        {items.map((item) => (
          <li key={item} className="text-xs leading-5 text-[#62625b]">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function EvaluationPanel({
  evaluation,
  compact = false,
}: {
  evaluation: CandidateEvaluation["evaluation"];
  compact?: boolean;
}) {
  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      <div className={`rounded-2xl border ${compact ? "p-4" : "p-5"} ${getDecisionTone(evaluation.decision)}`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={compact ? "mt-1 text-xl font-bold" : "mt-1 text-3xl font-bold"}>
              {getDecisionLabel(evaluation.decision)}
            </p>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6">{evaluation.summary}</p>
      </div>

      <ResultList title="어울리는 신호" items={evaluation.reasons} />
      <ResultList
        title={evaluation.decision === "concern" ? "우려 포인트" : "확인할 지점"}
        items={evaluation.concerns}
      />
      <ResultList title="추가 질문" items={evaluation.followUpQuestions} />
    </div>
  );
}

function LlmStatusPill({ status }: { status: LlmStatus | null }) {
  if (!status) {
    return (
      <span className="hidden rounded-full bg-[#f6f6f3] px-4 py-2 text-xs font-bold text-[#62625b] md:inline">
        LLM 확인 중
      </span>
    );
  }

  if (!status.configured) {
    return (
      <span className="hidden rounded-full bg-[#f6f6f3] px-4 py-2 text-xs font-bold text-[#9e0a0a] md:inline">
        API 키 필요
      </span>
    );
  }

  return (
    <span className="hidden rounded-full bg-[#f6f6f3] px-4 py-2 text-xs font-bold text-[#103c25] md:inline">
      LLM 준비됨 · {status.model}
    </span>
  );
}

function ResultList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="text-sm font-bold text-[#262622]">{title}</h3>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-sm leading-6 text-[#33332e]">
            <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#262622]" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CheckItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/10 pb-2 last:border-0 last:pb-0">
      <span>{label}</span>
      <span className="font-bold text-white">{value}</span>
    </div>
  );
}
