import { useEffect, useRef, useState } from "react";
import type { Page } from "../../features/prototype/model";
import { Button, Tabs } from "./Primitives";
import { EvidenceText } from "./EvidenceText";
import type { EvidenceNote, EvidencePosition } from "./EvidenceText";
import zoomIcon from "../../assets/icons/figma-w05-zoom.svg";
type ViewerTab = "image" | "text" | "original" | "original-text";

export function DocumentViewer({
  pages,
  text,
  evidence = [],
  unreadable = false,
  title = "원본 사본",
  original,
  initialTab,
  showEvidenceList = true,
  evidencePositions,
  numberedEvidence = false,
  analysisNotes = [],
  evidenceNotes = {},
  focusEvidence,
  textFirst = false,
  originalAsAction = false,
  compactTools = false,
}: {
  pages: Page[];
  text: string;
  evidence?: string[];
  unreadable?: boolean;
  title?: string;
  original?: {
    pages: Page[];
    text: string;
    evidence?: string[];
    positions?: EvidencePosition[];
  };
  initialTab?: "image" | "text";
  showEvidenceList?: boolean;
  evidencePositions?: EvidencePosition[];
  numberedEvidence?: boolean;
  analysisNotes?: string[];
  evidenceNotes?: Record<string, string | EvidenceNote | EvidenceNote[]>;
  focusEvidence?: { quote: string; nonce: number };
  textFirst?: boolean;
  originalAsAction?: boolean;
  compactTools?: boolean;
}) {
  const [tab, setTab] = useState<ViewerTab>(
    initialTab ?? (pages.some((p) => p.src) ? "image" : "text"),
  );
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const userSelectedTab = useRef(false);
  const viewerRef = useRef<HTMLDivElement>(null);
  const focusedEvidenceNonce = useRef<number | undefined>(undefined);
  const documentKey = pages.map((p) => p.id).join("|");
  useEffect(() => {
    userSelectedTab.current = false;
    setPage(0);
    setTab(initialTab ?? (pages.some((p) => p.src) ? "image" : "text"));
    setZoom(100);
    setRotation(0);
  }, [documentKey]);
  useEffect(() => {
    if (!userSelectedTab.current && initialTab) {
      setTab(initialTab);
    }
  }, [initialTab, unreadable]);
  useEffect(() => {
    if (!focusEvidence || focusedEvidenceNonce.current === focusEvidence.nonce)
      return;
    if (tab !== "text") {
      setTab("text");
      return;
    }
    const frame = requestAnimationFrame(() => {
      const match = Array.from(
        viewerRef.current?.querySelectorAll("mark.evidence-highlight") ?? [],
      ).find((item) => item.textContent === focusEvidence.quote);
      match?.scrollIntoView({ behavior: "smooth", block: "center" });
      focusedEvidenceNonce.current = focusEvidence.nonce;
    });
    return () => cancelAnimationFrame(frame);
  }, [focusEvidence, tab]);
  const active = tab === "original" && original ? original.pages : pages;
  const index = Math.min(page, active.length - 1);
  const showingOriginal = tab === "original" || tab === "original-text";
  return (
    <div className="document-viewer" ref={viewerRef}>
      <div className="document-viewer-header">
        <Tabs
          value={tab}
          onChange={(v) => {
            userSelectedTab.current = true;
            setTab(v as ViewerTab);
            setPage(0);
          }}
          items={
            originalAsAction && original && showingOriginal
              ? [
                  { id: "original", label: "원 고민 편지" },
                  { id: "original-text", label: "원 고민 텍스트" },
                ]
              : [
                  ...(textFirst && !unreadable
                    ? [{ id: "text", label: "텍스트" }]
                    : []),
                  { id: "image", label: title },
                  ...(original && !originalAsAction
                    ? [
                        { id: "original", label: "원 고민 편지" },
                        { id: "original-text", label: "원 고민 텍스트" },
                      ]
                    : []),
                  ...(!textFirst && !unreadable
                    ? [{ id: "text", label: "텍스트" }]
                    : []),
                ]
          }
        />
        {originalAsAction && original && (
          <Button
            className="viewer-original-action"
            onClick={() => {
              setTab(
                showingOriginal ? (unreadable ? "image" : "text") : "original",
              );
              setPage(0);
            }}
          >
            {showingOriginal ? "답장으로 돌아가기" : "원 고민 편지 보기"}
          </Button>
        )}
      </div>
      {unreadable && (
        <span className="document-ocr-disabled">텍스트 (OCR) · 인식 실패</span>
      )}
      {unreadable && !text && (
        <p className="notice">
          판독 불가 · OCR 텍스트를 사용할 수 없어요. 사본을 직접 확인해 주세요.
        </p>
      )}
      {tab === "text" || tab === "original-text" ? (
        <div className="document-text-content">
          <EvidenceText
            positions={
              tab === "original-text" ? original?.positions : evidencePositions
            }
            text={tab === "original-text" ? (original?.text ?? "") : text}
            evidence={tab === "original-text" ? original?.evidence : evidence}
            numberedEvidence={
              numberedEvidence && (tab === "text" || tab === "original-text")
            }
            analysisNotes={tab === "text" ? analysisNotes : []}
            evidenceNotes={tab === "text" ? evidenceNotes : {}}
          />
        </div>
      ) : (
        <>
          <div
            className={`row wrap viewer-tools ${compactTools ? "viewer-tools-compact" : ""}`}
          >
            {!compactTools ? (
              <>
                <Button
                  disabled={index <= 0}
                  onClick={() => setPage(index - 1)}
                >
                  이전 장
                </Button>
                <span>
                  {index + 1} / {active.length}장
                </span>
                <Button
                  disabled={index >= active.length - 1}
                  onClick={() => setPage(index + 1)}
                >
                  다음 장
                </Button>
                <Button
                  aria-label="확대"
                  disabled={zoom >= 200}
                  onClick={() => setZoom(zoom + 25)}
                >
                  ＋
                </Button>
                <Button
                  aria-label="축소"
                  disabled={zoom <= 50}
                  onClick={() => setZoom(zoom - 25)}
                >
                  －
                </Button>
                <span>{zoom}%</span>
                <Button onClick={() => setRotation((rotation + 90) % 360)}>
                  회전
                </Button>
              </>
            ) : (
              <>
                {active.length > 1 && (
                  <>
                    <Button
                      disabled={index <= 0}
                      onClick={() => setPage(index - 1)}
                    >
                      이전 장
                    </Button>
                    <span>
                      {index + 1} / {active.length}장
                    </span>
                    <Button
                      disabled={index >= active.length - 1}
                      onClick={() => setPage(index + 1)}
                    >
                      다음 장
                    </Button>
                  </>
                )}
                <Button
                  aria-label="확대"
                  disabled={zoom >= 200}
                  onClick={() => setZoom(zoom + 25)}
                >
                  <img src={zoomIcon} alt="" />
                </Button>
                {zoom > 100 && (
                  <Button aria-label="축소" onClick={() => setZoom(zoom - 25)}>
                    －
                  </Button>
                )}
                <span>{zoom}%</span>
                <Button onClick={() => setRotation((rotation + 90) % 360)}>
                  회전
                </Button>
                <span className="viewer-download-unavailable">
                  원본 다운로드 불가
                </span>
              </>
            )}
          </div>
          <div className="document-canvas">
            <img
              src={active[index]?.src || undefined}
              alt={`${tab === "original" ? "원 고민 편지" : title} ${index + 1}장`}
              style={{ width: `${zoom}%`, transform: `rotate(${rotation}deg)` }}
            />
          </div>
        </>
      )}
      {showEvidenceList && evidence.length > 0 && (
        <div className="evidence">
          <strong>근거 문장</strong>
          {evidence.map((e, index) => (
            <button key={`${index}:${e}`} onClick={() => setTab("text")}>
              “{e}” → 텍스트에서 확인
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
