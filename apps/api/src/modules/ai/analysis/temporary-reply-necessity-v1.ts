export const guideline = {
  version: "temporary-reply-necessity-v1",
  clauses: [
    {
      id: "T1",
      text: "고민·어려움·감정 표현·위로나 대화 요청은 reply_needed. 질문이 없거나 짧거나 거친 표현이어도 제외하지 않는다. 인사·감사에 고민이 섞이면 고민을 우선한다.",
    },
    {
      id: "T2",
      text: "고민이나 도움 요청 없이 순수 광고·판매 유도만 있으면 possibly_not_needed.",
    },
    {
      id: "T3",
      text: "편지 전체에 대한 명확한 답장 거절이면 possibly_not_needed. 부분적인 사양이나 모호한 의도는 거절로 단정하지 않는다.",
    },
    {
      id: "T4",
      text: "실질적인 고민·감정·근황·소감 없이 단순 한두 줄 의례적 인사나 형식적 감사만 적힌 경우에만 possibly_not_needed. 짧은 감사라도 감정·근황·후속 소감이 담겨 있으면 reply_needed.",
    },
    {
      id: "T5",
      text: "의미가 모호하거나 필요한 부분이 판독 불가·불확실하면 undetermined. 불확실 구간만으로 불필요를 판단하지 않는다. 위험 암시를 답장 불필요 이유로 삼지 않는다.",
    },
  ],
};
