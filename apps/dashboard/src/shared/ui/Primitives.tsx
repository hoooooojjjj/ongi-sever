import { useEffect, useId, useRef } from "react";
import type {
  ButtonHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
export function Button({
  variant = "secondary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  return (
    <button
      type="button"
      className={`button ${variant} ${className}`}
      {...props}
    />
  );
}
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card ${className}`}>{children}</section>;
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "warning" | "success" | "danger";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Select({
  label,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <Field label={label}>
      <select {...props}>{children}</select>
    </Field>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}
export function TaskFeedback({
  busy,
  error,
  message,
}: {
  busy: boolean;
  error: string;
  message: string;
}) {
  return (
    <>
      {busy && (
        <p className="notice" role="status">
          처리 중… 잠시만 기다려 주세요.
        </p>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}
    </>
  );
}
export function Tabs({
  items,
  value,
  onChange,
}: {
  items: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="tabs" role="group" aria-label="목록 구분">
      {items.map((i) => (
        <button
          key={i.id}
          aria-pressed={i.id === value}
          onClick={() => onChange(i.id)}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  className,
  closeIcon,
  showHeader = true,
  focusDialog = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
  closeIcon?: string;
  showHeader?: boolean;
  focusDialog?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.showModal();
    if (focusDialog) ref.current?.focus();
    return () => {
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={className}
      tabIndex={focusDialog ? -1 : undefined}
      aria-labelledby={showHeader ? id : undefined}
      aria-label={showHeader ? undefined : title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal">
        {showHeader && (
          <header className="row between">
            <h2 id={id}>{title}</h2>
            <Button aria-label="닫기" onClick={onClose}>
              {closeIcon ? <img src={closeIcon} alt="" /> : "×"}
            </Button>
          </header>
        )}
        {children}
      </div>
    </dialog>
  );
}
export function Stats({
  items,
}: {
  items: {
    label: string;
    value: number;
    unit?: string;
    accent?: boolean;
    onClick?: () => void;
  }[];
}) {
  return (
    <div className="stats">
      {items.map((i) => (
        <button
          className={`stat ${i.accent ? "accent" : ""}`}
          key={i.label}
          onClick={i.onClick}
          disabled={!i.onClick}
        >
          <span>{i.label}</span>
          <strong>
            {i.value}
            <small>{i.unit ?? "통"}</small>
          </strong>
        </button>
      ))}
    </div>
  );
}
export function dateLabel(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}
