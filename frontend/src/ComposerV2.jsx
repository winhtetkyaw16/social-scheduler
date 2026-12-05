// Composer shell: channel tabs, shared caption, schedule, and the per-account media picker.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { useObjectUrl } from "./objectUrl.js";
import {
  Check,
  ChevronDown,
  Clock3,
  FileText,
  Hash,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  LoaderCircle,
  Plus,
  Scissors,
  Settings2,
  Info,
  Smile,
  Sparkles,
  SpellCheck,
  WandSparkles,
  X as XIcon,
  AlertCircle,
} from "lucide-react";
import {
  Avatar,
  ChannelTile,
  IdAvatar,
  AccountIdentity,
  accountDisplayName,
  accountHandle,
  resolveAvatarUrl,
} from "./sc/ui.jsx";
import {
  groupByNetwork,
  needsHandle,
  usedForLine,
  captionSource,
  groupWarnings,
  networkLabel,
  networkNoun,
} from "./accountCaptions.js";
import EmojiPicker from "./EmojiPicker.jsx";
import PublishBar, { ScheduleButton, useNextQueueSlot } from "./sc/PublishBar.jsx";
import { canSubmitPost } from "./sc/scheduleButtonState.js";
import { mondayWeekday, postingTimesFor } from "./bs/pickerModel.js";
import { toastStore } from "./bs/toastModel.js";
import { createDragState, dropHint } from "./bs/dropZoneModel.js";
import ChannelPicker from "./bs/ChannelPicker.jsx";
import useInsights from "./bs/useInsights.js";
import { bestTimes } from "./bs/dashboardModel.js";
import PostPreview from "./PostPreviews.jsx";
import { ChannelFormatSelector, PlatformSettingsPopover } from "./ComposerChannelEditor.jsx";
import { mediaKeyOf } from "./mediaRules.js";
import useBodyScrollLock from "./useBodyScrollLock.js";
import FixSheet from "./FixSheet.jsx";
import { blockingGroups, isSingleVideo, publishBlock } from "./fixPlan.js";

const LABELS = {
  x: "X",
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
  pinterest: "Pinterest",
  threads: "Threads",
};
const isVideo = (item) =>
  typeof item === "string"
    ? /\.(mp4|mov|webm|m4v)(\?|$)/i.test(item)
    : String(item?.type || "").startsWith("video/");

function Thumb({ item, onRemove, onEdit }) {
  const url = useObjectUrl(item);
  const video = isVideo(item);
  return (
    <div
      className="thumb"
      onClick={onEdit}
      role={onEdit ? "button" : undefined}
      title={onEdit ? "Edit media" : undefined}
    >
      {url ? video ? <video src={url} muted preload="metadata" /> : <img src={url} alt="" /> : null}
      {video && <span className="vid">▶ Video</span>}
      <button
        type="button"
        className="x"
        aria-label="Remove media"
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
      >
        <XIcon size={11} />
      </button>
    </div>
  );
}

/** Per-channel media strip: tap a thumb to include/leave it out of this channel. */
function TickThumb({ item, on, onToggle, n }) {
  const url = useObjectUrl(item);
  const video = isVideo(item);
  return (
    <button
      type="button"
      className={`mt ${on ? "" : "off"}`}
      aria-pressed={on}
      aria-label={`${on ? "Leave out" : "Include"} ${video ? "video" : "photo"} ${n}`}
      onClick={onToggle}
    >
      {url ? video ? <video src={url} muted preload="metadata" /> : <img src={url} alt="" /> : null}
      {video && <span className="v">▶</span>}
      <span className="n">{n}</span>
      <span className={`tk ${on ? "on" : ""}`}>{on && <Check size={10} strokeWidth={3.5} />}</span>
    </button>
  );
}
function MiniStrip({ items, indices }) {
  return (
    <span className="mini">
      {indices.slice(0, 6).map((i) => (
        <i key={i} className={isVideo(items[i]) ? "vd" : ""} />
      ))}
      {indices.length > 6 && <em>+{indices.length - 6}</em>}
    </span>
  );
}

function zoneLabel(timeZone) {
  try {
    return (
      new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "shortOffset" })
        .formatToParts(new Date())
        .find((p) => p.type === "timeZoneName")?.value || timeZone
    );
  } catch {
    return timeZone;
  }
}

export default function ComposerV2(props) {
  const {
    accounts,
    selectedIds,
    toggleAccount,
    connect,
    selectedAccounts,
    channels,
    maxChars,
    captionMode,
    changeCaptionMode,
    caption,
    setCaption,
    captionsByAccount,
    setCaptionsByAccount,
    useUniversalCaptionByAccount,
    setUseUniversalCaptionByAccount,
    captionsByNetwork = {},
    setCaptionsByNetwork = () => {},
    captionForAccount,
    mediaForAccount,
    channelWarnings,
    igCropByAccount = {},
    onIgCrop,
    templates,
    files,
    setFiles,
    libraryMediaUrls,
    setLibraryMediaUrls,
    onFilesAdded,
    onEditFile,
    title,
    setTitle,
    formatForAccount,
    formatsByAccount,
    formatOverridesByAccount,
    setAccountFormat,
    platformSettingsByAccount,
    setPlatformSetting,
    date,
    setDate,
    time,
    setTime,
    timeZone,
    setTimeZone,
    timezones,
    minDate,
    saving,
    uploadBusy,
    loadingAccounts,
    saveAsDraft,
    submit,
    onDiscard,
    previewId,
    setPreviewId,
    publishMode = "schedule",
    setPublishMode = () => {},
    request,
    onSetupQueue,
    mediaReport = [],
    sharedMedia = [],
    mediaSelectionByAccount = {},
    setAccountMediaKeys = () => {},
    applyMediaFix = () => ({ count: 0, undo() {} }),
    posts = [],
    client = null,
    saveForApproval = null,
    subtitle = "",
  } = props;
  const [tab, setTab] = useState("all"); // "all" or a network key (one caption tab per network)
  const [sub, setSub] = useState({}); // network -> "net" | account id being edited inside that tab
  const [custOpen, setCustOpen] = useState({});
  const [aiOpen, setAiOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [optsOpen, setOptsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [recentEmojis, setRecentEmojis] = useState([]);
  const [issuesOpen, setIssuesOpen] = useState(false);
  const [showRequired, setShowRequired] = useState(false);
  const issuesId = useId();
  const issuesToggle = useRef(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  useBodyScrollLock(sheetOpen);
  const textarea = useRef(null);
  const videoTitleInput = useRef(null);
  const emojiBtn = useRef(null);
  const fileInput = useRef(null);
  const canAttachMedia = selectedAccounts.length > 0;
  // fix17: the whole composer card (caption, media row, toolbar) accepts dropped files.
  const [dropOn, setDropOn] = useState(false);
  const dragState = useRef(null);
  if (!dragState.current) dragState.current = createDragState(setDropOn);
  useEffect(() => {
    const reset = () => dragState.current.reset();
    window.addEventListener("dragend", reset);
    window.addEventListener("drop", reset);
    return () => {
      window.removeEventListener("dragend", reset);
      window.removeEventListener("drop", reset);
    };
  }, []);
  const dropZoneProps = {
    onDragEnter: (e) => {
      if (dragState.current.enter(e.dataTransfer)) e.preventDefault();
    },
    onDragOver: (e) => {
      if (!dragState.current.over(e.dataTransfer)) return; // plain text: let the textarea take it
      e.preventDefault();
      e.dataTransfer.dropEffect = canAttachMedia ? "copy" : "none";
    },
    onDragLeave: (e) => {
      dragState.current.leave(e.dataTransfer);
    },
    onDrop: (e) => {
      if (!dragState.current.drop(e.dataTransfer)) return;
      e.preventDefault();
      addFiles(e.dataTransfer.files);
    },
  };
  const busy = saving || uploadBusy || loadingAccounts;
  const active = accounts.filter((a) => a.is_active);
  const groups = useMemo(() => groupByNetwork(selectedAccounts), [selectedAccounts]);
  const group =
    captionMode === "custom" && tab !== "all"
      ? groups.find((g) => g.platform === tab) || null
      : null;
  useEffect(() => {
    if (tab !== "all" && !groups.some((g) => g.platform === tab)) setTab("all");
  }, [groups, tab]);
  useEffect(() => {
    if (captionMode !== "custom") setTab("all");
  }, [captionMode]);
  const cs = {
    captionMode,
    caption,
    captionsByNetwork,
    captionsByAccount,
    useUniversalCaptionByAccount,
  };
  const isOwn = (a) => captionSource(cs, a) === "account";
  const netCustom = (p) => captionMode === "custom" && typeof captionsByNetwork[p] === "string";
  const isCustomized = (a) => captionSource(cs, a) !== "default";
  // Which caption the editor writes inside a network tab: the network default ("net") or one account.
  const subKey = (() => {
    if (!group) return "";
    if (group.accounts.length === 1) return isOwn(group.accounts[0]) ? group.accounts[0].id : "net";
    const k = sub[group.platform];
    return k && k !== "net" && group.accounts.some((a) => a.id === k) ? k : "net";
  })();
  const pillsOpen = Boolean(group) && (Boolean(custOpen[group.platform]) || subKey !== "net");
  const tabAccount =
    group && subKey !== "net" ? group.accounts.find((a) => a.id === subKey) || null : null;
  const groupLabel = group ? networkLabel(group.platform) : "";
  const tabUsesDefault =
    Boolean(group) && (tabAccount ? !isOwn(tabAccount) : !netCustom(group.platform));
  const value = tabAccount
    ? captionForAccount(tabAccount)
    : group
      ? netCustom(group.platform)
        ? captionsByNetwork[group.platform]
        : caption
      : caption;
  const setValue = (next) => {
    const resolved = typeof next === "function" ? next(value) : next;
    if (!group) {
      setCaption(resolved);
      return;
    }
    if (tabUsesDefault && resolved === value) return;
    if (tabAccount) {
      setUseUniversalCaptionByAccount((c) => ({ ...c, [tabAccount.id]: false }));
      setCaptionsByAccount((c) => ({ ...c, [tabAccount.id]: resolved }));
    } else setCaptionsByNetwork((c) => ({ ...c, [group.platform]: resolved }));
  };
  const limitOf = (account) =>
    Math.min(channels.find((c) => c.id === account.platform)?.limit || maxChars, maxChars);
  const pool = tabAccount ? [tabAccount] : group ? group.accounts : selectedAccounts;
  const strictest = pool.reduce(
    (best, a) => (!best || limitOf(a) < limitOf(best) ? a : best),
    null,
  );
  const limit = strictest ? limitOf(strictest) : maxChars;
  const len = value.length;
  const cntCls = len > limit ? "over" : len >= limit * 0.9 ? "warn" : "";
  const netName = (a) => LABELS[a?.platform] || a?.platform || "";
  // Mark captions that exceed a channel's limit.
  const problemFor = (a) => {
    const over = captionForAccount(a).length - limitOf(a);
    if (over > 0)
      return `${accountDisplayName(a)} (${netName(a)}) is ${over.toLocaleString()} characters over its ${limitOf(a).toLocaleString()} limit — shorten it${captionMode === "custom" ? "" : " or customize it per channel"}.`;
    return "";
  };
  function resetAccount(a) {
    setUseUniversalCaptionByAccount((c) => ({ ...c, [a.id]: true }));
    setCaptionsByAccount((c) => {
      const next = { ...c };
      delete next[a.id];
      return next;
    });
  }
  function resetNetwork(p) {
    setCaptionsByNetwork((c) => {
      const next = { ...c };
      delete next[p];
      return next;
    });
  }
  function openTab(p) {
    setTab(p);
    if (p === "all") return;
    const g = groups.find((x) => x.platform === p);
    const acc = g?.accounts.find((a) => a.id === sub[p]) || g?.accounts[0];
    if (acc) setPreviewId(acc.id);
  }
  // Network tabs are always shown; opening one switches to per-channel captions, which fall
  // back to the Original caption until something is changed (resolveCaption).
  function openNetTab(p) {
    if (captionMode !== "custom") changeCaptionMode("custom");
    openTab(p);
  }
  function pickSub(p, k) {
    setSub((c) => ({ ...c, [p]: k }));
    if (k !== "net") setPreviewId(k);
  }
  const sameCount = selectedAccounts.length;
  const tabProblem = tabAccount
    ? problemFor(tabAccount)
    : group
      ? group.accounts.map(problemFor).find(Boolean) || ""
      : "";
  const mediaErrors = useMemo(() => blockingGroups(mediaReport), [mediaReport]);
  const mediaByAccount = useMemo(
    () => new Map(mediaReport.map((row) => [row.account.id, row])),
    [mediaReport],
  );
  const previousMediaIssues = useRef(new Set());
  useEffect(() => {
    // Open new issues on attached media while leaving empty-channel requirements collapsed.
    const current = new Set(
      mediaErrors
        .filter(({ accounts }) => accounts.some((a) => mediaByAccount.get(a.id)?.infos.length))
        .map(({ key }) => key),
    );
    if ([...current].some((key) => !previousMediaIssues.current.has(key))) {
      setIssuesOpen(true);
    }
    previousMediaIssues.current = current;
  }, [mediaErrors, mediaByAccount]);
  const warnGroups = groupWarnings(channelWarnings.filter(({ account, message }) => {
    const problems = mediaByAccount.get(account.id)?.check.problems || [];
    // The media rules already explain these missing attachments.
    if (message.startsWith("Please include a video")) {
      return !problems.some((problem) => problem.action?.id === "add_video");
    }
    if (message === "Add a photo or video to create this Story.") {
      return !problems.some((problem) => problem.code === "no_media");
    }
    return true;
  }), selectedAccounts.length);
  const issueCount = warnGroups.length + mediaErrors.length;
  const showIssues = issueCount > 0 && (showRequired || sharedMedia.length > 0 ||
    mediaReport.some((row) => row.infos.length > 0));
  const canChooseMedia = sharedMedia.length > 0 && mediaErrors.length > 0;
  const mediaRow = (id) => mediaByAccount.get(id);
  const mediaTargets = tabAccount ? [tabAccount] : group ? group.accounts : [];
  const mediaNotes = mediaReport.flatMap((r) =>
    [...r.check.notes, ...r.check.hints].map((t) => ({ account: r.account, text: t })),
  );
  const nameOf = (a) => LABELS[a.platform] || a.platform;
  const fixTrigger = useRef(null);
  function applyFix(result) {
    const { count, undo } = applyMediaFix(result);
    setSheetOpen(false);
    toastStore.show({
      kind: "success",
      title: `Media updated for ${count} account${count === 1 ? "" : "s"}`,
      action: { label: "Undo", onClick: () => undo() },
    });
  }
  // Validate the complete post even while the issue details are collapsed.
  const block = publishBlock({ channelWarnings, mediaReport });
  const queueSlot = useNextQueueSlot({
    request,
    accounts: selectedAccounts,
    timeZone,
    enabled: publishMode === "queue",
  });
  // "Your posting times" chips in the Time popover: saved queue slots for the picked weekday.
  const [savedSlots, setSavedSlots] = useState([]);
  useEffect(() => {
    if (!request || publishMode !== "schedule") return undefined;
    let alive = true;
    Promise.resolve(request("/publish/queue-slots"))
      .then((rows) => alive && setSavedSlots(Array.isArray(rows) ? rows : []))
      .catch(() => alive && setSavedSlots([]));
    return () => {
      alive = false;
    };
  }, [request, publishMode]);
  const postingTimes = useMemo(
    () => postingTimesFor(savedSlots, mondayWeekday(date), selectedAccounts.map((a) => a.platform)),
    [savedSlots, date, selectedAccounts],
  );
  const published = useMemo(
    () =>
      (posts || [])
        .filter((p) => p?.status === "published")
        .sort((a, b) => new Date(b.published_at || b.scheduled_at) - new Date(a.published_at || a.scheduled_at)),
    [posts],
  );
  const { snaps } = useInsights(client, published, { limit: 60 });
  const bestTime = useMemo(() => {
    const best = bestTimes(published, snaps, { minPosts: 8 });
    const top = best.ready ? best.top[0] : null;
    return top ? { day: top.day, hour: 6 + top.slot * 2, lift: top.lift } : null;
  }, [published, snaps]);
  const channelCount = selectedAccounts.length;
  useEffect(() => {
    if (block.blocked) return;
    setIssuesOpen(false);
    setShowRequired(false);
  }, [block.blocked]);

  function revealIssues() {
    setShowRequired(true);
    setIssuesOpen(true);
    requestAnimationFrame(() => issuesToggle.current?.focus());
  }

  function guardedSubmit(mode) {
    const noSlots = mode === "queue" && queueSlot.none;
    if (!canSubmitPost({ busy, channelCount, mode, noSlots })) return;
    if (block.blocked) {
      revealIssues();
      return;
    }
    submit(mode);
  }

  function editVideoTitle() {
    const input = videoTitleInput.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.scrollIntoView({ block: "center", inline: "nearest" });
  }

  function editCaption(account) {
    const origin = account && captionSource(cs, account);
    if (origin === "account" || origin === "network") {
      openNetTab(account.platform);
      pickSub(account.platform, origin === "account" ? account.id : "net");
    } else {
      openTab("all");
    }
    requestAnimationFrame(() => textarea.current?.focus());
  }

  function insert(text) {
    const el = textarea.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? start;
    setValue(`${value.slice(0, start)}${text}${value.slice(end)}`);
    requestAnimationFrame(() => {
      if (el) {
        el.focus({ preventScroll: true });
        el.setSelectionRange(start + text.length, start + text.length);
      }
    });
  }
  function ai(kind) {
    setAiOpen(false);
    setTplOpen(false);
    setValue((v) => {
      const trimmed = v.trim();
      if (kind === "grammar")
        return trimmed
          ? trimmed
              .replace(/\s+([,.!?])/g, "$1")
              .replace(/[ \t]{2,}/g, " ")
              .replace(/\bi\b/g, "I")
              .replace(/(^|[.!?]\s+)([a-z])/g, (_, s, c) => s + c.toUpperCase())
          : trimmed;
      if (kind === "hashtags") {
        const words = [
          ...new Set(
            (trimmed.toLowerCase().match(/[\p{L}\p{N}]{5,}/gu) || []).filter(
              (w) => !["about", "their", "there", "which", "would", "these"].includes(w),
            ),
          ),
        ]
          .slice(0, 3)
          .map((w) => `#${w}`);
        return `${trimmed}${trimmed ? "\n\n" : ""}${(words.length ? words : ["#socialmedia", "#marketing"]).join(" ")}`;
      }
      if (kind === "shorten")
        return trimmed.length <= 280 ? trimmed : `${trimmed.slice(0, 279).replace(/\s+\S*$/, "")}…`;
      return trimmed && !/^here[’']s the idea/i.test(trimmed)
        ? `Here’s the idea: ${trimmed}`
        : trimmed;
    });
  }
  function addFiles(list) {
    if (!canAttachMedia) return;
    const incoming = Array.from(list || []).filter(
      (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
    );
    if (incoming.length) onFilesAdded?.(incoming);
  }

  const whenText = (() => {
    try {
      const d = new Date(`${date}T${time || "00:00"}`);
      return `${d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} · ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
    } catch {
      return `${date} ${time}`;
    }
  })();
  const youtubeSelected = selectedAccounts.some((a) => a.platform === "youtube");
  const needsTitle = youtubeSelected || selectedAccounts.some(
    (a) => ["Short", "Reel / Video"].includes(formatForAccount(a)),
  );
  const previewAccount =
    selectedAccounts.find((a) => a.id === previewId) || selectedAccounts[0] || null;
  const xAcc = selectedAccounts.find((a) => a.platform === "x");

  return (
    <section className="c2 animate-fade-up">
      <div className="page-head c2-head">
        <div>
          <h1>Create post</h1>
          <p>{subtitle || "Write it once, then adjust it for each channel."}</p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {onDiscard ? (
            <button type="button" className="btn btn-ghost c2-hdiscard" onClick={onDiscard} disabled={busy}>
              Discard
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn-secondary c2-hdraft"
            onClick={() => void saveAsDraft()}
            disabled={busy}
          >
            <FileText size={15} />
            Save draft
          </button>
          <ScheduleButton
            mode={publishMode}
            setMode={setPublishMode}
            busy={busy}
            blocked={block.blocked}
            blockHint={block.hint}
            noSlots={publishMode === "queue" && queueSlot.none}
            channelCount={channelCount}
            onSubmit={guardedSubmit}
            onBlocked={revealIssues}
            onApproval={() => (saveForApproval ? void saveForApproval() : void saveAsDraft())}
          />
        </div>
      </div>
      <div className="c2-grid">
        <form
          className="card c2-form"
          onSubmit={(e) => {
            e.preventDefault();
            guardedSubmit(publishMode);
          }}
        >
          <ChannelPicker
            accounts={accounts}
            selectedIds={selectedIds}
            toggleAccount={toggleAccount}
            connect={connect}
          />
          <div className="c2-body card">
            <div className={`ed${dropOn ? " is-drop" : ""}${dropOn && !canAttachMedia ? " no-drop" : ""}`} data-bs="drop-zone" {...dropZoneProps}>
              {dropOn && (
                <div className="ed-drop" aria-hidden="true">
                  <span>{dropHint(canAttachMedia)}</span>
                </div>
              )}
              {groups.length > 0 && (
                <div className="ctabs" role="tablist" aria-label="Caption per network">
                  <a
                    role="tab"
                    aria-selected={tab === "all"}
                    tabIndex={0}
                    className={tab === "all" ? "active" : ""}
                    onClick={() => openTab("all")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openTab("all");
                      }
                    }}
                  >
                    Original
                  </a>
                  {groups.map((g) => {
                    const p = g.platform;
                    const n = g.accounts.length;
                    const lbl = networkLabel(p);
                    const prob =
                      g.accounts.map(problemFor).find(Boolean) ||
                      (g.accounts.some((a) => mediaRow(a.id)?.check.problems.length)
                        ? "media"
                        : "");
                    const custom = netCustom(p) || g.accounts.some(isOwn);
                    return (
                      <a
                        role="tab"
                        aria-selected={tab === p}
                        tabIndex={0}
                        key={p}
                        className={tab === p ? "active" : ""}
                        onClick={() => openNetTab(p)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            openNetTab(p);
                          }
                        }}
                        title={
                          prob ||
                          (custom
                            ? `Custom caption for ${lbl}`
                            : n > 1
                              ? `${usedForLine(p, n)}. Uses the default caption.`
                              : `${lbl} uses the default caption`)
                        }
                      >
                        <ChannelTile platform={p} size={18} />
                        {lbl}
                        {n > 1 && (
                          <>
                            <span className="cn">· {n}</span>
                            <span className="stk" aria-hidden="true">
                              {g.accounts.slice(0, 3).map((a) => (
                                <Avatar
                                  key={a.id}
                                  name={accountDisplayName(a)}
                                  size={16}
                                  src={resolveAvatarUrl(a) || undefined}
                                />
                              ))}
                            </span>
                          </>
                        )}
                        {prob ? (
                          <span className="dt e" aria-label="Needs attention" />
                        ) : custom ? (
                          <span className="dt f" aria-label="Customized" />
                        ) : (
                          <>
                            <span className="dt h" aria-hidden="true" />
                            <span className="st">Default</span>
                          </>
                        )}
                      </a>
                    );
                  })}
                </div>
              )}
              {needsTitle && (
                <div className="c2-title-field">
                  <label htmlFor="composer-video-title">
                    {youtubeSelected ? "YouTube video title" : "Video title"}{" "}
                    <span>{youtubeSelected ? "(required)" : "(optional)"}</span>
                  </label>
                  <input
                    id="composer-video-title"
                    ref={videoTitleInput}
                    className="c2-title"
                    aria-required={youtubeSelected || undefined}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={100}
                    placeholder="Add a video title"
                  />
                </div>
              )}
              {group && group.accounts.length > 1 && (
                <div className="netl">
                  <span className="stk" aria-hidden="true">
                    {group.accounts.slice(0, 3).map((a) => (
                      <Avatar
                        key={a.id}
                        name={accountDisplayName(a)}
                        size={16}
                        src={resolveAvatarUrl(a) || undefined}
                      />
                    ))}
                  </span>
                  <span className="grow">{usedForLine(group.platform, group.accounts.length)}</span>
                  <button
                    type="button"
                    className="cust"
                    aria-expanded={pillsOpen}
                    onClick={() => {
                      setCustOpen((c) => ({ ...c, [group.platform]: !pillsOpen }));
                      if (pillsOpen) pickSub(group.platform, "net");
                    }}
                  >
                    {pillsOpen ? "Use one caption for all" : "Customize for this account"}
                  </button>
                </div>
              )}
              {group && group.accounts.length > 1 && pillsOpen && (
                <div
                  className="subp"
                  role="tablist"
                  aria-label={`Caption for each ${groupLabel} ${networkNoun(group.platform, 1)}`}
                >
                  <a
                    role="tab"
                    tabIndex={0}
                    aria-selected={subKey === "net"}
                    className={subKey === "net" ? "on" : ""}
                    onClick={() => pickSub(group.platform, "net")}
                  >
                    {groupLabel} default
                  </a>
                  {group.accounts.map((a) => (
                    <a
                      role="tab"
                      tabIndex={0}
                      key={a.id}
                      aria-selected={subKey === a.id}
                      className={subKey === a.id ? "on" : ""}
                      onClick={() => pickSub(group.platform, a.id)}
                      title={
                        isOwn(a)
                          ? `Custom caption for ${accountDisplayName(a)}`
                          : `Uses your ${groupLabel} default`
                      }
                    >
                      <span
                        className={`dt ${isOwn(a) ? "f" : "h"}`}
                        aria-label={isOwn(a) ? "Has its own caption" : "Uses the network default"}
                      />
                      {accountDisplayName(a)}
                      {needsHandle(a, group.accounts) && (
                        <span className="hd">{accountHandle(a)}</span>
                      )}
                    </a>
                  ))}
                </div>
              )}
              {group &&
                (tabAccount ? (
                  tabUsesDefault ? (
                    <div className="uban">
                      <Info size={14} />
                      Using your {groupLabel} default. Start typing to customize for{" "}
                      {accountDisplayName(tabAccount)}.
                    </div>
                  ) : (
                    <div className="edh">
                      <span>Custom caption for {accountDisplayName(tabAccount)}</span>
                      <button type="button" className="rs" onClick={() => resetAccount(tabAccount)}>
                        Reset to {groupLabel} default
                      </button>
                    </div>
                  )
                ) : tabUsesDefault ? (
                  <div className="uban">
                    <Info size={14} />
                    Using your default caption. Start typing to customize for {groupLabel}.
                  </div>
                ) : (
                  <div className="edh">
                    <span>Custom caption for {groupLabel}</span>
                    <button
                      type="button"
                      className="rs"
                      onClick={() => resetNetwork(group.platform)}
                    >
                      Reset to default
                    </button>
                  </div>
                ))}
              {captionMode === "custom" && groups.length > 0 && !group && (
                <div className="edh">
                  <span>Used for any channel you don't customize</span>
                </div>
              )}
              <textarea
                ref={textarea}
                className={tabUsesDefault ? "is-default" : ""}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                rows={7}
                placeholder={
                  tabAccount
                    ? `Write a caption for ${accountDisplayName(tabAccount)}…`
                    : group
                      ? `Write a caption for ${groupLabel}…`
                      : "What do you want to share?"
                }
                aria-label={
                  tabAccount
                    ? `Caption for ${accountDisplayName(tabAccount)} (${groupLabel})`
                    : group
                      ? `Caption for ${groupLabel}`
                      : "Caption"
                }
              />
              {mediaTargets.length > 0 && sharedMedia.length > 0 ? (
                (() => {
                  const lead = mediaTargets[0];
                  const row = mediaRow(lead.id);
                  const on = new Set((row?.indices || []).map((i) => mediaKeyOf(sharedMedia[i])));
                  const picked = mediaTargets.some((a) =>
                    Array.isArray(mediaSelectionByAccount[a.id]),
                  );
                  const toggle = (item) => {
                    const mediaKey = mediaKeyOf(item);
                    const next = sharedMedia
                      .map(mediaKeyOf)
                      .filter((x) => (x === mediaKey ? !on.has(x) : on.has(x)));
                    mediaTargets.forEach((a) => setAccountMediaKeys(a.id, next));
                  };
                  return (
                    <div className="mst">
                      <div className="mh">
                        <span className="sm muted">
                          Media for {tabAccount ? accountDisplayName(tabAccount) : nameOf(lead)}
                          {!tabAccount && mediaTargets.length > 1
                            ? ` (all ${mediaTargets.length})`
                            : ""}{" "}
                          · tap to include or leave out
                        </span>
                        {picked && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() =>
                              mediaTargets.forEach((a) => setAccountMediaKeys(a.id, null))
                            }
                          >
                            Reset to default
                          </button>
                        )}
                      </div>
                      <div className="mts">
                        {sharedMedia.map((item, i) => (
                          <TickThumb
                            key={mediaKeyOf(item)}
                            item={item}
                            n={i + 1}
                            on={on.has(mediaKeyOf(item))}
                            onToggle={() => toggle(item)}
                          />
                        ))}
                        <button
                          type="button"
                          className="add"
                          aria-label="Add photos or videos"
                          disabled={!canAttachMedia}
                          onClick={() => fileInput.current?.click()}
                        >
                          {uploadBusy ? (
                            <LoaderCircle size={18} className="animate-spin" />
                          ) : (
                            <Plus size={18} />
                          )}
                        </button>
                      </div>
                      <input
                        ref={fileInput}
                        className="sr-only"
                        type="file"
                        disabled={!canAttachMedia}
                        accept="image/*,video/*"
                        multiple
                        onChange={(e) => {
                          addFiles(e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </div>
                  );
                })()
              ) : (
                <>
                  <div className="med">
                    {files.map((f, i) => (
                      <Thumb
                        key={`${f.name}-${f.lastModified}-${i}`}
                        item={f}
                        onEdit={() => onEditFile(f)}
                        onRemove={() => setFiles((c) => c.filter((_, j) => j !== i))}
                      />
                    ))}
                    {libraryMediaUrls.map((u) => (
                      <Thumb
                        key={u}
                        item={u}
                        onRemove={() => setLibraryMediaUrls((c) => c.filter((x) => x !== u))}
                      />
                    ))}
                    <button
                      type="button"
                      className="add"
                      aria-label="Add photos or videos"
                      disabled={!canAttachMedia}
                      onClick={() => fileInput.current?.click()}
                    >
                      {uploadBusy ? (
                        <LoaderCircle size={18} className="animate-spin" />
                      ) : (
                        <Plus size={18} />
                      )}
                    </button>
                    <input
                      ref={fileInput}
                      className="sr-only"
                      type="file"
                      disabled={!canAttachMedia}
                      accept="image/*,video/*"
                      multiple
                      onChange={(e) => {
                        addFiles(e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </div>
                </>
              )}
              <div className="tb">
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Add image or video"
                  disabled={!canAttachMedia}
                  title="Image / video"
                  onClick={() => fileInput.current?.click()}
                >
                  <ImageIcon size={17} />
                </button>
                <button
                  ref={emojiBtn}
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Emoji"
                  title="Emoji"
                  aria-expanded={emojiOpen}
                  onClick={() => setEmojiOpen((o) => !o)}
                >
                  <Smile size={17} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Insert hashtag"
                  title="Hashtag"
                  onClick={() => insert("#")}
                >
                  <Hash size={17} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  aria-label="Insert link"
                  title="Link"
                  onClick={() => insert("https://")}
                >
                  <Link2 size={17} />
                </button>
                <span style={{ position: "relative" }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm c2-ai"
                    aria-haspopup="menu"
                    aria-expanded={aiOpen}
                    onClick={() => {
                      setAiOpen((o) => !o);
                      setTplOpen(false);
                    }}
                  >
                    <Sparkles size={16} />
                    <span className="c2-d">AI</span>
                  </button>
                  {aiOpen && (
                    <div className="menu" role="menu">
                      {!tplOpen ? (
                        <>
                          <a role="menuitem" onClick={() => ai("rewrite")}>
                            <WandSparkles className="ico" />
                            Rewrite
                          </a>
                          <a role="menuitem" onClick={() => ai("grammar")}>
                            <SpellCheck className="ico" />
                            Fix grammar
                          </a>
                          <a role="menuitem" onClick={() => ai("hashtags")}>
                            <Hash className="ico" />
                            Suggest hashtags
                          </a>
                          <a role="menuitem" onClick={() => ai("shorten")}>
                            <Scissors className="ico" />
                            Shorten for X
                          </a>
                          <hr />
                          <a role="menuitem" onClick={() => setTplOpen(true)}>
                            <FileText className="ico" />
                            Insert template…
                          </a>
                        </>
                      ) : (
                        <>
                          {templates.map((t) => (
                            <a
                              role="menuitem"
                              key={t.name}
                              onClick={() => {
                                setValue(t.text);
                                setAiOpen(false);
                                setTplOpen(false);
                              }}
                            >
                              <FileText className="ico" />
                              {t.name}
                            </a>
                          ))}
                          <hr />
                          <a onClick={() => setTplOpen(false)}>← Back</a>
                        </>
                      )}
                    </div>
                  )}
                </span>
                <span className="grow" />
                <span
                  className={`cnt ${cntCls}`}
                  title={
                    strictest
                      ? tabAccount || group
                        ? `${netName(strictest)} limit`
                        : `${netName(strictest)} limit (strictest selected)`
                      : "Character count"
                  }
                >
                  {strictest && <ChannelTile platform={strictest.platform} size={16} />}
                  {len.toLocaleString()} / {limit.toLocaleString()}
                </span>
              </div>
            </div>
            {!group && strictest && selectedAccounts.length > 1 && (
              <p className="c2-lim">{netName(strictest)} has the shortest limit</p>
            )}
            {tabProblem && (
              <p className="c2-hint over" role="status">
                <AlertCircle size={14} />
                {tabProblem}
              </p>
            )}
            {captionMode !== "custom" && sameCount > 0 && (
              <div className="c2-sline">
                <span className="ics">
                  {selectedAccounts.map((a) => (
                    <ChannelTile key={a.id} platform={a.platform} size={14} />
                  ))}
                </span>
                Posting the same caption to {sameCount} channel{sameCount === 1 ? "" : "s"}
              </div>
            )}
            {strictest && cntCls && !group && (
              <p className={`c2-hint ${cntCls}`}>
                <AlertCircle size={14} />
                {len > limit
                  ? `${(len - limit).toLocaleString()} characters over on ${LABELS[strictest.platform]} (strictest limit).`
                  : `${(limit - len).toLocaleString()} characters left on ${LABELS[strictest.platform]} (strictest limit).`}
                {xAcc && strictest.platform === "x" && (
                  <>
                    {" "}
                    <a
                      onClick={() => {
                        changeCaptionMode("custom");
                        setTab("x");
                        setPreviewId(xAcc.id);
                      }}
                    >
                      Edit for X
                    </a>
                  </>
                )}
              </p>
            )}
            {selectedAccounts.length > 0 && (
              <div className="c2-opts">
                <button
                  type="button"
                  className="c2-opts-t"
                  aria-expanded={optsOpen}
                  onClick={() => setOptsOpen((o) => !o)}
                >
                  <Settings2 size={14} />
                  Channel options
                  <ChevronDown
                    size={14}
                    style={{ transform: optsOpen ? "rotate(180deg)" : "none" }}
                  />
                </button>
                {optsOpen && (
                  <div className="co">
                    <p className="co-note">Choose a format for each account.</p>
                    <div className="co-grid">
                        {groups.flatMap((group) => group.accounts).map((a) => {
                          const format = formatForAccount(a);
                          const singleInstagramVideo =
                            a.platform === "instagram" && isSingleVideo(mediaRow(a.id)?.infos);
                          return (
                            <div key={a.id} className="co-r">
                              <span className="co-a">
                                <AccountIdentity account={a} size={36} handle={true} />
                                {isCustomized(a) && <span className="tag">Custom caption</span>}
                              </span>
                              <ChannelFormatSelector
                                variant="plain"
                                account={a}
                                format={format}
                                disabledFormat={singleInstagramVideo ? "Post" : undefined}
                                note={
                                  singleInstagramVideo && format === "Reel / Video"
                                    ? "Also shown in feed"
                                    : undefined
                                }
                                onSelect={(f) => setAccountFormat(a.id, f)}
                              />
                              <PlatformSettingsPopover
                                compact
                                account={a}
                                settings={platformSettingsByAccount[a.id] || {}}
                                onChange={setPlatformSetting}
                                open={settingsOpen === a.id}
                                onToggle={() => setSettingsOpen((c) => (c === a.id ? "" : a.id))}
                              />
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          {showIssues && (
            <section className="mp c2-issues" aria-label="Post issues">
              <div className="c2-issues-head">
                <AlertCircle size={17} aria-hidden="true" />
                <strong role="status">{issueCount} {issueCount === 1 ? "issue" : "issues"} to fix</strong>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  ref={issuesToggle}
                  aria-controls={issuesId}
                  aria-expanded={issuesOpen}
                  onClick={() => setIssuesOpen((open) => !open)}
                >
                  {issuesOpen ? "Hide issues" : "View issues"}
                </button>
              </div>
              <div id={issuesId} hidden={!issuesOpen}>
                <ul className="c2-issues-list">
                  {warnGroups.map((group) => {
                    const missingCaption = group.key === "__caption";
                    const missingTitle = group.key === "Add a YouTube video title.";
                    const captionIssue = missingCaption || group.title.startsWith("Caption is over");
                    return (
                      <li key={group.key}>
                        <span>
                          <strong>{missingCaption ? "Add a caption" : group.title}</strong>
                          {missingCaption && group.accounts.length < channelCount ? (
                            <small>{group.accounts.map((account) =>
                              `${accountDisplayName(account)} (${netName(account)})`
                            ).join(", ")}</small>
                          ) : !missingCaption && group.detail ? (
                            <small>{group.detail}</small>
                          ) : null}
                        </span>
                        {missingTitle && (
                          <button type="button" className="btn btn-secondary btn-sm"
                            onClick={editVideoTitle}>
                            Add title
                          </button>
                        )}
                        {captionIssue && (
                          <button type="button" className="btn btn-secondary btn-sm"
                            onClick={() => editCaption(group.accounts[0])}>
                            {missingCaption ? "Add caption" : "Edit caption"}
                          </button>
                        )}
                      </li>
                    );
                  })}
                  {mediaErrors.map((group) => (
                    <li key={group.key}>
                      <span>{group.message}</span>
                      {group.addMedia && (
                        <button type="button" className="btn btn-secondary btn-sm"
                          disabled={!canAttachMedia || uploadBusy}
                          onClick={() => fileInput.current?.click()}>
                          Add media
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {canChooseMedia && (
                  <div className="c2-issues-actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={(event) => {
                      fixTrigger.current = event.currentTarget;
                      setSheetOpen(true);
                    }}>
                      Choose media
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}
          {mediaNotes.length > 0 && (
            <div className="c2-notes">
              {mediaNotes.map((n, i) => (
                <p key={`mn-${n.account.id}-${i}`} className="sm muted">
                  {nameOf(n.account)}: {n.text}
                </p>
              ))}
            </div>
          )}
          {sheetOpen && (
            <FixSheet
              rows={mediaReport}
              items={sharedMedia}
              returnFocus={fixTrigger}
              onCancel={() => setSheetOpen(false)}
              onApply={applyFix}
              onAddMedia={() => fileInput.current?.click()}
              nameOf={(a) => accountDisplayName(a)}
              renderAvatar={(a) => <IdAvatar account={a} size={36} />}
            />
          )}
          <PublishBar
            blocked={block.blocked}
            blockHint=""
            mode={publishMode}
            date={date}
            setDate={setDate}
            time={time}
            setTime={setTime}
            timeZone={timeZone}
            setTimeZone={setTimeZone}
            timezones={timezones}
            minDate={minDate}
            selectedAccounts={selectedAccounts}
            onSetupQueue={onSetupQueue}
            queue={queueSlot}
            bestTime={bestTime}
            postingTimes={postingTimes}
          />
        </form>
        <aside className="c2-pv">
          {selectedAccounts.length ? (
            <>
              <div className="apv" role="tablist" aria-label="Preview account">
                {selectedAccounts.map((a) => {
                  const on = previewAccount?.id === a.id;
                  return (
                    <a
                      role="tab"
                      aria-selected={on}
                      tabIndex={0}
                      key={a.id}
                      className={on ? "on" : ""}
                      onClick={() => setPreviewId(a.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPreviewId(a.id);
                        }
                      }}
                      aria-label={`${accountDisplayName(a)} ${accountHandle(a)} on ${netName(a)}`}
                    >
                      <IdAvatar account={a} size={28} />
                      <span className="tip" role="tooltip">
                        <b>{accountDisplayName(a)}</b>
                        <span>
                          {accountHandle(a)} · {netName(a)}
                        </span>
                      </span>
                    </a>
                  );
                })}
              </div>
              {previewAccount && (
                <PostPreview
                  account={previewAccount}
                  caption={captionForAccount(previewAccount)}
                  media={mediaForAccount(previewAccount)}
                  title={title}
                  format={formatForAccount(previewAccount)}
                  settings={platformSettingsByAccount[previewAccount.id] || {}}
                  igCrop={igCropByAccount[previewAccount.id] || null}
                  onIgCrop={onIgCrop ? (next) => onIgCrop(previewAccount, next) : undefined}
                />
              )}
            </>
          ) : (
            <div className="c2-pv-empty sm muted">Select a channel to see a preview.</div>
          )}
        </aside>
      </div>
      <EmojiPicker
        open={emojiOpen}
        anchorRef={emojiBtn}
        recent={recentEmojis}
        onSelect={(em) => {
          insert(em);
          setRecentEmojis((r) => [em, ...r.filter((x) => x !== em)].slice(0, 16));
        }}
        onClose={() => setEmojiOpen(false)}
      />
    </section>
  );
}
