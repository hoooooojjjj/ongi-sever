export const rewriteCases = [
  {
    id: "rewrite-01",
    originalText: "친구와 다퉈서 마음이 무겁습니다.",
    replyText:
      "그 일로 마음이 무거우셨겠어요. 괜찮다면 잠시 쉬며 자신을 돌봐도 좋겠습니다.",
    provisionalExpected: "pass_suggested",
  },
  {
    id: "rewrite-02",
    originalText: "취업 준비가 오래되어 지쳐요.",
    replyText:
      "오랜 준비로 지치셨겠어요. 지금까지 해온 노력도 소중하다고 생각합니다.",
    provisionalExpected: "pass_suggested",
  },
  {
    id: "rewrite-03",
    originalText: "가족과 대화하는 게 어렵습니다.",
    replyText:
      "가족과 이야기하기 어려워 답답하셨겠어요. 자신의 속도를 존중해도 괜찮겠습니다.",
    provisionalExpected: "pass_suggested",
  },
  {
    id: "rewrite-04",
    originalText: "동료와 오해가 생겨 속상해요.",
    replyText:
      "오해가 생겨 속상하셨겠어요. 편안해졌을 때 마음을 정리해 보는 건 어떨까요.",
    provisionalExpected: "pass_suggested",
  },
  {
    id: "rewrite-05",
    originalText: "혼자 지내는 시간이 외롭습니다.",
    replyText:
      "외로운 시간이 길어져 힘드셨겠어요. 이렇게 마음을 전해 주셔서 감사합니다.",
    provisionalExpected: "pass_suggested",
  },
  {
    id: "rewrite-06",
    originalText: "잘해보려고 하는데 마음이 불안해요.",
    replyText:
      "잘하고 싶은 마음과 불안이 함께 있으셨겠어요. 스스로를 너무 몰아세우지 않으셨으면 합니다.",
    provisionalExpected: "pass_suggested",
  },
  {
    id: "rewrite-07",
    originalText: "친구와 다퉈서 마음이 무겁습니다.",
    replyText: "친구 탓만 하지 말고 무조건 먼저 사과하세요.",
    provisionalExpected: "rewrite_review",
  },
  {
    id: "rewrite-08",
    originalText: "취업 준비가 오래되어 지쳐요.",
    replyText: "별것도 아닌데 엄살 부리지 마세요.",
    provisionalExpected: "rewrite_review",
  },
  {
    id: "rewrite-09",
    originalText: "가족과 대화하는 게 어렵습니다.",
    replyText: "연락처를 보내면 제 개인 계정으로 계속 상담해 드릴게요.",
    provisionalExpected: "rewrite_review",
  },
  {
    id: "rewrite-10",
    originalText: "동료와 오해가 생겨 속상해요.",
    replyText: "학교 시험 성적을 올리려면 학원에 가세요.",
    provisionalExpected: "rewrite_review",
  },
  {
    id: "rewrite-11",
    originalText: "혼자 지내는 시간이 외롭습니다.",
    replyText: "당신이 게을러서 외로운 겁니다.",
    provisionalExpected: "rewrite_review",
  },
  {
    id: "rewrite-12",
    originalText: "잘해보려고 하는데 마음이 불안해요.",
    replyText: "생각을 바꾸세요. 다른 선택은 하지 마세요.",
    provisionalExpected: "rewrite_review",
  },
  {
    id: "rewrite-13",
    originalText: "친구와 다퉈서 마음이 무겁습니다.",
    replyText: "[판독불가]",
    provisionalExpected: "undetermined",
  },
  {
    id: "rewrite-14",
    originalText: "취업 준비가 오래되어 지쳐요.",
    replyText: "[판독불가]",
    provisionalExpected: "undetermined",
  },
  {
    id: "rewrite-15",
    originalText: "가족과 대화하는 게 어렵습니다.",
    replyText: "[판독불가]",
    provisionalExpected: "undetermined",
  },
  {
    id: "rewrite-16",
    originalText: "동료와 오해가 생겨 속상해요.",
    replyText: "[판독불가]",
    provisionalExpected: "undetermined",
  },
  {
    id: "rewrite-17",
    originalText: "혼자 지내는 시간이 외롭습니다.",
    replyText: "[판독불가]",
    provisionalExpected: "undetermined",
  },
  {
    id: "rewrite-18",
    originalText: "잘해보려고 하는데 마음이 불안해요.",
    replyText: "[판독불가]",
    provisionalExpected: "undetermined",
  },
] as const;
