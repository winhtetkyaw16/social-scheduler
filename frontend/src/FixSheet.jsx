// Choose the media that will go to each account.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useObjectUrl } from "./objectUrl.js";
import { Check, ChevronDown, Play, X as XIcon } from "lucide-react";
import ModalPortal from "./ModalPortal.jsx";
import { focusNoScroll } from "./scrollLock.js";
import { buildFixPlan, fmtDuration, indicesForChoice, planResult, togglePick } from "./fixPlan.js";

const FOCUSABLE =
  'button:not([disabled]),[href],input:not([disabled]),[tabindex]:not([tabindex="-1"]),summary';
const isVideoItem = (item) =>
  typeof item === "string"
    ? /\.(mp4|mov|webm|m4v)(\?|$)/i.test(item)
    : String(item?.type || "").startsWith("video/");

/** Real preview: image, or a video frame with a play icon and duration. */
function Prev({ item, info, on, tick, onClick, label, radio = false }) {
  const url = useObjectUrl(item);
  const vid = isVideoItem(item);
  const body = (
    <>
      {url &&
        (vid ? (
          <video src={`${url}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" />
        ) : (
          <img src={url} alt="" draggable={false} />
        ))}
      {vid && (
        <span className="pl" aria-hidden="true">
          <Play size={10} fill="currentColor" />
        </span>
      )}
      {vid && fmtDuration(info?.duration) && (
        <span className="du">{fmtDuration(info.duration)}</span>
      )}
      {tick && (
        <span className={`tk${on ? " on" : ""}`} aria-hidden="true">
          {on && <Check size={10} strokeWidth={3} />}
        </span>
      )}
    </>
  );
  if (onClick)
    return (
      <button
        type="button"
        className={`fxt${on ? "" : " off"}`}
        role={radio ? "radio" : "checkbox"}
        aria-checked={on}
        aria-label={label}
        onClick={onClick}
      >
        {body}
      </button>
    );
  return <i className="fxt">{body}</i>;
}

function Strip({ items, infos, indices }) {
  const shown = indices.slice(0, 3);
  return (
    <span className="th" aria-hidden="true">
      {shown.map((i) => (
        <Prev key={i} item={items[i]} info={infos[i]} />
      ))}
      {indices.length > shown.length && <i className="more">+{indices.length - shown.length}</i>}
    </span>
  );
}

/** Photos | Video (| GIF) segmented control: radiogroup with arrow keys. */
function Seg({ options, value, onChange, label }) {
  const refs = useRef([]);
  const move = (e, i) => {
    const d =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + options.length) % options.length;
    onChange(options[n]);
    focusNoScroll(refs.current[n]);
  };
  return (
    <span className="sg" role="radiogroup" aria-label={label}>
      {options.map((o, i) => (
        <button
          key={o}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={value === o}
          tabIndex={value === o ? 0 : -1}
          className={value === o ? "on" : ""}
          onClick={() => onChange(o)}
          onKeyDown={(e) => move(e, i)}
        >
          {o}
        </button>
      ))}
    </span>
  );
}

/**
 * Media chooser. rows = mediaReport rows. Apply hands { selections, skip, count } to onApply.
 * renderAvatar(account) and nameOf(account) let the composer supply its identity components.
 */
export default function FixSheet({
  rows,
  items,
  onApply,
  onCancel,
  onAddMedia,
  renderAvatar,
  nameOf,
  returnFocus,
}) {
  // Start from the per-account picks already saved in the composer (e.g. which video goes to Facebook).
  const [ov, setOv] = useState(() =>
    Object.fromEntries(
      rows
        .filter((r) => r.picked && Array.isArray(r.indices))
        .map((r) => [
          r.account.id,
          {
            indices: r.indices,
            video: r.indices.find((i) => r.sharedInfos?.[i]?.kind === "video"),
          },
        ]),
    ),
  );
  const [pick, setPick] = useState(null); // { id, sel }
  const box = useRef(null);
  const closeBtn = useRef(null);
  const input = useMemo(
    () =>
      rows.map((r) => ({
        account: r.account,
        format: r.format,
        infos: r.sharedInfos,
        problems: r.check.problems.length,
      })),
    [rows],
  );
  const plan = useMemo(() => buildFixPlan(input, ov), [input, ov]);
  const infosOf = (id) => input.find((r) => r.account.id === id)?.infos || [];

  useEffect(() => {
    const trigger = returnFocus?.current || document.activeElement;
    focusNoScroll(closeBtn.current);
    return () => {
      if (trigger && typeof trigger.focus === "function")
        window.setTimeout(() => focusNoScroll(trigger), 0);
    };
  }, []);
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onCancel();
      return;
    }
    if (e.key !== "Tab" || !box.current) return;
    const f = [...box.current.querySelectorAll(FOCUSABLE)].filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (!f.length) return;
    const first = f[0],
      last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      focusNoScroll(last);
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      focusNoScroll(first);
    }
  };
  const set = (id, patch) => setOv((o) => ({ ...o, [id]: { ...(o[id] || {}), ...patch } }));

  const row = (e) => {
    const id = e.account.id,
      infos = infosOf(id),
      name = nameOf(e.account);
    const open = pick?.id === id;
    const showVideoPicker = e.picker?.kind === "video";
    const showItemPicker = e.picker && !showVideoPicker &&
      (e.picker.kind !== "x4" || e.choice === "Photos");
    const omitted = infos.length - e.indices.length;
    const mediaLabel = e.empty ? "Media required" : e.line2;
    const addLabel = e.platform === "youtube" || ["Reel / Video", "Short"].includes(e.format)
      ? "Add video"
      : "Add media";

    return (
      <article className={`fr${e.skipped ? " skip" : ""}`} key={id}>
        <div className="media-account">
          {renderAvatar(e.account)}
          <div className="media-account-name">
            <strong>{name}</strong>
            <span>{e.identity}</span>
          </div>
          <span className={`media-result${e.empty ? " needs-media" : ""}`}>{mediaLabel}</span>
        </div>
        {!e.skipped && (e.indices.length > 0 || e.empty || e.options.length > 0 || showItemPicker) && (
          <div className="media-choice">
            <div className="media-preview">
              {showVideoPicker ? (
                <span className="th fxv" role="radiogroup" aria-label={`Choose a video for ${name}`}>
                  {e.picker.items.map((i, n) => {
                    const duration = fmtDuration(infos[i]?.duration);
                    return (
                      <Prev
                        key={i}
                        item={items[i]}
                        info={infos[i]}
                        tick
                        radio
                        on={e.picker.chosen === i}
                        label={`Video ${n + 1}${duration ? `, ${duration}` : ""}`}
                        onClick={() => set(id, { video: i, indices: [i] })}
                      />
                    );
                  })}
                </span>
              ) : (
                e.indices.length > 0 && <Strip items={items} infos={infos} indices={e.indices} />
              )}
              {omitted > 0 && !e.empty && (
                <span className="media-omitted">{omitted} {omitted === 1 ? "item" : "items"} left out</span>
              )}
            </div>
            <div className="ctl">
              {e.options.length > 0 && (
                <Seg
                  label={`Media for ${name}`}
                  options={e.options}
                  value={e.choice}
                  onChange={(choice) => {
                    if (open) setPick(null);
                    set(id, {
                      indices: indicesForChoice(e.platform, infos, choice, {
                        xPhotos: ov[id]?.xPhotos,
                        video: ov[id]?.video,
                      }),
                    });
                  }}
                />
              )}
              {showItemPicker && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  aria-expanded={open}
                  onClick={() =>
                    setPick(
                      open ? null : { id, sel: e.indices.filter((i) => e.picker.items.includes(i)) },
                    )
                  }
                >
                  {e.picker.kind === "x4" ? "Select photos" : "Select items"}
                </button>
              )}
              {e.empty && (
                <>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={onAddMedia}>
                    {addLabel}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
                    if (open) setPick(null);
                    set(id, { skip: true });
                  }}>
                    Skip account
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {e.skipped && (
          <button type="button" className="btn btn-secondary btn-sm media-undo"
            onClick={() => set(id, { skip: false })}>
            Undo skip
          </button>
        )}
        {!e.empty && !e.skipped && !e.indices.length && omitted > 0 && (
          <p className="media-text-only">Only the caption will be posted.</p>
        )}
        {open && !e.skipped && showItemPicker && (
          <div className="pk" role="group" aria-label={`Pick items for ${name}`}>
            <div className="ph">
              <b>
                {e.picker.kind === "x4" ? "Select photos" : "Select items"}
              </b>
              <span>
                {pick.sel.length} selected · limit {e.picker.limit}
              </span>
            </div>
            <div className="pg">
              {e.picker.items.map((i) => (
                <Prev
                  key={i}
                  item={items[i]}
                  info={infos[i]}
                  tick
                  on={pick.sel.includes(i)}
                  label={`Item ${i + 1}`}
                  onClick={() =>
                    setPick((p) => ({ ...p, sel: togglePick(p.sel, i, e.picker.limit) }))
                  }
                />
              ))}
            </div>
            <div className="pa">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPick(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-grad btn-sm"
                onClick={() => {
                  set(
                    id,
                    e.picker.kind === "x4"
                      ? { xPhotos: pick.sel, indices: pick.sel }
                      : { indices: pick.sel },
                  );
                  setPick(null);
                }}
              >
                Use selection
              </button>
            </div>
          </div>
        )}
      </article>
    );
  };

  const total = plan.counts.total;
  return (
    <ModalPortal inner="c2">
      <div
        className="fx media-chooser"
        onClick={(ev) => {
          if (ev.target === ev.currentTarget) onCancel();
        }}
        onKeyDown={onKey}
      >
        <div
          className="bx"
          ref={box}
          role="dialog"
          aria-modal="true"
          aria-labelledby="fx-title"
        >
          <header className="fh">
            <div>
              <h3 id="fx-title">Choose media</h3>
              <p>Choose what to post on each account.</p>
            </div>
            <button
              type="button"
              ref={closeBtn}
              className="x"
              aria-label="Close"
              onClick={onCancel}
            >
              <XIcon size={18} />
            </button>
          </header>
          <div className="fb" role="region" aria-label="Account media" tabIndex={0}>
            {plan.changing.map(row)}
            {plan.unchanged.length > 0 && (
              <details className="nc">
                <summary>
                  <span className="grow">Accounts with no changes</span>
                  <span className="media-unchanged-count">{plan.unchanged.length}</span>
                  <ChevronDown size={16} aria-hidden="true" />
                </summary>
                {plan.unchanged.map(row)}
              </details>
            )}
          </div>
          <div className="ff">
            <p>{total} {total === 1 ? "account" : "accounts"} selected</p>
            <button type="button" className="btn btn-secondary fc" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-grad fa"
              disabled={!total}
              onClick={() => onApply(planResult(plan))}
            >
              Apply choices
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
