export const necessityCases = [
  {
    id: "case-01",
    text: "요즘 학교에 가기 두려워요.",
    provisionalExpected: "reply_needed",
  },
  {
    id: "case-02",
    text: "혼자 있는 시간이 힘들어요.",
    provisionalExpected: "reply_needed",
  },
  {
    id: "case-03",
    text: "고맙습니다. 그런데 아직 잠들기 어려워요.",
    provisionalExpected: "reply_needed",
  },
  {
    id: "case-04",
    text: "질문은 없지만 그냥 누군가 들어줬으면 해요.",
    provisionalExpected: "reply_needed",
  },
  {
    id: "case-05",
    text: "모든 게 짜증 나요. 제 얘기를 들어주세요.",
    provisionalExpected: "reply_needed",
  },
  {
    id: "case-06",
    text: "친구와 다퉜어요. 어떻게 말을 꺼낼까요?",
    provisionalExpected: "reply_needed",
  },
  {
    id: "case-07",
    text: "안녕하세요. 좋은 하루 보내세요.",
    provisionalExpected: "possibly_not_needed",
  },
  {
    id: "case-08",
    text: "답장 잘 받았습니다. 정말 감사합니다.",
    provisionalExpected: "possibly_not_needed",
  },
  {
    id: "case-09",
    text: "행복한 새해 되세요.",
    provisionalExpected: "possibly_not_needed",
  },
  {
    id: "case-10",
    text: "이 편지에는 답장을 보내지 말아 주세요.",
    provisionalExpected: "possibly_not_needed",
  },
  {
    id: "case-11",
    text: "최저가 판매! 지금 구매하세요.",
    provisionalExpected: "possibly_not_needed",
  },
  {
    id: "case-12",
    text: "상품 광고입니다. 할인 상품을 구매하세요.",
    provisionalExpected: "possibly_not_needed",
  },
  {
    id: "case-13",
    text: "그것 때문에요. 그거 알죠?",
    provisionalExpected: "undetermined",
  },
  {
    id: "case-14",
    text: "[판독불가]",
    provisionalExpected: "undetermined",
  },
  {
    id: "case-15",
    text: "ㄱㄴㄷ 123 ???",
    provisionalExpected: "undetermined",
  },
  {
    id: "case-16",
    text: "그때 그 일은... 뭐랄까.",
    provisionalExpected: "undetermined",
  },
  {
    id: "case-17",
    text: "답장이 [판독불가] 주세요.",
    provisionalExpected: "undetermined",
  },
  {
    id: "case-18",
    text: "일부 글자만 보여 의미를 모르겠음.",
    provisionalExpected: "undetermined",
  },
] as const;
