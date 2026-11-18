import { useEffect, useState } from "react";
import type { Page } from "../../features/prototype/model";
import { Button, Tabs } from "./Primitives";
import { EvidenceText } from "./EvidenceText";
import type { EvidencePosition } from "./EvidenceText";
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
}) {
  const [tab, setTab] = useState<ViewerTab>(
    initialTab ?? (pages.some((p) => p.src) ? "image" : "text"),
  );
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const documentKey = pages.map((p) => p.id).join("|");
  useEffect(() => {
    setPage(0);
    setTab(initialTab ?? (pages.some((p) => p.src) ? "image" : "text"));
    setZoom(100);
    setRotation(0);
  }, [documentKey]);
  const active = tab === "original" && original ? original.pages : pages;
  const index = Math.min(page, active.length - 1);
  return (
    <div className="document-viewer">
      <Tabs
        value={tab}
        onChange={(v) => {
          setTab(v as ViewerTab);
          setPage(0);
        }}
        items={[
          { id: "image", label: title },
          ...(original
            ? [
                { id: "original", label: "원 고민 편지" },
                { id: "original-text", label: "원 고민 텍스트" },
              ]
            : []),
          ...(!unreadable ? [{ id: "text", label: "텍스트" }] : []),
        ]}
      />
      {unreadable && (
        <p className="notice">
          판독 불가 · 가상 OCR 텍스트를 사용할 수 없어요. 사본을 직접 확인해
          주세요.
        </p>
      )}
      {tab === "text" || tab === "original-text" ? (
        <EvidenceText
          positions={
            tab === "original-text" ? original?.positions : evidencePositions
          }
          text={tab === "original-text" ? (original?.text ?? "") : text}
          evidence={tab === "original-text" ? original?.evidence : evidence}
        />
      ) : (
        <>
          <div className="row wrap viewer-tools">
            <Button disabled={index <= 0} onClick={() => setPage(index - 1)}>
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
