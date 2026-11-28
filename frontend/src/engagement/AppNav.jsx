// Desktop sidebar, desktop top bar, and the phone/tablet menu drawer (blue-slate shell).
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle,
  ChevronDown,
  ChevronsUpDown,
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
  Plus,
  Search,
  Settings2,
  Share2,
  SlidersHorizontal,
  Sun,
  Users,
  X,
} from "lucide-react";
import lockupLight from "../assets/brand/socialcastly-lockup-light.png";
import lockupDark from "../assets/brand/socialcastly-lockup-dark.png";
import { Avatar, IdAvatar, accountDisplayName } from "../sc/ui.jsx";
import { networkLabel } from "../accountCaptions.js";
import { NAV_GROUPS, menuUnreadDot, navBadge, sidebarChannels } from "../navModel.js";
import { searchWorkspace } from "../bs/search.js";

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

function NavList({ counts, activeId, isActive, mobile, onNavigate }) {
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

function WorkspaceSwitcher({ workspace, channels }) {
  const name = workspace || "My Workspace";
  return (
    <div className="snav-ws" title={name}>
      <span className="snav-ws-tile" aria-hidden="true">
        {name.trim().charAt(0).toUpperCase() || "S"}
      </span>
      <span className="snav-ws-name">
        <b>{name}</b>
        <span>
          {channels} channel{channels === 1 ? "" : "s"}
        </span>
      </span>
      <ChevronsUpDown size={14} strokeWidth={1.75} aria-hidden="true" />
    </div>
  );
}

/** Compact list of connected accounts; clicking a row opens the Account overview panel. */
function YourChannels({ accounts, posts, activeAccountId, onOpenAccount, onConnectChannel }) {
  const [expanded, setExpanded] = useState(false);
  const { rows, hidden, more } = useMemo(() => sidebarChannels(accounts, posts, 6), [accounts, posts]);
  const shown = expanded ? [...rows, ...hidden] : rows;
  return (
    <div className="snav-chans" aria-label="Your channels">
      <div className="snav-label">Your channels</div>
      {shown.map((row) => (
        <button
          type="button"
          key={row.id}
          data-bs="side-channel"
          className={`snav-crow${activeAccountId === row.id ? " is-on" : ""}`}
          onClick={() => onOpenAccount?.(row.id)}
          title={`${accountDisplayName(row.account)} · ${networkLabel(row.account.platform)}`}
        >
          <span className="snav-cav">
            <IdAvatar account={row.account} size={24} />
            {row.reconnect ? <span className="snav-cdot" aria-hidden="true" /> : null}
          </span>
          <span className="snav-cname">{row.label}</span>
          {row.reconnect ? (
            <span className="snav-crec">Reconnect</span>
          ) : row.scheduled ? (
            <span className="snav-ccount" aria-label={`${row.scheduled} waiting to go out`}>
              {row.scheduled}
            </span>
          ) : null}
        </button>
      ))}
      {more > 0 ? (
        <button type="button" className="snav-cmore" onClick={() => setExpanded((value) => !value)}>
          {expanded ? "Show less" : `+${more} more`}
          <ChevronDown
            size={14}
            strokeWidth={1.75}
            style={{ transform: expanded ? "rotate(180deg)" : "none" }}
            aria-hidden="true"
          />
        </button>
      ) : null}
      <button type="button" className="snav-cadd" onClick={() => onConnectChannel?.()}>
        <Plus size={14} strokeWidth={2} />
        Connect a channel
      </button>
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
  return (
    <aside className="sidebar sc-sidebar snav-side">
      <WorkspaceSwitcher workspace={props.workspace} channels={props.channels} />
      <nav aria-label="Main navigation" className="snav-scroll">
        <NavList {...props} mobile={false} />
      </nav>
      <YourChannels {...props} />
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

/** Search posts and channels already loaded in the workspace. */
function TopSearch({ posts, accounts, onOpenPost, onOpenAccount }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const box = useRef(null);
  const results = useMemo(() => searchWorkspace(query, posts, accounts), [query, posts, accounts]);
  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    const close = (event) => {
      if (!box.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", close);
    };
  }, []);
  const showList = open && query.trim().length > 0;
  return (
    <div className="snav-search" ref={box}>
      <Search size={16} strokeWidth={1.75} aria-hidden="true" />
      <input
        ref={input}
        type="search"
        value={query}
        placeholder="Search posts, channels"
        aria-label="Search posts and channels"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
      />
      <kbd>⌘K</kbd>
      {showList ? (
        <div className="snav-search-pop" role="listbox">
          {results.channels.length === 0 && results.posts.length === 0 ? (
            <p className="snav-search-empty">Nothing matches “{query.trim()}”.</p>
          ) : null}
          {results.channels.length ? <div className="snav-search-h">Channels</div> : null}
          {results.channels.map((account) => (
            <button
              type="button"
              key={account.id}
              role="option"
              onClick={() => {
                setOpen(false);
                onOpenAccount?.(account.id);
              }}
            >
              <IdAvatar account={account} size={20} />
              <span className="grow">{accountDisplayName(account)}</span>
              <span className="snav-search-m">{networkLabel(account.platform)}</span>
            </button>
          ))}
          {results.posts.length ? <div className="snav-search-h">Posts</div> : null}
          {results.posts.map(({ post, account }) => (
            <button
              type="button"
              key={post.id}
              role="option"
              onClick={() => {
                setOpen(false);
                onOpenPost?.(post);
              }}
            >
              {account ? <IdAvatar account={account} size={20} /> : null}
              <span className="grow snav-search-t">{post.content || "Untitled post"}</span>
              <span className="snav-search-m">{post.status}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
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
      <TopSearch posts={posts} accounts={accounts} onOpenPost={onOpenPost} onOpenAccount={onOpenAccount} />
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
          <WorkspaceSwitcher workspace={props.workspace} channels={props.channels} />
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
