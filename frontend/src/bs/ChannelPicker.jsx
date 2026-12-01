// "Posting to N channels" card for Create post: channel chips, Select all / Clear all with Undo,
// a groups menu and the Create / Manage group dialog. Groups live in this browser (channelGroups.js).
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, Settings2, Trash2, X } from "lucide-react";
import ModalPortal from "../ModalPortal.jsx";
import useBodyScrollLock from "../useBodyScrollLock.js";
import { ConfirmDialog } from "./ConfirmDialog.jsx";
import { deleteGroupCopy } from "./confirmCopy.js";
import { IdAvatar, accountDisplayName, accountHandle } from "../sc/ui.jsx";
import { networkLabel } from "../accountCaptions.js";
import { loadGroups, matchingGroup, saveGroups, togglesFor, upsertGroup } from "./channelGroups.js";

export function chipSubline(account) {
  if (!account) return "";
  if (account.platform === "facebook") return "Facebook Page";
  if (account.platform === "linkedin") {
    const kind = String(account.account_type || "").toLowerCase();
    return kind.includes("org") || kind.includes("company") || kind.includes("page") ? "Company page" : "Profile";
  }
  return accountHandle(account) || networkLabel(account.platform);
}

function Stack({ accounts, max = 5 }) {
  return (
    <span className="cp-stack" aria-hidden="true">
      {accounts.slice(0, max).map((a) => (
        <IdAvatar key={a.id} account={a} size={22} />
      ))}
      {accounts.length > max ? <span className="cp-more">+{accounts.length - max}</span> : null}
    </span>
  );
}

export function GroupDialog({ accounts, groups, initial, onClose, onSave, onDelete }) {
  useBodyScrollLock(true);
  const [mode, setMode] = useState(initial?.mode || "create");
  const [editId, setEditId] = useState(initial?.group?.id || "");
  const [name, setName] = useState(initial?.group?.name || "");
  const [ids, setIds] = useState(initial?.group?.accountIds || initial?.ids || []);
  const [error, setError] = useState("");
  const [askDelete, setAskDelete] = useState(null);
  const input = useRef(null);
  useEffect(() => {
    if (mode !== "manage") input.current?.focus();
  }, [mode]);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const toggle = (id) => setIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const save = () => {
    const result = onSave({ id: editId || undefined, name, accountIds: ids });
    if (result?.error) setError(result.error);
  };
  const title = mode === "manage" ? "Manage groups" : editId ? "Edit group" : "Create group";
  return (
    <ModalPortal>
      <div className="cp-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
        <div className="cp-modal" role="dialog" aria-modal="true" aria-label={title}>
          <div className="cp-mh">
            <h2>{title}</h2>
            <button type="button" className="bs-ibtn" aria-label="Close" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
          {askDelete &&
            (() => {
              const copy = deleteGroupCopy(askDelete.name, askDelete.accountIds.length);
              return (
                <ConfirmDialog
                  title={copy.title}
                  body={copy.body}
                  confirmLabel={copy.confirm}
                  busyLabel={copy.busy}
                  onCancel={() => setAskDelete(null)}
                  onConfirm={() => {
                    onDelete(askDelete.id);
                    setAskDelete(null);
                  }}
                />
              );
            })()}
          {mode === "manage" ? (
            <div className="cp-mb">
              {groups.length ? (
                <div className="cp-list">
                  {groups.map((g) => (
                    <div className="cp-row" key={g.id}>
                      <Stack accounts={accounts.filter((a) => g.accountIds.includes(a.id))} max={4} />
                      <span className="cp-gt">
                        <b>{g.name}</b>
                        <span>
                          {g.accountIds.length} channel{g.accountIds.length === 1 ? "" : "s"}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => {
                          setMode("create");
                          setEditId(g.id);
                          setName(g.name);
                          setIds(g.accountIds);
                          setError("");
                        }}
                      >
                        Edit
                      </button>
                      <button type="button" className="bs-ibtn" aria-label={`Delete ${g.name}`} onClick={() => setAskDelete(g)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bs-na">
                  <b>No groups yet</b>
                  <span>Groups let you pick the same channels in one click.</span>
                </div>
              )}
            </div>
          ) : (
            <div className="cp-mb">
              <label className="cp-label" htmlFor="cp-name">
                Group name
              </label>
              <input
                id="cp-name"
                ref={input}
                className="input"
                value={name}
                maxLength={40}
                placeholder="Give this group a name"
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    save();
                  }
                }}
              />
              <span className="cp-label">Channels</span>
              <div className="cp-list">
                {accounts.map((a) => (
                  <label className="cp-row cp-pick" key={a.id}>
                    <input type="checkbox" checked={ids.includes(a.id)} onChange={() => toggle(a.id)} />
                    <IdAvatar account={a} size={28} />
                    <b className="grow">{accountDisplayName(a)}</b>
                    <span className="muted sm">{chipSubline(a)}</span>
                  </label>
                ))}
              </div>
              {error ? (
                <p className="cp-err" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          )}
          <div className="cp-mf">
            {mode === "manage" ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setMode("create");
                    setEditId("");
                    setName("");
                    setIds([]);
                  }}
                >
                  <Plus size={14} /> Create group
                </button>
                <button type="button" className="btn btn-primary" onClick={onClose}>
                  Done
                </button>
              </>
            ) : (
              <>
                <button type="button" className="btn btn-secondary" onClick={onClose}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" disabled={!name.trim() || !ids.length} onClick={save}>
                  Save group
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export default function ChannelPicker({ accounts = [], selectedIds = [], toggleAccount, connect }) {
  const active = useMemo(() => accounts.filter((a) => a.is_active), [accounts]);
  const [groups, setGroups] = useState(() => loadGroups(accounts));
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [dialog, setDialogState] = useState(null);
  const setDialog = (d) => setDialogState(d ? { ...d, n: Date.now() + Math.random() } : null);
  const [undo, setUndo] = useState(null);
  const wrap = useRef(null);
  useEffect(() => setGroups(loadGroups(accounts)), [accounts]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  const selected = selectedIds.filter((id) => active.some((a) => a.id === id));
  const allOn = active.length > 0 && selected.length === active.length;
  const current = matchingGroup(groups, selected);
  const currentName = allOn ? "All channels" : groups.find((g) => g.id === current)?.name || "Groups";

  const applyIds = (target, label) => {
    const before = [...selected];
    togglesFor(selected, target).forEach((id) => toggleAccount(id));
    setUndo(label ? { before, label } : null);
  };
  const persist = (next) => {
    setGroups(next);
    saveGroups(next);
  };
  const shown = [
    ...(active.length ? [{ id: "__all", name: "All channels", accountIds: active.map((a) => a.id) }] : []),
    ...groups,
  ].filter((g) => g.name.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="card cp">
      <div className="cp-head">
        <h2>
          Posting to {selected.length} channel{selected.length === 1 ? "" : "s"}
        </h2>
        <div className="cp-tools" ref={wrap}>
          <button
            type="button"
            className={`cp-trigger${open ? " open" : ""}`}
            data-bs="group-trigger"
            aria-expanded={open}
            aria-haspopup="menu"
            onClick={() => setOpen((o) => !o)}
            disabled={!active.length}
          >
            {currentName}
            <ChevronDown size={14} />
          </button>
          {open ? (
            <div className="cp-pop" role="menu">
              <label className="cp-search">
                <Search size={14} />
                <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search groups" aria-label="Search groups" />
              </label>
              <div className="cp-plist">
                {shown.map((g) => {
                  const on = g.id === "__all" ? allOn : g.id === current;
                  const accs = active.filter((a) => g.accountIds.includes(a.id));
                  return (
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={on}
                      className={`cp-prow${on ? " on" : ""}`}
                      key={g.id}
                      onClick={() => {
                        applyIds(g.accountIds, `${g.name} selected`);
                        setOpen(false);
                      }}
                    >
                      <Stack accounts={accs} />
                      <span className="cp-gt">
                        <b>{g.name}</b>
                        <span>
                          {accs.length} channel{accs.length === 1 ? "" : "s"}
                        </span>
                      </span>
                      {on ? <Check size={16} className="cp-ck" /> : null}
                    </button>
                  );
                })}
                {!shown.length ? <p className="cp-none">No groups match “{q}”.</p> : null}
              </div>
              <div className="cp-pfoot">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    setDialog({ mode: "create", ids: selected });
                  }}
                >
                  <Plus size={16} /> Create group
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    setDialog({ mode: "manage" });
                  }}
                >
                  <Settings2 size={16} /> Manage groups
                </button>
              </div>
            </div>
          ) : null}
          {active.length ? (
            <button
              type="button"
              className="bs-link"
              onClick={() =>
                allOn
                  ? applyIds([], "All channels cleared")
                  : applyIds(
                      active.map((a) => a.id),
                      `All ${active.length} channels selected`,
                    )
              }
            >
              {allOn ? "Clear all" : "Select all"}
            </button>
          ) : null}
        </div>
      </div>
      <div className="cp-chips" aria-label="Publish to">
        {active.map((a) => {
          const on = selectedIds.includes(a.id);
          return (
            <button
              type="button"
              key={a.id}
              className={`cp-chip${on ? " on" : ""}`}
              aria-pressed={on}
              onClick={() => {
                setUndo(null);
                toggleAccount(a.id);
              }}
              title={`${accountDisplayName(a)} · ${chipSubline(a)} · ${networkLabel(a.platform)}`}
            >
              <IdAvatar account={a} size={28} />
              <span className="cp-ct">
                <b>{accountDisplayName(a)}</b>
                <span>{chipSubline(a)}</span>
              </span>
              {on ? <Check size={14} className="cp-ck" /> : null}
            </button>
          );
        })}
        <button type="button" className="cp-add" onClick={() => connect()}>
          <Plus size={14} /> {active.length ? "Add channel" : "Connect a channel"}
        </button>
      </div>
      {undo ? (
        <div className="cp-undo" role="status">
          {undo.label}
          <span className="sep" />
          <button
            type="button"
            className="bs-link"
            onClick={() => {
              applyIds(undo.before, "");
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
      {dialog ? (
        <GroupDialog
          key={dialog.n}
          accounts={active}
          groups={groups}
          initial={dialog}
          onClose={() => setDialog(null)}
          onDelete={(id) => persist(groups.filter((g) => g.id !== id))}
          onSave={(draft) => {
            const result = upsertGroup(groups, draft);
            if (result.error) return result;
            persist(result.groups);
            if (dialog.mode === "create" && !draft.id) applyIds(result.group.accountIds, "");
            setDialog(dialog.mode === "manage" || draft.id ? { mode: "manage" } : null);
            return result;
          }}
        />
      ) : null}
    </div>
  );
}
