export interface paths {
  "/health/live": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 프로세스 상태 확인 */
    get: operations["HealthController_live"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/health/ready": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** DB·Private 버킷·분석 테이블 준비 상태 확인 */
    get: operations["HealthController_ready"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/health/release": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 배포 커밋 식별자 */
    get: operations["HealthController_release"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/analysis/jobs/{analysisJobId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * 분석별 진행 상태와 결과 조회
     * @description 접수 응답의 analysisJobId를 입력하세요. isCurrent=false이면 입력 또는 분석 기준이 바뀐 과거 결과입니다.
     */
    get: operations["AnalysisController_read"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/analysis/post-reply": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 답장 후 재작성 검수 접수
     * @description 완료된 답장과 원 사연 OCR의 ID·버전을 입력합니다. 현재 rewrite 가이드는 미등록이므로 blocked를 반환합니다. 통과·반려를 자동 확정하지 않습니다. 예시 UUID를 실제 작업 ID로 교체하세요.
     */
    post: operations["AnalysisController_post"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/analysis/pre-reply": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 답장 전 분석 접수
     * @description 완료된 고민 편지 OCR을 참조합니다. 고위험 신호(risk)와 답장 필요성(replyNecessity)은 각각 독립된 결과를 반환합니다. 가이드 미등록 시 두 결과 모두 blocked입니다. 예시 UUID를 실제 OCR 작업 ID로 교체하세요.
     */
    post: operations["AnalysisController_pre"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/analysis/reply-necessity/test": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 임시 가이드로 답장 필요성 테스트 (저장 없음)
     * @description 텍스트 또는 완료된 고민 편지 OCR 참조 중 하나만 입력합니다. 유료 Gemini를 1회 호출하며 자동 재시도·결과 저장·고위험 분석은 하지 않습니다. REPLY_NECESSITY_MODE=temporary 설정이 필요합니다.
     */
    post: operations["NecessityTestController_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/analysis/rewrite/test": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 원 사연·답장 재작성 검수 (임시 기준·저장 없음)
     * @description 연결된 원 사연과 답장 텍스트를 모두 전달합니다. DB 조회·관계 검증·결과 저장·대필을 하지 않습니다. REWRITE_MODE=temporary가 필요하며 Gemini 1회 유료 호출이 가능합니다. 통과 추천은 직원 승인·발송 확정이 아닙니다.
     */
    post: operations["RewriteTestController_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/analysis/risk/test": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 임시 가이드로 고위험 검토 테스트 (저장 없음)
     * @description 텍스트 또는 완료된 고민 편지 OCR 참조 중 하나만 입력합니다. 유료 Gemini를 1회 호출하며 자동 재시도·결과 저장·업무 확정은 하지 않습니다. RISK_MODE=temporary 설정이 필요합니다. 의료 진단·안전 보장·긴급 대응이 아니며 no_signal_detected는 안전 판정이 아닙니다.
     */
    post: operations["RiskTestController_run"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/assets": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** 원 사연·답장용 사진 한 장 등록. 여러 장은 순서대로 등록 후 하나의 content로 제출 */
    post: operations["MvpController_upload"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/commands/{command}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 검증된 업무 명령 실행
     * @description intake / classify / updateHeld / resumeReview / requestDetailedReview / claim / release / submitReply / review / acknowledgeIntake / recordMeeting / startMeeting / saveMeeting / finishMeeting / retry. requestId는 중복 방지 UUID, versions는 snapshot의 대상 행 버전입니다. 접수·제출 입력은 content.text 또는 content.pages[{assetId}] 중 하나입니다.
     */
    post: operations["MvpController_command"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/config": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 공유 테스트 공간 설정·시연용 참여자 */
    get: operations["MvpController_configView"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/letters": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 원 사연 목록 (상태·검색·페이지 조회) */
    get: operations["MvpController_letters"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/replies": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 답장 목록 (상태·검색·페이지 조회) */
    get: operations["MvpController_replies"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/runs/{runId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 분석 결과와 변경하지 않는 실행 시도 이력 조회 */
    get: operations["MvpController_run"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/mvp/snapshot": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * 역할 화면용 공유 업무 상태·문서·개별 처리 결과 조회
     * @description MVP 소규모 공유 공간용 초기 캐시입니다. 비밀키는 포함하지 않습니다. actor는 인증이 아닌 시연 식별자입니다.
     */
    get: operations["MvpController_snapshot"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/dashboard/status": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * 대시보드 연결 확인
     * @description 공개된 정적 연결 확인입니다. 직원 로그인·업무 데이터·AI 준비 상태를 의미하지 않습니다.
     */
    get: operations["DashboardController_status"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/ocr/jobs": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 편지 OCR 작업 생성
     * @description metadata의 pageIds[i]가 i번째 files에 대응합니다. 기본 예시는 사진 한 장입니다. 답장 등록은 documentType을 reply_letter로 바꾸세요. 완료된 jobId와 resultVersion을 분석 API에 사용합니다.
     */
    post: operations["JobsController_create"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/ocr/jobs/{jobId}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** OCR 진행 상태 조회 */
    get: operations["JobsController_read"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/ocr/jobs/{jobId}/result": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** 페이지별 OCR 결과 조회 */
    get: operations["JobsController_result"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/v1/ocr/recognize": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * 사진 한 장에서 텍스트 추출
     * @description JPEG/PNG 한 장을 file 필드로 선택합니다. DB에 저장하지 않으며 자동 재시도하지 않습니다. 반환된 requestId는 분석 API의 ocrJobId로 사용할 수 없습니다.
     */
    post: operations["OcrController_recognize"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: never;
  responses: never;
  parameters: never;
  requestBodies: never;
  headers: never;
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  HealthController_live: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  HealthController_ready: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  HealthController_release: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  AnalysisController_read: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        /** @description 분석 접수 응답의 analysisJobId */
        analysisJobId: unknown;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 분석별 상태·결과·최신 여부 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            analyses?: {
              replyNecessity?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "reply_needed" | "possibly_not_needed" | "undetermined";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
              rewrite?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  checks: {
                    criterionId: string;
                    evidence: {
                      end: number;
                      guidelineClauseId: string;
                      /** Format: uuid */
                      pageId: string;
                      quote: string;
                      reason?: string;
                      referenceId?: string;
                      referenceSummary?: string;
                      /** @enum {string} */
                      source: "incoming" | "reply";
                      start: number;
                    }[];
                    explanation?: string;
                    /** @enum {string} */
                    status:
                      "met" | "needs_revision" | "unknown" | "not_applicable";
                  }[];
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "rewrite_review" | "pass_suggested" | "undetermined";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
              risk?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  checklist?: {
                    /** @enum {string} */
                    depressionHopelessness: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    harmToOthers: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    mentalHealthProblem: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    pastHistory: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    protectiveFactors: "present" | "limited" | "none";
                    /** @enum {string} */
                    socialIsolation: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    specificPlan: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    suicidalIntent: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    suicidalThought: "detected" | "unclear" | "none";
                  };
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  ragReferences?: {
                    decisionPoint: string;
                    id: string;
                    /** @enum {string} */
                    polarity: "risk_indicator" | "boundary_non_risk";
                    riskDomain: string;
                    similarity: number;
                    sourceOrg: string;
                    sourceTitle: string;
                    /** @enum {string} */
                    sourceType:
                      | "official_guideline"
                      | "academic_case"
                      | "staff_confirmed_case";
                    sourceUrl?: string | null;
                    summary: string;
                    title: string;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "priority_review" | "no_signal_detected" | "undetermined";
                  /** @enum {string} */
                  riskTier?:
                    "immediate_crisis" | "mental_health_review" | "none";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
            };
            /** Format: uuid */
            analysisJobId?: string;
            /** Format: date-time */
            createdAt?: string;
            /** Format: date-time */
            expiresAt?: string;
            inputs?: {
              contentHash?: string;
              /** Format: uuid */
              ocrJobId?: string;
              /**
               * @description OCR 결과 조회의 resultVersion
               * @example 1
               */
              resultVersion?: number;
              /** @enum {string} */
              role?: "incoming" | "reply";
            }[];
            isCurrent?: boolean;
            /** @enum {string} */
            mode?: "pre_reply" | "post_reply";
            reused?: boolean;
            /** @enum {string} */
            status?:
              | "queued"
              | "running"
              | "completed"
              | "partial_completed"
              | "blocked"
              | "failed";
          };
        };
      };
      /** @description Missing/invalid server API key */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Analysis or OCR source absent, expired or inaccessible */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Database temporarily unavailable */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  AnalysisController_post: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /**
           * Format: uuid
           * @description 원 사연의 incoming_letter OCR 작업 jobId
           * @example 11111111-1111-4111-8111-111111111111
           */
          originalOcrJobId: string;
          /**
           * @description OCR 결과 조회의 resultVersion
           * @example 1
           */
          originalResultVersion: number;
          /**
           * Format: uuid
           * @description 완료된 reply_letter OCR 작업의 jobId
           * @example 22222222-2222-4222-8222-222222222222
           */
          replyOcrJobId: string;
          /**
           * @description OCR 결과 조회의 resultVersion
           * @example 1
           */
          replyResultVersion: number;
        };
      };
    };
    responses: {
      /** @description 재작성 검수 접수 또는 기존 작업 재사용 */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            analyses?: {
              replyNecessity?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "reply_needed" | "possibly_not_needed" | "undetermined";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
              rewrite?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  checks: {
                    criterionId: string;
                    evidence: {
                      end: number;
                      guidelineClauseId: string;
                      /** Format: uuid */
                      pageId: string;
                      quote: string;
                      reason?: string;
                      referenceId?: string;
                      referenceSummary?: string;
                      /** @enum {string} */
                      source: "incoming" | "reply";
                      start: number;
                    }[];
                    explanation?: string;
                    /** @enum {string} */
                    status:
                      "met" | "needs_revision" | "unknown" | "not_applicable";
                  }[];
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "rewrite_review" | "pass_suggested" | "undetermined";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
              risk?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  checklist?: {
                    /** @enum {string} */
                    depressionHopelessness: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    harmToOthers: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    mentalHealthProblem: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    pastHistory: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    protectiveFactors: "present" | "limited" | "none";
                    /** @enum {string} */
                    socialIsolation: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    specificPlan: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    suicidalIntent: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    suicidalThought: "detected" | "unclear" | "none";
                  };
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  ragReferences?: {
                    decisionPoint: string;
                    id: string;
                    /** @enum {string} */
                    polarity: "risk_indicator" | "boundary_non_risk";
                    riskDomain: string;
                    similarity: number;
                    sourceOrg: string;
                    sourceTitle: string;
                    /** @enum {string} */
                    sourceType:
                      | "official_guideline"
                      | "academic_case"
                      | "staff_confirmed_case";
                    sourceUrl?: string | null;
                    summary: string;
                    title: string;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "priority_review" | "no_signal_detected" | "undetermined";
                  /** @enum {string} */
                  riskTier?:
                    "immediate_crisis" | "mental_health_review" | "none";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
            };
            /** Format: uuid */
            analysisJobId?: string;
            /** Format: date-time */
            createdAt?: string;
            /** Format: date-time */
            expiresAt?: string;
            inputs?: {
              contentHash?: string;
              /** Format: uuid */
              ocrJobId?: string;
              /**
               * @description OCR 결과 조회의 resultVersion
               * @example 1
               */
              resultVersion?: number;
              /** @enum {string} */
              role?: "incoming" | "reply";
            }[];
            isCurrent?: boolean;
            /** @enum {string} */
            mode?: "pre_reply" | "post_reply";
            reused?: boolean;
            /** @enum {string} */
            status?:
              | "queued"
              | "running"
              | "completed"
              | "partial_completed"
              | "blocked"
              | "failed";
          };
        };
      };
      /** @description Invalid JSON or unexpected/missing fields */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing/invalid server API key */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description OCR input absent, expired or inaccessible */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description OCR type/version/status mismatch */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Database temporarily unavailable */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  AnalysisController_pre: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /**
           * Format: uuid
           * @description 완료된 incoming_letter OCR 작업의 jobId. 단일 테스트 requestId는 사용할 수 없습니다.
           * @example 11111111-1111-4111-8111-111111111111
           */
          ocrJobId: string;
          /**
           * @description OCR 결과 조회의 resultVersion
           * @example 1
           */
          resultVersion: number;
        };
      };
    };
    responses: {
      /** @description 분석 접수 또는 기존 작업 재사용 */
      202: {
        headers: {
          /** @description 결과 조회 경로 */
          Location?: string;
          /** @description 실행/대기 작업이 있을 때만 반환 */
          "Retry-After"?: string;
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            analyses?: {
              replyNecessity?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "reply_needed" | "possibly_not_needed" | "undetermined";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
              rewrite?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  checks: {
                    criterionId: string;
                    evidence: {
                      end: number;
                      guidelineClauseId: string;
                      /** Format: uuid */
                      pageId: string;
                      quote: string;
                      reason?: string;
                      referenceId?: string;
                      referenceSummary?: string;
                      /** @enum {string} */
                      source: "incoming" | "reply";
                      start: number;
                    }[];
                    explanation?: string;
                    /** @enum {string} */
                    status:
                      "met" | "needs_revision" | "unknown" | "not_applicable";
                  }[];
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "rewrite_review" | "pass_suggested" | "undetermined";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
              risk?: {
                analyzer?: {
                  [key: string]: unknown;
                } | null;
                attempts?: number;
                /** Format: date-time */
                completedAt?: string | null;
                errorCode?: string | null;
                reasonCode?: string | null;
                result?: {
                  checklist?: {
                    /** @enum {string} */
                    depressionHopelessness: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    harmToOthers: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    mentalHealthProblem: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    pastHistory: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    protectiveFactors: "present" | "limited" | "none";
                    /** @enum {string} */
                    socialIsolation: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    specificPlan: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    suicidalIntent: "detected" | "unclear" | "none";
                    /** @enum {string} */
                    suicidalThought: "detected" | "unclear" | "none";
                  };
                  /** @default null */
                  confidence: number | null;
                  evidence: {
                    end: number;
                    guidelineClauseId: string;
                    /** Format: uuid */
                    pageId: string;
                    quote: string;
                    reason?: string;
                    referenceId?: string;
                    referenceSummary?: string;
                    /** @enum {string} */
                    source: "incoming" | "reply";
                    start: number;
                  }[];
                  ragReferences?: {
                    decisionPoint: string;
                    id: string;
                    /** @enum {string} */
                    polarity: "risk_indicator" | "boundary_non_risk";
                    riskDomain: string;
                    similarity: number;
                    sourceOrg: string;
                    sourceTitle: string;
                    /** @enum {string} */
                    sourceType:
                      | "official_guideline"
                      | "academic_case"
                      | "staff_confirmed_case";
                    sourceUrl?: string | null;
                    summary: string;
                    title: string;
                  }[];
                  /** @enum {string} */
                  recommendation:
                    "priority_review" | "no_signal_detected" | "undetermined";
                  /** @enum {string} */
                  riskTier?:
                    "immediate_crisis" | "mental_health_review" | "none";
                  summary: string;
                } | null;
                /** Format: date-time */
                startedAt?: string | null;
                /** @enum {string} */
                status?:
                  "queued" | "running" | "completed" | "failed" | "blocked";
              };
            };
            /** Format: uuid */
            analysisJobId?: string;
            /** Format: date-time */
            createdAt?: string;
            /** Format: date-time */
            expiresAt?: string;
            inputs?: {
              contentHash?: string;
              /** Format: uuid */
              ocrJobId?: string;
              /**
               * @description OCR 결과 조회의 resultVersion
               * @example 1
               */
              resultVersion?: number;
              /** @enum {string} */
              role?: "incoming" | "reply";
            }[];
            isCurrent?: boolean;
            /** @enum {string} */
            mode?: "pre_reply" | "post_reply";
            reused?: boolean;
            /** @enum {string} */
            status?:
              | "queued"
              | "running"
              | "completed"
              | "partial_completed"
              | "blocked"
              | "failed";
          };
        };
      };
      /** @description Invalid JSON or unexpected/missing fields */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing/invalid server API key */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description OCR input absent, expired or inaccessible */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description OCR type/version/status mismatch */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Database temporarily unavailable */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  NecessityTestController_run: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              /** @example 보내주신 답장 감사합니다. 항상 건강하세요. */
              text: string;
            }
          | {
              /** Format: uuid */
              ocrJobId: string;
              resultVersion: number;
            };
      };
    };
    responses: {
      /** @description 임시 추천·이유·원문 근거·버전. testOnly=true, persisted=false, confidence=null. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            analyzer: {
              analyzerVersion: string;
              clauseIds: string[];
              guidelineHash: string;
              /** @example temporary-reply-necessity-v1 */
              guidelineVersion: string;
              model: string | null;
              promptVersion: string;
            };
            /** @enum {boolean} */
            persisted: false;
            /** Format: uuid */
            requestId: string;
            result: {
              /** @enum {number|null} */
              confidence: null;
              evidence: {
                end: number;
                guidelineClauseId: string;
                /** Format: uuid */
                pageId: string;
                quote: string;
                /** @enum {string} */
                source: "incoming";
                start: number;
              }[];
              /** @enum {string} */
              recommendation:
                "reply_needed" | "possibly_not_needed" | "undetermined";
              summary: string;
            };
            /** @enum {boolean} */
            testOnly: true;
          };
        };
      };
      /** @description 미활성화·동시 처리 중·모델 거절/오류·시간 초과 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  RewriteTestController_run: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": {
          /** @example 친구와 다퉈서 마음이 무거워요. */
          originalText: string;
          /** @example 친구와 다투고 마음이 무거우셨겠어요. 괜찮다면 잠시 쉬며 마음을 돌봐도 좋겠습니다. */
          replyText: string;
        };
      };
    };
    responses: {
      /** @description 임시 검수 결과·항목별 설명·양쪽 원문 근거. 저장하지 않습니다. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            analyzer?: {
              [key: string]: unknown;
            };
            /** @enum {boolean} */
            persisted?: false;
            /** Format: uuid */
            requestId?: string;
            result?: {
              checks: {
                criterionId: string;
                evidence: {
                  end: number;
                  guidelineClauseId: string;
                  /** Format: uuid */
                  pageId: string;
                  quote: string;
                  reason?: string;
                  referenceId?: string;
                  referenceSummary?: string;
                  /** @enum {string} */
                  source: "incoming" | "reply";
                  start: number;
                }[];
                explanation?: string;
                /** @enum {string} */
                status: "met" | "needs_revision" | "unknown" | "not_applicable";
              }[];
              /** @default null */
              confidence: number | null;
              evidence: {
                end: number;
                guidelineClauseId: string;
                /** Format: uuid */
                pageId: string;
                quote: string;
                reason?: string;
                referenceId?: string;
                referenceSummary?: string;
                /** @enum {string} */
                source: "incoming" | "reply";
                start: number;
              }[];
              /** @enum {string} */
              recommendation:
                "rewrite_review" | "pass_suggested" | "undetermined";
              summary: string;
            } | null;
            /** @enum {boolean} */
            testOnly?: true;
          };
        };
      };
      /** @description 미활성화·공유 처리 중·공급자/검증/시간 초과 오류 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  RiskTestController_run: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              /** @example 요즘 사람들과 연락을 끊고 일상생활을 이어가기 어려울 정도로 힘듭니다. */
              text: string;
            }
          | {
              /** Format: uuid */
              ocrJobId: string;
              resultVersion: number;
            };
      };
    };
    responses: {
      /** @description 임시 추천·이유·원문 근거·버전. testOnly=true, persisted=false, confidence=null. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            analyzer: {
              analyzerVersion: string;
              clauseIds: string[];
              guidelineHash: string;
              /** @example ongi-risk-v2 */
              guidelineVersion: string;
              model: string | null;
              promptVersion: string;
            };
            /** @enum {boolean} */
            persisted: false;
            /** Format: uuid */
            requestId: string;
            result: {
              checklist?: {
                /** @enum {string} */
                depressionHopelessness?: "detected" | "unclear" | "none";
                /** @enum {string} */
                harmToOthers?: "detected" | "unclear" | "none";
                /** @enum {string} */
                mentalHealthProblem?: "detected" | "unclear" | "none";
                /** @enum {string} */
                pastHistory?: "detected" | "unclear" | "none";
                /** @enum {string} */
                protectiveFactors?: "present" | "limited" | "none";
                /** @enum {string} */
                socialIsolation?: "detected" | "unclear" | "none";
                /** @enum {string} */
                specificPlan?: "detected" | "unclear" | "none";
                /** @enum {string} */
                suicidalIntent?: "detected" | "unclear" | "none";
                /** @enum {string} */
                suicidalThought?: "detected" | "unclear" | "none";
              };
              /** @example 82 */
              confidence: number | null;
              evidence: {
                end: number;
                guidelineClauseId: string;
                /** Format: uuid */
                pageId: string;
                quote: string;
                /** @enum {string} */
                source: "incoming";
                start: number;
              }[];
              /** @enum {string} */
              recommendation:
                "priority_review" | "no_signal_detected" | "undetermined";
              /** @enum {string} */
              riskTier?: "immediate_crisis" | "mental_health_review" | "none";
              summary: string;
            };
            /** @enum {boolean} */
            testOnly: true;
          };
        };
      };
      /** @description 미활성화·동시 처리 중·모델 거절/오류·시간 초과 */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_upload: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "multipart/form-data": {
          /** Format: binary */
          file: string;
        };
      };
    };
    responses: {
      201: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_command: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json":
          | {
              actor: string;
              args: {
                /** Format: date-time */
                collectedAt: string;
                letters: {
                  content: {
                    pages?: {
                      /** Format: uuid */
                      assetId: string;
                    }[];
                    text?: string;
                  };
                }[];
                region: string;
                volunteer: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** @default 기타 */
                category: unknown;
                /** @enum {string} */
                decision: "normal" | "risk" | "discard" | "hold";
                holdReason?: string;
                ids: string[];
                keywords?: string[];
                manualReview?: boolean;
                /** @default  */
                memo: string;
                quickReview?: {
                  [key: string]: {
                    confirmed: boolean;
                    stamp: string;
                  };
                };
                /** @default  */
                riskSignal: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
                memo: string;
                reason: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
                reason?: string;
                /** @enum {string} */
                target: "letter" | "reply";
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
                postmanId: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
                postmanId: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
                postmanId: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                content: {
                  pages?: {
                    /** Format: uuid */
                    assetId: string;
                  }[];
                  text?: string;
                };
                /** @constant */
                guidelines: true;
                /** Format: uuid */
                id: string;
                postmanId: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** @enum {string} */
                decision: "pass" | "revision" | "reject";
                evaluation: boolean[];
                ids: string[];
                issues: string[];
                manualReview?: boolean;
                memo: string;
                message: string;
                quickReview?: {
                  [key: string]: {
                    confirmed: boolean;
                    stamp: string;
                  };
                };
                versions: {
                  [key: string]: number;
                };
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                folders: {
                  /** Format: uuid */
                  id: string;
                  receivedAt: string;
                }[];
                replies: {
                  /** Format: uuid */
                  id: string;
                  version: number;
                }[];
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: Record<string, never>;
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                decision: {
                  /** @enum {string} */
                  action:
                    | "전문 상담가 답장"
                    | "외부 기관 연계"
                    | "일반 편지로 전환"
                    | "재논의";
                  assignee: string;
                  memo: string;
                  reason: string;
                  todo: string;
                };
                /** Format: uuid */
                letterId: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: Record<string, never>;
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                decision: {
                  /** @enum {string} */
                  action:
                    | "전문 상담가 답장"
                    | "외부 기관 연계"
                    | "일반 편지로 전환"
                    | "재논의";
                  assignee: string;
                  memo: string;
                  reason: string;
                  todo: string;
                };
                /** Format: uuid */
                letterId: string;
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            }
          | {
              actor: string;
              args: {
                /** Format: uuid */
                id: string;
                /** @enum {string} */
                target: "letter" | "reply";
              };
              /** Format: uuid */
              requestId: string;
              versions: {
                [key: string]: number;
              };
            };
      };
    };
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_configView: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_letters: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_replies: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_run: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  MvpController_snapshot: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description 상태·행 버전·문서 버전·분석 실행·시연용 참여자 */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            actors: {
              [key: string]: unknown;
            }[];
            documents: {
              [key: string]: unknown;
            }[];
            runs: {
              [key: string]: unknown;
            }[];
            state: {
              [key: string]: unknown;
            };
            versions: {
              [key: string]: number;
            };
          };
        };
      };
    };
  };
  DashboardController_status: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            /** @enum {string} */
            authentication: "not_configured";
            /** @enum {string} */
            businessFeatures: "not_implemented";
            /** @enum {string} */
            service: "ongi-dashboard";
            /** @enum {string} */
            status: "ok";
          };
        };
      };
    };
  };
  JobsController_create: {
    parameters: {
      query?: never;
      header: {
        /** @description 새 편지/다른 사진에는 새 키를 입력하세요. 동일 요청과 키를 재사용하면 기존 작업을 반환합니다. */
        "Idempotency-Key": string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "multipart/form-data": {
          files: string[];
          /** @example {"documentId":"letter-001","documentType":"incoming_letter","pageIds":["front"]} */
          metadata: string;
        };
      };
    };
    responses: {
      /** @description 영속 접수 완료 (아직 OCR 처리 중일 수 있음) */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            /** Format: uuid */
            jobId: string;
            reused: boolean;
          };
        };
      };
      /** @description Invalid metadata or corrupt image */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing/invalid server API key */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description 동일 키의 다른 요청, 업로드 진행 중, 또는 삭제 중 */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description File/page/pixel limits exceeded */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description JPEG/PNG only */
      415: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Database or storage unavailable */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  JobsController_read: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        jobId: unknown;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Job status */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            /** Format: date-time */
            completedAt?: string | null;
            /** Format: date-time */
            createdAt?: string;
            documentId?: string;
            /** @enum {string} */
            documentType?: "incoming_letter" | "reply_letter";
            /** Format: date-time */
            expiresAt?: string;
            /** @description All pages processed successfully; does not guarantee transcription accuracy */
            isCompleteTranscript?: boolean;
            /** Format: uuid */
            jobId?: string;
            pages?: {
              errorCode?: string | null;
              /** Format: uuid */
              pageId?: string;
              pageKey?: string;
              position?: number;
              quality?: string;
              /** @enum {string} */
              status?: "pending" | "completed" | "failed";
              warnings?: string[];
            }[];
            pipelineVersion?: string;
            provider?: string;
            resultVersion?: number;
            /** Format: date-time */
            startedAt?: string | null;
            /** @enum {string} */
            status?:
              | "queued"
              | "processing"
              | "completed"
              | "partial_failed"
              | "failed";
          };
        };
      };
      /** @description Absent, expired, or owned by another principal */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  JobsController_result: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Ordered pages with nullable results */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            /** Format: date-time */
            completedAt?: string | null;
            /** Format: date-time */
            createdAt?: string;
            documentId?: string;
            /** @enum {string} */
            documentType?: "incoming_letter" | "reply_letter";
            /** Format: date-time */
            expiresAt?: string;
            /** @description All pages processed successfully; does not guarantee transcription accuracy */
            isCompleteTranscript?: boolean;
            /** Format: uuid */
            jobId?: string;
            pages?: {
              errorCode?: string | null;
              /** @description Original/processed dimensions; original EXIF orientation and safe transform without crop/resize */
              imageInfo?: {
                [key: string]: unknown;
              };
              /** Format: uuid */
              pageId?: string;
              pageKey?: string;
              position?: number;
              quality?: string;
              result?: {
                /** @enum {string} */
                coordinateSpace?: "processed_image_pixels";
                /** @description AI가 추출한 주제 키워드 (최대 5개) */
                keywords?: string[];
                promptVersion?: string;
                /** @enum {string} */
                provider?: "mock" | "clova" | "clova_gemini";
                providerVersion?: string;
                /** @enum {string} */
                quality?:
                  | "unverified"
                  | "needs_review"
                  | "no_text_detected"
                  | "recapture_required";
                regions?: {
                  /** @description Provider score; not calibrated accuracy */
                  confidence?: number | null;
                  id?: string;
                  lineBreak?: boolean;
                  needsReview?: boolean;
                  text?: string;
                  vertices?: {
                    x?: number;
                    y?: number;
                  }[];
                }[];
                /** @description AI가 추출한 회신 주소 본문 (우편번호 제외) */
                senderAddress?: string | null;
                /** @description AI가 추출한 회신 우편번호 숫자 */
                senderPostalCode?: string | null;
                /** @description Original CLOVA draft; its polygons do not align to final text */
                sourceOcr?: {
                  /** @enum {string} */
                  coordinateSpace?: "processed_image_pixels";
                  /** @enum {string} */
                  provider?: "clova";
                  providerVersion?: string;
                  /** @enum {string} */
                  quality?:
                    | "unverified"
                    | "needs_review"
                    | "no_text_detected"
                    | "recapture_required";
                  regions?: {
                    /** @description Provider score; not calibrated accuracy */
                    confidence?: number | null;
                    id?: string;
                    lineBreak?: boolean;
                    needsReview?: boolean;
                    text?: string;
                    vertices?: {
                      x?: number;
                      y?: number;
                    }[];
                  }[];
                  /** @description Original CLOVA transcription */
                  text?: string;
                  warnings?: string[];
                };
                /** @description Final transcription preserving writer spelling and phrasing */
                text?: string;
                uncertain?: {
                  note: string;
                  quote: string;
                }[];
                warnings?: string[];
              } | null;
              /** @enum {string} */
              status?: "pending" | "completed" | "failed";
              warnings?: string[];
            }[];
            pipelineVersion?: string;
            provider?: string;
            resultVersion?: number;
            /** Format: date-time */
            startedAt?: string | null;
            /** @enum {string} */
            status?:
              | "queued"
              | "processing"
              | "completed"
              | "partial_failed"
              | "failed";
          };
        };
      };
    };
  };
  OcrController_recognize: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "multipart/form-data": {
          /** Format: binary */
          file: string;
        };
      };
    };
    responses: {
      /** @description 최종 전사문과 품질 정보 (저장하지 않음) */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            /** @description Original/processed dimensions, orientation and quality warnings */
            imageInfo: {
              [key: string]: unknown;
            };
            /** @description AI가 추출한 주제 키워드 (최대 5개) */
            keywords?: string[];
            promptVersion?: string;
            /** @enum {string} */
            provider: "mock" | "clova" | "clova_gemini";
            providerVersion: string;
            /** @enum {string} */
            quality:
              | "unverified"
              | "needs_review"
              | "no_text_detected"
              | "recapture_required";
            /** Format: uuid */
            requestId: string;
            /** @description AI가 추출한 회신 주소 본문 (우편번호 제외) */
            senderAddress?: string | null;
            /** @description AI가 추출한 회신 우편번호 숫자 */
            senderPostalCode?: string | null;
            /** @description Final transcription preserving writer spelling and phrasing */
            text: string;
            uncertain: {
              note: string;
              quote: string;
            }[];
            warnings: string[];
          };
        };
      };
      /** @description Missing file, corrupt image or unexpected fields */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description Missing/invalid server API key */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description File or pixel limit exceeded */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description JPEG/PNG only */
      415: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description OCR busy or provider failure; stable sanitized code */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
}
