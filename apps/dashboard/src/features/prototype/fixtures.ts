import type {
  AnalysisKind,
  DemoState,
  Letter,
  Page,
  Recommendation,
  Reply,
} from "./model";
import { categories } from "./model";
import { queuedJob, settledJob } from "./processing-model";
import { otherRevisionReason } from "./revision-feedback";
export const demoPostmen = [
  "시연 우체부 가",
  "시연 우체부 나",
  "시연 우체부 다",
  "시연 우체부 라",
];
export const guidelineItems = [
  {
    title: "공감 · 경청 표현",
    text: "마음이 힘드셨겠어요처럼 마음을 먼저 들어 주세요.",
  },
  {
    title: "훈계 · 조언 어조 없음",
    text: "~해야 해요 대신 함께 고민하는 말투로 써 주세요.",
  },
  {
    title: "개인정보 언급 없음",
    text: "우체부와 사연자의 실명, 연락처, 주소, SNS를 적지 않아요.",
  },
  {
    title: "상담 안내 QR 포함",
    text: "답장 마지막 장에 상담 안내 QR을 동봉해요. 이 시연에서는 실제 QR을 제공하지 않아요.",
  },
  {
    title: "또박또박, 한 장에 한 면만",
    text: "촬영과 검수를 위해 뒷면은 비워 주세요.",
  },
];
export const revisionOptions = [
  "회신 주소 · 받는 사람 누락",
  "우체부 서명 누락",
  "상담 안내 QR 미동봉",
  "장 누락 · 촬영 잘림",
  otherRevisionReason,
];
const texts = [
  "안녕하세요. 새로운 일을 준비하면서 걱정이 생겼어요.\n천천히 제 마음을 이야기하고 싶어요.\n제 이야기를 들어 주셔서 고맙습니다. (합성 사연)",
  "요즘 학교생활에서 어려움을 느끼고 있어요.\n혼자 견디기 어렵다는 생각이 들어요.\n누군가 제 이야기를 들어 주었으면 해요. (고위험 검토 흐름용 합성 사연)",
  "[가상 OCR 판독 불가]\n원본 사본을 직원이 직접 확인하는 시연 편지입니다.",
  "답장을 요청하지 않는 광고성 문구라는 가상의 분석 결과입니다. (합성 자료)",
  "친구와 의견이 달라 마음이 복잡해요.\n서로의 마음을 이해할 방법을 찾고 있어요.\n이야기를 들어 주셔서 고맙습니다. (합성 사연)",
];
export function samplePage(index = 0, reply = false): Page {
  const lines = reply
    ? [
        "안녕하세요. 편지 잘 읽었어요.",
        "마음을 나누어 주셔서 고맙습니다.",
        "당신의 이야기를 조용히 듣고 있어요.",
        "오늘도 당신의 속도로 걸어가길 바라요.",
      ]
    : texts[index % texts.length].split("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="800"><rect width="620" height="800" fill="#fffbec"/><text x="48" y="65" fill="#8c7b4c" font-size="16">온기종기 · 합성 ${reply ? "답장" : "편지"} ${index + 1}</text>${Array.from({ length: 13 }, (_, i) => `<path d="M45 ${140 + i * 44}H575" stroke="#e7dfc7"/>`).join("")}${lines.map((line, i) => `<text x="48" y="${130 + i * 44}" fill="#393529" font-size="17">${line.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</text>`).join("")}<text x="48" y="750" fill="#8c7b4c" font-size="15">실제 편지 · OCR · AI 결과가 아닙니다.</text></svg>`;
  return {
    id: crypto.randomUUID(),
    name: `합성 ${reply ? "답장" : "편지"} ${index + 1}`,
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
  };
}
export function sampleLetter(
  index: number,
  folderId: string,
  now: string,
  region: string,
  pages?: Page[],
): Letter {
  const kind: AnalysisKind = (
    ["normal", "risk", "unreadable", "unnecessary", "normal"] as const
  )[index % 5];
  return {
    id: `A-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    processing: settledJob(1, kind === "unreadable"),
    folderId,
    receivedAt: now,
    region,
    pages: pages ?? [samplePage(index)],
    text: texts[index % 5],
    category: categories[index % categories.length],
    keywords:
      kind === "unreadable"
        ? []
        : [categories[index % categories.length], "고민", "일상"],
    analysis: {
      kind,
      necessity:
        kind === "unreadable"
          ? "unknown"
          : kind === "unnecessary"
            ? "unnecessary"
            : "needed",
      confidence: kind === "risk" ? 82 : null,
      evidence:
        kind === "risk"
          ? ["혼자 견디기 어렵다는 생각이 들어요."]
          : kind === "unreadable"
            ? []
            : [texts[index % 5].split("\n")[0]],
      riskSignals: kind === "risk" ? ["직원 우선 확인용 가상 신호"] : [],
    },
    status: "pending",
    memo: "",
    riskSignal: "",
    excludedPostmen: [],
    round: 1,
    history: [
      {
        at: now,
        action: "합성 접수",
        actor: "시연 시스템",
        note: "실제 OCR·AI 호출 없이 준비된 결과 연결",
      },
    ],
  };
}
export function sampleReply(
  letterId: string,
  postmanId: string,
  now: string,
  recommendation: Recommendation = "pass",
  pages = [samplePage(0, true)],
): Reply {
  return {
    id: `R-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    processing:
      recommendation === "analyzing"
        ? queuedJob(2, 1, Date.now())
        : settledJob(1, recommendation === "unreadable"),
    letterId,
    postmanId,
    pages,
    text: "안녕하세요. 편지 잘 읽었어요.\n마음을 나누어 주셔서 고맙습니다.\n함께 고민하고 싶어요. (합성 OCR)",
    submittedAt: now,
    status: "review",
    recommendation,
    confidence: recommendation === "rewrite" ? 88 : null,
    issues: recommendation === "rewrite" ? ["상담 안내 QR 포함"] : [],
    evidence: recommendation === "rewrite" ? ["함께 고민하고 싶어요."] : [],
    rag: "합성 RAG 예시 · 임시 가이드의 QR 포함 항목을 참고한 것으로 가정합니다. 실제 검색·분석은 하지 않았습니다.",
    memo: "",
    message: "",
    feedbackIssues: [],
    history: [],
    version: 1,
    evaluation: [],
    previousVersions: [],
  };
}
export function initialState(): DemoState {
  const now = new Date().toISOString();
  const past = new Date(Date.parse(now) - 5 * 86400000).toISOString();
  const letters = Array.from({ length: 12 }, (_, i) =>
    sampleLetter(i, "F-DEMO", past, "서울"),
  );
  letters[4].status = "meeting";
  letters[4].decision = "risk";
  for (const i of [0, 5, 6, 7, 9, 10, 11]) {
    letters[i].decision = "normal";
    letters[i].status = "available";
  }
  const replies: Reply[] = [];
  (["unreadable", "rewrite", "pass", "analyzing"] as const).forEach(
    (kind, i) => {
      const l = letters[[5, 6, 7, 9][i]];
      l.status = "review";
      l.postmanId = demoPostmen[0];
      l.assignedAt = past;
      replies.push(sampleReply(l.id, demoPostmen[0], now, kind));
    },
  );
  const revision = sampleReply(letters[10].id, demoPostmen[0], now, "rewrite");
  revision.status = "revision";
  revision.message = "상담 안내 QR 동봉 여부를 확인하고 다시 제출해 주세요.";
  revision.issues = [revisionOptions[2]];
  revision.feedbackIssues = [revisionOptions[2]];
  letters[10].status = "revision";
  letters[10].postmanId = demoPostmen[0];
  letters[10].assignedAt = past;
  replies.push(revision);
  const rejected = sampleReply(letters[11].id, demoPostmen[1], now, "rewrite");
  rejected.status = "rejected";
  rejected.memo = "반려 흐름용 합성 기록";
  letters[11].excludedPostmen = [demoPostmen[1]];
  replies.push(rejected);
  return {
    version: 3,
    now,
    folders: [
      {
        id: "F-DEMO",
        region: "서울",
        collectedAt: past,
        receivedAt: past,
        volunteer: "시연 봉사자",
      },
    ],
    letters,
    replies,
    meetings: [],
    imports: [],
    inbox: {
      folderIds: ["F-DEMO"],
      replyVersions: Object.fromEntries(replies.map((r) => [r.id, r.version])),
    },
  };
}
