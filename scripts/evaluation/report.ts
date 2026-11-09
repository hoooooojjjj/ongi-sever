import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ServiceError } from "../../apps/api/src/platform/common/service-error";
import { State, Manifest, Sample, rowKey, atomicJson } from "./core";
import {
  mean,
  measure,
  correctionEffects,
  summary,
  normalize,
} from "./metrics";
const escape = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const pct = (n: number | null) =>
  n === null ? "N/A" : (n * 100).toFixed(2) + "%";
export function pairedBootstrap(values: number[], iterations = 2000) {
  if (values.length < 2) return null;
  let seed = 20261031;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const draws = Array.from({ length: iterations }, () =>
    mean(values.map(() => values[Math.floor(random() * values.length)]))!,
  ).sort((a, b) => a - b);
  return {
    low: draws[Math.floor(iterations * 0.025)],
    high: draws[Math.floor(iterations * 0.975)],
    method:
      "Paired photo-level percentile bootstrap; fixed seed; exploratory with a small dataset, not generalization proof.",
  };
}
export function buildReport(m: Manifest, samples: Sample[], state: State) {
  if (samples.some((s) => s.reference.includes("[판독불가]")))
    throw new ServiceError("EVAL_REFERENCE_UNRESOLVED");
  if (samples.some((s) => !s.referenceReviewed || !normalize(s.reference)))
    throw new ServiceError("EVAL_REFERENCES_NOT_REVIEWED");
  if (samples.some((s) => state.imageHashes[s.id] !== s.imageHash))
    throw new ServiceError("EVAL_IMAGE_CHANGED");
  if (
    samples.length !== Object.keys(state.imageHashes).length ||
    m.model !== state.model ||
    m.repeats !== state.repeats
  )
    throw new ServiceError("EVAL_REPORT_CONFIGURATION_CHANGED");
  const details = samples
    .flatMap((sample) =>
      Array.from({ length: m.repeats }, (_, r) =>
        ["gemini_only", "clova_gemini"].map((mode) => {
          const task = {
              sampleId: sample.id,
              repeat: r + 1,
              mode: mode as "gemini_only" | "clova_gemini",
            },
            row = state.rows[rowKey(task)];
          const text = row?.status === "ok" ? (row.text ?? "") : "";
          const baseline = state.baselines[sample.id];
          return {
            ...task,
            status: row?.status ?? "pending",
            errorCode: row?.errorCode ?? null,
            metrics: measure(sample.reference, text),
            correctionEffects:
              task.mode === "clova_gemini" &&
              row?.status === "ok" &&
              baseline?.status === "ok"
                ? correctionEffects(
                    sample.reference,
                    baseline.result.text,
                    text,
                  )
                : null,
            latencyMs: row?.status === "ok" ? row.latencyMs : null,
            uncertainCount: row?.uncertain?.length ?? null,
          };
        }),
      ),
    )
    .flat();
  const baselines = samples.map((s) => {
    const b = state.baselines[s.id];
    return {
      sampleId: s.id,
      status: b?.status ?? "pending",
      metrics: measure(s.reference, b?.status === "ok" ? b.result.text : ""),
    };
  });
  const modes = ["gemini_only", "clova_gemini"] as const;
  const byMode = Object.fromEntries(
    modes.map((mode) => {
      const all = details.filter((x) => x.mode === mode);
      return [
        mode,
        {
          planned: all.length,
          succeeded: all.filter((x) => x.status === "ok").length,
          failedOrPending: all.filter((x) => x.status !== "ok").length,
          primary: summary(all.map((x) => x.metrics)),
          successfulOnly: summary(
            all.filter((x) => x.status === "ok").map((x) => x.metrics),
          ),
          meanSuccessfulLatencyMs: mean(
            all.flatMap((x) => (x.latencyMs === null ? [] : [x.latencyMs])),
          ),
        },
      ];
    }),
  );
  const byPhoto = samples.map((s) => {
    const conditions = Object.fromEntries(
      modes.map((mode) => {
        const rs = details.filter(
          (x) => x.sampleId === s.id && x.mode === mode,
        );
        const rates = rs.map((x) => x.metrics.cerNoWhitespace.rate!);
        const avg = mean(rates)!;
        return [
          mode,
          {
            meanCER: avg,
            minCER: Math.min(...rates),
            maxCER: Math.max(...rates),
            standardDeviation:
              rates.length > 1
                ? Math.sqrt(
                    rates.reduce((n, x) => n + (x - avg) ** 2, 0) /
                      (rates.length - 1),
                  )
                : 0,
            succeeded: rs.filter((x) => x.status === "ok").length,
          },
        ];
      }),
    ) as Record<
      (typeof modes)[number],
      {
        meanCER: number;
        minCER: number;
        maxCER: number;
        standardDeviation: number;
        succeeded: number;
      }
    >;
    return {
      sampleId: s.id,
      ...conditions,
      pairedDeltaCER:
        conditions.clova_gemini.meanCER - conditions.gemini_only.meanCER,
    };
  });
  const attempts = state.attempts;
  const gemini = attempts.filter((x) => x.provider === "gemini");
  const tokenSum = (
    key: "promptTokens" | "outputTokens" | "thoughtTokens" | "totalTokens",
  ) => gemini.reduce((n, a) => n + (a.usage?.[key] ?? 0), 0);
  return {
    datasetVersion: m.datasetVersion,
    model: state.model,
    promptVersion: state.promptVersion,
    runComplete: state.complete,
    accuracyEvaluation:
      "human-reviewed references required; no live external validation implied",
    metricsPolicy: {
      unicode: "NFC code points; punctuation retained",
      scope:
        "Handwritten text including handwritten titles/dates/signatures; printed decorations/currency/app UI and heart drawings excluded",
      clovaBaselineCaveat:
        "Raw unfiltered OCR includes printed text/UI; auxiliary metric, not a like-for-like handwriting-only provider accuracy score",
      primary:
        "CER without whitespace; all planned outputs, including failures/pending as empty predictions",
      secondary:
        "whitespace-collapsed CER and whitespace-tokenized WER; successful-only scores also reported",
      repeats: "Same photo is the independent unit; no best-of-three selection",
      referenceHashes: Object.fromEntries(
        samples.map((s) => [s.id, s.referenceHash]),
      ),
      referencesChangedSinceRun: samples.some(
        (s) => state.referenceHashesAtRun[s.id] !== s.referenceHash,
      ),
    },
    baseline: {
      planned: samples.length,
      succeeded: baselines.filter((b) => b.status === "ok").length,
      metrics: summary(baselines.map((b) => b.metrics)),
    },
    byMode,
    byPhoto,
    pairedComparison: {
      meanDeltaCER: mean(byPhoto.map((x) => x.pairedDeltaCER)),
      interpretation:
        "Negative delta favors CLOVA + Gemini; positive favors Gemini only",
      exploratory95PercentInterval: pairedBootstrap(
        byPhoto.map((x) => x.pairedDeltaCER),
      ),
      photosFavoringCombined: byPhoto.filter((x) => x.pairedDeltaCER < 0)
        .length,
      photosFavoringOnly: byPhoto.filter((x) => x.pairedDeltaCER > 0).length,
      ties: byPhoto.filter((x) => x.pairedDeltaCER === 0).length,
    },
    usage: {
      networkAttempts: attempts.length,
      geminiAttempts: gemini.length,
      clovaAttempts: attempts.filter((x) => x.provider === "clova").length,
      reportedPromptTokens: tokenSum("promptTokens"),
      reportedOutputTokens: tokenSum("outputTokens"),
      reportedThoughtTokens: tokenSum("thoughtTokens"),
      reportedTotalTokens: tokenSum("totalTokens"),
      geminiAttemptsWithoutTotalUsage: gemini.filter(
        (a) => a.usage?.totalTokens == null,
      ).length,
      billingNote:
        "Token totals include reported usage from failed/truncated attempts. Missing usage, interrupted responses and provider accounting prevent exact invoice estimation. CLOVA has separate billing.",
    },
    details,
  };
}
export async function writeReport(
  dir: string,
  m: Manifest,
  samples: Sample[],
  state: State,
) {
  const report = buildReport(m, samples, state);
  await atomicJson(join(dir, "metrics.json"), report);
  const lines = [
    "# Gemini OCR 비교 — 소규모 파일럿",
    `모델: ${state.model} / 사진 ${samples.length}장 / 조건별 ${m.repeats}회`,
    `\n주 지표는 공백 제외 CER입니다. 낮을수록 좋으며, 실패·미실행 출력은 빈 전사로 포함합니다.`,
    "\n| 조건 | 성공 / 계획 | 사진·반복 평균 CER | 전체 문자 기준 CER |",
    "| --- | --- | --- | --- |",
    `| CLOVA 원시초안(보조) | ${report.baseline.succeeded}/${report.baseline.planned} | ${pct(report.baseline.metrics.cerNoWhitespace.macro)} | ${pct(report.baseline.metrics.cerNoWhitespace.micro)} |`,
    ...(["gemini_only", "clova_gemini"] as const).map(
      (mode) =>
        `| ${mode} | ${report.byMode[mode].succeeded}/${report.byMode[mode].planned} | ${pct(report.byMode[mode].primary.cerNoWhitespace.macro)} | ${pct(report.byMode[mode].primary.cerNoWhitespace.micro)} |`,
    ),
    "\n| 사진 | Gemini 단독 평균 CER | 결합 평균 CER | 결합 − 단독 |",
    "| --- | --- | --- | --- |",
    ...report.byPhoto.map(
      (p) =>
        `| ${p.sampleId} | ${pct(p.gemini_only.meanCER)} | ${pct(p.clova_gemini.meanCER)} | ${pct(p.pairedDeltaCER)} |`,
    ),
    `\n사진별 paired 평균 차이: ${pct(report.pairedComparison.meanDeltaCER)} (음수면 결합이 유리).`,
    `\n소표본·동일 필체·공개 편지의 학습 중복 가능성이 있어 일반 성능으로 해석하지 않습니다. 세 번 중 가장 좋은 결과만 고르지 않습니다.`,
    `\n상세 반복 점수·오류 종류·정답 대비 악화/복구 글자 수·토큰 사용량: metrics.json. 원문 대조: review.html.`,
    "\nCLOVA 원시초안은 인쇄문·앱 UI를 제거하지 않은 보조 지표입니다. 두 Gemini 조건은 손글씨 범위를 동일하게 적용합니다.",
    "\n수동 검토 항목: 이름·숫자·부정 표현 변화, 문장 누락·추가, 실제 오탈자 임의 수정, 인쇄문 혼입, 판독불가 표기, 수정에 걸린 시간.",
    "\n비용은 공급자 콘솔 청구 내역으로 확인하세요. 실패한 호출의 사용량이 누락될 수 있어 토큰 합계로 청구액을 확정하지 않습니다.",
  ];
  await writeFile(join(dir, "summary.md"), lines.join("\n") + "\n", {
    mode: 0o600,
  });
  const sections = samples
    .map((s) => {
      const baseline = state.baselines[s.id];
      return `<section><h2>${escape(s.id)}</h2><img alt="평가 이미지" src="data:image/png;base64,${s.image.toString("base64")}"/><div class="columns"><article><h3>사람이 확인한 정답</h3><pre>${escape(s.reference)}</pre></article><article><h3>CLOVA 초안</h3><pre>${escape(baseline?.status === "ok" ? baseline.result.text : "실패 / 미완료")}</pre></article></div>${Array.from(
        { length: m.repeats },
        (_, r) =>
          `<h3>반복 ${r + 1}</h3><div class="columns">${(
            ["gemini_only", "clova_gemini"] as const
          )
            .map((mode) => {
              const row =
                state.rows[rowKey({ sampleId: s.id, mode, repeat: r + 1 })];
              return `<article><h4>${mode}</h4><pre>${escape(row?.status === "ok" ? (row.text ?? "") : (row?.errorCode ?? "미실행"))}</pre><p>불확실 구간: ${escape(JSON.stringify(row?.uncertain ?? []))}</p></article>`;
            })
            .join("")}</div>`,
      ).join("")}</section>`;
    })
    .join("");
  await writeFile(
    join(dir, "review.html"),
    `<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>OCR 비교 검토</title><style>body{font:16px/1.7 sans-serif;max-width:1400px;margin:32px auto;padding:20px}section{border-top:2px solid #aaa;margin:32px 0}img{max-width:100%;max-height:650px}.columns{display:grid;grid-template-columns:1fr 1fr;gap:24px}article{border:1px solid #ddd;padding:16px;min-width:0}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}p{overflow-wrap:anywhere}@media(max-width:700px){.columns{grid-template-columns:1fr}}</style><h1>OCR 원문 대조</h1><p>사람의 최종 확인 전 전사문입니다. 이름·숫자·부정 표현과 누락·추가를 확인하세요.</p>${sections}</html>`,
    { mode: 0o600 },
  );
  return report;
}

export async function writeReferenceReview(
  path: string,
  m: Manifest,
  samples: Sample[],
) {
  const html = samples
    .map((s) => {
      const entry = m.samples.find((x) => x.id === s.id)!;
      return `<section><h2>${escape(s.id)} — ${s.referenceReviewed ? "확인됨" : "검토 전 초안"}</h2><p>${escape(entry.notes)}</p><div class="columns"><img alt="${escape(s.id)}" src="data:image/png;base64,${s.image.toString("base64")}"/><article><h3>정답 파일: ${escape(entry.reference)}</h3><pre>${escape(s.reference || "(아직 작성하지 않음)")}</pre></article></div></section>`;
    })
    .join("");
  await writeFile(
    path,
    `<!doctype html><html lang="ko"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><title>정답 전사 초안 검토</title><style>body{font:16px/1.7 sans-serif;max-width:1400px;margin:30px auto;padding:20px}.columns{display:grid;grid-template-columns:1fr 1fr;gap:24px}img{max-width:100%}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}section{border-top:2px solid #ccc;margin:24px 0}article{min-width:0}@media(max-width:700px){.columns{grid-template-columns:1fr}}</style><h1>정답 전사 초안 검토</h1><p>AI가 이미지에서 읽은 초안은 정답이 아닙니다. 손글씨 본문·수기 제목·날짜·서명만 평가합니다. 실제 오탈자를 보존하고 [판독불가] 구간을 확인하세요. 그림·하트·인쇄문·앱 UI는 제외합니다. 확인 후 references/*.txt와 manifest의 referenceReviewed를 수정하세요.</p>${html}</html>`,
    { mode: 0o600 },
  );
}
