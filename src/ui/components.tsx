import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type ComponentProps,
} from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Flag,
  Inbox,
  LoaderCircle,
  X,
  type LucideIcon,
} from "lucide-react";
import { digits } from "../domain/time";
type Children = { children: ReactNode };
type NativeButton = ComponentProps<"button">;
export function Button({
  variant = "bordered",
  className = "",
  ...props
}: NativeButton & {
  variant?: "primary" | "bordered" | "icon" | "plain" | "tint" | "solid";
}) {
  return (
    <button className={variant + " " + className} type="button" {...props} />
  );
}
export function Input(props: ComponentProps<"input">) {
  return <input {...props} />;
}
export function Select(props: ComponentProps<"select">) {
  return <select {...props} />;
}
export function Checkbox(props: ComponentProps<"input">) {
  return <Input {...props} type="checkbox" />;
}
export function Switch({
  children,
  ...props
}: Children & ComponentProps<"input">) {
  return (
    <label className="switch">
      <Checkbox {...props} role="switch" />
      {children}
    </label>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: Children & { tone?: "neutral" | "accent" | "warn" | "success" }) {
  return <span className={"badge " + tone}>{children}</span>;
}
export function Priority({ value }: { value: string }) {
  return (
    <span className={"priority " + value}>
      <Flag aria-hidden="true" />
      {value}
    </span>
  );
}
export function Progress({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  if (max <= 0) return null;
  return <progress value={Math.min(value, max)} max={max} aria-label={label} />;
}
export function Metric({
  label,
  icon: Icon,
  value,
  children,
}: {
  label: string;
  icon: LucideIcon;
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="metric">
      <div className="metric-label">
        <Icon />
        {label}
      </div>
      <strong>{value}</strong>
      <div className="caption">{children}</div>
    </div>
  );
}
export function Chart({ label, children }: Children & { label: string }) {
  return (
    <figure className="chart" aria-label={label}>
      {children}
    </figure>
  );
}
export function Countdown({ left, total }: { left: number; total: number }) {
  const remaining = total ? Math.max(0, left) / total : 0;
  return (
    <div className={"dial " + (left < 0 ? "warn" : "")}>
      <svg viewBox="0 0 220 220" aria-hidden="true">
        {Array.from({ length: 80 }, (_, i) => (
          <line
            key={i}
            transform={"rotate(" + i * 4.5 + " 110 110)"}
            x1="110"
            x2="110"
            y1="4"
            y2={i % 5 === 0 ? "20" : "15"}
            stroke={
              left < 0 || i < remaining * 80 ? "currentColor" : "var(--track)"
            }
            strokeWidth={i % 5 === 0 ? 3.5 : 2.5}
            strokeLinecap="round"
          />
        ))}
      </svg>
      <strong role="timer" className={Math.abs(left) >= 3600 ? "long" : ""}>
        {left < 0 ? "+" : ""}
        {digits(left)}
      </strong>
      <small>{left < 0 ? "OVERTIME" : "REMAINING"}</small>
    </div>
  );
}
export function EmptyState({ children }: Children) {
  return (
    <div className="empty">
      <Inbox />
      {children}
    </div>
  );
}
export function Loading() {
  return (
    <div role="status" className="empty">
      <LoaderCircle />
      Opening KiranOS…
    </div>
  );
}
export function ErrorState({
  children,
  dismiss,
}: Children & { dismiss?: () => void }) {
  return (
    <div role="alert" className="errorMsg">
      <AlertCircle />
      {children}
      {dismiss && (
        <Button variant="icon" aria-label="Dismiss" onClick={dismiss}>
          <X />
        </Button>
      )}
    </div>
  );
}
export function Notification({
  children,
  toast = false,
}: Children & { toast?: boolean }) {
  return (
    <div className={toast ? "toast" : "notice"} role="status">
      {toast && <CheckCircle2 />}
      {children}
    </div>
  );
}
type ModalProps = Children & { title: string; close: () => void };
export function Dialog({
  title,
  children,
  close,
  drawer = false,
}: ModalProps & { drawer?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      if (previous instanceof HTMLElement)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={drawer ? "drawer" : ""}
      aria-label={title}
      onCancel={close}
    >
      <div className="heading dialogHead">
        <h2>{title}</h2>
        <Button variant="icon" aria-label="Close" onClick={close}>
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export function Drawer(props: ModalProps) {
  return <Dialog {...props} drawer />;
}
export function Tabs({
  label,
  items,
}: {
  label: string;
  items: { name: string; content: ReactNode }[];
}) {
  const [index, set] = useState(0),
    id = useId();
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label}>
        {items.map(({ name }, i) => (
          <button
            key={name}
            id={id + i}
            role="tab"
            aria-controls={id + "panel" + i}
            tabIndex={i === index ? 0 : -1}
            aria-selected={index === i}
            onClick={() => set(i)}
            onKeyDown={(e) => {
              const to = (
                {
                  ArrowRight: (i + 1) % items.length,
                  ArrowLeft: (i + items.length - 1) % items.length,
                  Home: 0,
                  End: items.length - 1,
                } as Record<string, number>
              )[e.key];
              if (to !== undefined) {
                e.preventDefault();
                set(to);
                document.getElementById(id + to)?.focus();
              }
            }}
          >
            {name}
          </button>
        ))}
      </div>
      {items.map(({ name, content }, i) => (
        <div
          key={name}
          id={id + "panel" + i}
          role="tabpanel"
          aria-labelledby={id + i}
          tabIndex={0}
          hidden={i !== index}
        >
          {content}
        </div>
      ))}
    </>
  );
}
export function Completion({
  title,
  done,
  complete,
}: {
  title: string;
  done: boolean;
  complete: () => void;
}) {
  return (
    <Button
      variant="plain"
      className={"box " + (done ? "done" : "")}
      disabled={done}
      aria-label={(done ? "Completed " : "Complete ") + title}
      onClick={complete}
    >
      <span>{done && <Check />}</span>
    </Button>
  );
}
