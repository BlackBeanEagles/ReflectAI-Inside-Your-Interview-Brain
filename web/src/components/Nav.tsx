"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Brand } from "./Brand";
import { Menu, X, UserRound, LogOut, Moon, Search, Sun } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useTheme } from "@/lib/theme";
import { useHealth } from "@/lib/hooks";
import { NAV_ITEMS } from "@/lib/nav-items";

function StatusDot() {
  const { health, checked } = useHealth();

  if (!checked) {
    return (
      <span
        role="status"
        aria-label="Checking backend status…"
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-ri-border-strong"
      />
    );
  }

  const ok = health?.api === "ok" && health.model_loaded;
  const text = ok
    ? `${health?.model} ready (${health?.provider})`
    : health?.api === "ok"
      ? "API online · model not loaded"
      : "Backend unreachable";

  // `title` alone (a mouse-hover tooltip) isn't reliably exposed to screen
  // readers and doesn't exist on touch devices -- aria-label carries the same
  // text so the status is announced, not just visible as a coloured dot.
  return (
    <span
      role="status"
      aria-label={text}
      title={text}
      className="h-1.5 w-1.5 shrink-0 rounded-full"
      style={{
        background: ok
          ? "var(--ri-good-line)"
          : health?.api === "ok"
            ? "var(--ri-warn-line)"
            : "var(--ri-stress)",
      }}
    />
  );
}

/** Theme switch and palette opener.
 *
 *  Both exist because the palette shipped keyboard-only: Cmd/Ctrl+K was the
 *  single way to reach either one, which on a phone is no way at all. The
 *  search button is what makes the palette itself tappable; it carries the
 *  shortcut in its title so desktop users learn the key exists.
 *
 *  Icon-only and unlabelled on purpose -- these are utilities, and giving
 *  them words would put them in competition with the five destinations
 *  beside them. aria-label carries the name for screen readers, and the
 *  theme button's label says what it will DO rather than what is current,
 *  since "Dark" alone reads as a state indicator. */
function Utilities() {
  const { theme, toggle } = useTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <>
      <button
        type="button"
        onClick={() => document.dispatchEvent(new CustomEvent("ri:open-palette"))}
        aria-label="Search and jump to a page"
        title="Search (Ctrl/Cmd + K)"
        className="ri-focus rounded-md p-1.5 text-ri-text-mute transition-colors hover:bg-ri-surface-alt hover:text-ri-text"
      >
        <Search size={16} strokeWidth={1.75} aria-hidden />
      </button>
      <button
        type="button"
        onClick={toggle}
        aria-label={`Switch to ${nextTheme} theme`}
        title={`Switch to ${nextTheme} theme`}
        className="ri-focus rounded-md p-1.5 text-ri-text-mute transition-colors hover:bg-ri-surface-alt hover:text-ri-text"
      >
        {theme === "dark" ? (
          <Sun size={16} strokeWidth={1.75} aria-hidden />
        ) : (
          <Moon size={16} strokeWidth={1.75} aria-hidden />
        )}
      </button>
    </>
  );
}

export default function Nav() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [expanded, setExpanded] = useState<string | null>(null);
  const open = expanded === pathname;
  const toggle = useRef<HTMLButtonElement>(null);
  function dismiss(event: React.KeyboardEvent) {
    if (open && event.key === "Escape") {
      event.preventDefault();
      setExpanded(null);
      toggle.current?.focus();
    }
  }
  if (pathname === "/") return null;
  return (
    <>
      <div className="mobile-bar">
        <Brand />
        <button
          className="ri-focus p-2"
          ref={toggle}
          onKeyDown={dismiss}
          aria-controls="navigation"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setExpanded(open ? null : pathname)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <aside onKeyDown={dismiss} className={"rail " + (open ? "is-open" : "")} id="navigation">
        <Brand />
        <nav aria-label="Workspace">
          <span className="ri-eyebrow">Workspace</span>
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setExpanded(null)}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon size={18} strokeWidth={1.75} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="rail-bottom">
          {user ? (
            <>
              <Link href="/account">
                <UserRound size={18} />
                <span className="truncate">{user.name || user.email}</span>
              </Link>
              <button onClick={logout}>
                <LogOut size={18} />
                Log out
              </button>
            </>
          ) : (
            <>
              <Link href="/login">
                <UserRound size={18} />
                Log in
              </Link>
              <Link href="/signup">Create account</Link>
            </>
          )}
          <div className="utility">
            <StatusDot />
            <span className="mr-auto ml-1 text-xs text-ri-text-mute">Service</span>
            <Utilities />
          </div>
        </div>
      </aside>
    </>
  );
}
