// Desktop sidebar, desktop top bar, and the phone/tablet menu drawer (blue-slate shell).
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle,
  FileText,
  Home,
  Inbox,
  Link2,
  List,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings2,
  Share2,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from "lucide-react";
import lockupLight from "../assets/brand/socialcastly-lockup-light.png";
import lockupDark from "../assets/brand/socialcastly-lockup-dark.png";
import brandMark from "../assets/brand/socialcastly-mark-256.png";
import { Avatar, IdAvatar } from "../sc/ui.jsx";
import {
  NAV_GROUPS,
  channelRowLimit,
  channelTooltip,
  menuUnreadDot,
  navBadge,
  readSidebarCollapsed,
  sidebarChannels,
  writeSidebarCollapsed,
} from "../navModel.js";

const ICONS = {
  home: Home,
  plus: Plus,
  calendar: CalendarDays,
  list: List,
  "file-text": FileText,
  "check-circle": CheckCircle,
  inbox: Inbox,
  "bar-chart": BarChart3,
  "share-2": Share2,
  users: Users,
  "sliders-horizontal": SlidersHorizontal,
  link: Link2,
  "message-square": MessageSquare,
};

// Same lockup images the app used before; shown on the phone top bar and drawer.
export function BrandLockup({ size = "xl" }) {
  const height = size === "base" ? 26 : 30;
  return (
    <div className={`snav-logo${size === "base" ? " is-base" : ""}`}>
      <img className="logo-light" src={lockupLight} alt="SocialCastly" style={{ height }} />
      <img className="logo-dark" src={lockupDark} alt="SocialCastly" style={{ height }} />
    </div>
  );
}

function NavList({ counts, activeId, isActive, mobile, collapsed = false, onNavigate }) {
  return (
    <div className="snav-nav">
      {NAV_GROUPS.map((group) => (
        <div className="snav-group" key={group.label}>
          <div className="snav-label">{group.label}</div>
          <div className="snav-list">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon] || Home;
              const on = isActive(item.id) || activeId === item.id;
              const badge = navBadge(item.id, counts);
              return (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className={`snav-item${on ? " is-on" : ""}${mobile ? " is-m" : ""}`}
                  aria-current={on ? "page" : undefined}
                  title={collapsed ? (badge ? `${item.label} (${badge.text})` : item.label) : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  onClick={(event) => {
                    event.preventDefault();
                    onNavigate(item.id);
                  }}
                >
                  <Icon size={16} strokeWidth={1.75} />
                  <span className="snav-label-text">{item.label}</span>
                  {badge ? (
                    <span className={`snav-badge${badge.strong ? " is-strong" : ""}`}>{badge.text}</span>
                  ) : null}
                </a>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Connected accounts as a row of avatar circles (wraps); clicking one opens the Account overview panel. */
function YourChannels({ accounts, posts, activeAccountId, onOpenAccount, onConnectChannel, collapsed = false }) {
  const [expanded, setExpanded] = useState(false);
  // Show every channel (a few on the narrow rail); only collapse when the list is very long.
  const limit = channelRowLimit(collapsed);
  const { rows, hidden, more } = useMemo(() => sidebarChannels(accounts, posts, limit), [accounts, posts, limit]);
  const shown = expanded ? [...rows, ...hidden] : rows;
  return (
    <div className="snav-chans" aria-label="Your channels">
      <div className="snav-label">Your channels</div>
      <div className="snav-cgrid">
        {shown.map((row) => {
          const tip = channelTooltip(row);
          return (
            <button
              type="button"
              key={row.id}
              data-bs="side-channel"
              className={`snav-cbtn${activeAccountId === row.id ? " is-on" : ""}${row.reconnect ? " is-warn" : ""}`}
              onClick={() => onOpenAccount?.(row.id)}
              title={tip}
              aria-label={tip}
              aria-pressed={activeAccountId === row.id}
            >
              <IdAvatar account={row.account} size={32} />
              {row.reconnect ? <span className="snav-cdot" aria-hidden="true" /> : null}
            </button>
          );
        })}
        {more > 0 ? (
          <button
            type="button"
            className="snav-cbtn snav-cmore-btn"
            onClick={() => setExpanded((value) => !value)}
            title={expanded ? "Show fewer channels" : `Show ${more} more channels`}
            aria-label={expanded ? "Show fewer channels" : `Show ${more} more channels`}
          >
            {expanded ? "\u2013" : `+${more}`}
          </button>
        ) : null}
        <button
          type="button"
          className="snav-cbtn snav-cadd-btn"
          onClick={() => onConnectChannel?.()}
          title="Connect a channel"
          aria-label="Connect a channel"
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function UserFooter({ user, dark, onToggleTheme, onSignOut, onSettings }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    const esc = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const name = user?.full_name || "Workspace member";
  return (
    <div className="snav-me" ref={ref}>
      <Avatar name={name} size={28} color="#334155" />
      <span className="snav-me-name">
        <b>{name}</b>
        <span>Owner</span>
      </span>
      <button
        type="button"
        className="snav-me-more"
        aria-label="Account menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreHorizontal size={16} strokeWidth={1.75} />
      </button>
      {open ? (
        <div className="snav-me-menu" role="menu">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onSettings?.(); }}>
            <Settings2 size={14} strokeWidth={1.75} />
            Settings
          </button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onToggleTheme?.(); }}>
            {dark ? <Sun size={14} strokeWidth={1.75} /> : <Moon size={14} strokeWidth={1.75} />}
            {dark ? "Light theme" : "Dark theme"}
          </button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onSignOut?.(); }}>
            <LogOut size={14} strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function AppSidebar(props) {
  const [collapsed, setCollapsed] = useState(() =>
    typeof window === "undefined" ? false : readSidebarCollapsed(window.localStorage),
  );
  useEffect(() => {
    // The page grid reads --sidebar-w; the class on <html> narrows it for the icon rail.
    document.documentElement.classList.toggle("sb-collapsed", collapsed);
    writeSidebarCollapsed(window.localStorage, collapsed);
  }, [collapsed]);
  useEffect(() => () => document.documentElement.classList.remove("sb-collapsed"), []);
  const toggleLabel = collapsed ? "Expand menu" : "Collapse menu";
  const toggle = (
    <button
      type="button"
      className="snav-collapse"
      onClick={() => setCollapsed((value) => !value)}
      title={toggleLabel}
      aria-label={toggleLabel}
      aria-expanded={!collapsed}
    >
      {collapsed ? <PanelLeftOpen size={16} strokeWidth={1.75} /> : <PanelLeftClose size={16} strokeWidth={1.75} />}
    </button>
  );
  return (
    <aside className={`sidebar sc-sidebar snav-side${collapsed ? " is-collapsed" : ""}`}>
      {/* Same height as the top bar so the logo lines up with it. */}
      <div className="snav-brand">
        {collapsed ? (
          <img className="snav-mark" src={brandMark} alt="SocialCastly" width={28} height={28} />
        ) : (
          <BrandLockup />
        )}
        {collapsed ? null : toggle}
      </div>
      {collapsed ? <div className="snav-rail-toggle">{toggle}</div> : null}
      <nav aria-label="Main navigation" className="snav-scroll">
        <NavList {...props} mobile={false} collapsed={collapsed} />
      </nav>
      <YourChannels {...props} collapsed={collapsed} />
      <UserFooter
        user={props.user}
        dark={props.dark}
        onToggleTheme={props.onToggleTheme}
        onSignOut={props.onSignOut}
        onSettings={() => props.onNavigate?.("settings")}
      />
    </aside>
  );
}

export function AppTopbar({
  dark,
  onToggleTheme,
  onNotifications,
  onNewPost,
  onAccount,
  user,
  inboxUnread,
  onOpenMenu,
  posts = [],
  accounts = [],
  onOpenPost,
  onOpenAccount,
}) {
  return (
    <header className="topbar snav-top">
      <button type="button" className="snav-icon snav-burger" aria-label="Open menu" onClick={onOpenMenu}>
        <Menu size={20} strokeWidth={2} />
        {menuUnreadDot(inboxUnread) ? <span className="snav-dot" /> : null}
      </button>
      <span className="snav-mlogo">
        <BrandLockup size="base" />
      </span>
      <div className="snav-desk">
        <button
          type="button"
          className="snav-icon"
          aria-label={`Switch to ${dark ? "light" : "dark"} theme`}
          onClick={onToggleTheme}
        >
          {dark ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />}
        </button>
        <button type="button" className="snav-icon" aria-label="Notifications" onClick={onNotifications}>
          <Bell size={16} strokeWidth={1.75} />
          {menuUnreadDot(inboxUnread) ? <span className="snav-dot" /> : null}
        </button>
        <button type="button" className="btn btn-primary snav-new" onClick={onNewPost}>
          <Plus size={16} strokeWidth={2} />
          New post
        </button>
        <a
          href="#settings"
          className="snav-account"
          aria-label="Your account"
          title={user?.full_name || "Your account"}
          onClick={(event) => {
            event.preventDefault();
            onAccount();
          }}
        >
          <Avatar name={user?.full_name || "W"} size={28} color="#CBD5E1" />
        </a>
      </div>
      <div className="snav-mob">
        <button type="button" className="snav-icon" aria-label="Notifications" onClick={onNotifications}>
          <Bell size={20} strokeWidth={2} />
        </button>
        <button type="button" className="snav-icon" aria-label="Account" onClick={onAccount}>
          <Avatar name={user?.full_name || "W"} size={28} />
        </button>
      </div>
    </header>
  );
}

export function AppMenu({ open, onClose, ...props }) {
  if (!open) return null;
  return (
    <>
      <button type="button" className="snav-scrim" aria-label="Close menu" onClick={() => onClose(false)} />
      <aside className="snav-drawer" aria-label="Menu">
        <div className="snav-drawer-head">
          <div className="snav-brand">
            <BrandLockup size="base" />
          </div>
          <button type="button" className="snav-icon" aria-label="Close menu" onClick={() => onClose(false)}>
            <X size={20} strokeWidth={2} />
          </button>
        </div>
        <NavList {...props} mobile />
        <YourChannels
          {...props}
          onOpenAccount={(id) => {
            onClose(false);
            props.onOpenAccount?.(id);
          }}
        />
        <UserFooter
          user={props.user}
          dark={props.dark}
          onToggleTheme={props.onToggleTheme}
          onSignOut={props.onSignOut}
          onSettings={() => props.onNavigate?.("settings")}
        />
      </aside>
    </>
  );
}
