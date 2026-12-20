import { useState } from "react";
import {
  SunMedium,
  CalendarDays,
  Moon,
  Inbox,
  Repeat2,
  Target,
  History,
  Settings2,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { Button } from "./components";
const links = [
  ["Today", SunMedium],
  ["Calendar", CalendarDays],
  ["Inbox", Inbox],
  ["Routines", Repeat2],
  ["Goals", Target],
  ["History", History],
  ["Settings", Settings2],
] as const;
export function Navigation({
  page,
  navigate,
  count,
  dark,
  toggle,
}: {
  page: string;
  navigate: (s: string) => void;
  count: number;
  dark: boolean;
  toggle: () => void;
}) {
  const [compact, collapse] = useState(localStorage.sidebar === "compact");
  return (
    <aside className={compact ? "compact" : ""}>
      <div className="brand">
        <svg viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
          <path d="M2 2h7v28H2zM11 14 22 2h9L16 18H11z" />
          <path d="M11 20h9l11 10H20z" fill="var(--iris)" />
        </svg>
        <span>KiranOS</span>
        <Button
          variant="icon"
          className="collapseNav"
          aria-expanded={!compact}
          aria-label={compact ? "Expand navigation" : "Collapse navigation"}
          onClick={() => {
            localStorage.sidebar = compact ? "full" : "compact";
            collapse(!compact);
          }}
        >
          {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
        </Button>
      </div>
      <nav aria-label="Workspace">
        {links.map(([name, Icon]) => (
          <button
            key={name}
            title={name}
            aria-label={name}
            aria-current={page === name ? "page" : undefined}
            onClick={() => {
              navigate(name);
              window.scrollTo(0, 0);
            }}
          >
            <Icon />
            <span>{name}</span>
            {name === "Inbox" && count > 0 && <small>{count}</small>}
          </button>
        ))}
      </nav>
      <button
        className="theme"
        onClick={toggle}
        aria-label="Toggle theme"
        title="Toggle theme"
      >
        {dark ? <SunMedium /> : <Moon />}
        <span>{dark ? "Light" : "Dark"} mode</span>
      </button>
      <div className="profile">
        <b>KK</b>
        <div>
          Kiran Kumar<p>Local workspace</p>
        </div>
      </div>
    </aside>
  );
}
