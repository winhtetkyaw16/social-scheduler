// Channel dropdown with each network's logo (replaces native channel <select>s). Default shows an
// "All channels" row; includeAll={false} is the one-network picker (e.g. Posting times). size="sm" is 28px.
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, LayoutGrid } from "lucide-react";
import { ChannelTile } from "../sc/ui.jsx";
import { modalLayerClass } from "../modalLayer.js";
import { menuPlacement } from "../menuPlacement.js";
import { channelFilterMove, channelFilterOptions } from "./channelFilterModel.js";

const MENU_W = 208;

function OptionIcon({ value }) {
  return (
    <span className="cf-ico" aria-hidden="true">
      {value === "all" ? <LayoutGrid size={11} strokeWidth={2} /> : <ChannelTile platform={value} size={16} />}
    </span>
  );
}

export default function ChannelFilter({
  value = "all",
  onChange,
  platforms = [],
  label = "Filter by channel",
  includeAll = true,
  size = "md",
  className = "",
}) {
  const options = useMemo(() => channelFilterOptions(platforms, { includeAll }), [platforms, includeAll]);
  const selectedIndex = Math.max(0, options.findIndex((o) => o.value === value));
  const selected = options[selectedIndex] || { value: value || "all", label: "All channels" };
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(selectedIndex);
  const [pos, setPos] = useState(null);
  const btnRef = useRef(null);
  const listRef = useRef(null);
  const baseId = useId();

  const openList = () => {
    setActive(selectedIndex);
    setOpen(true);
  };
  const close = (focusButton) => {
    setOpen(false);
    if (focusButton) btnRef.current?.focus();
  };
  const choose = (i) => {
    const opt = options[i];
    if (opt && opt.value !== value) onChange?.(opt.value);
    close(true);
  };

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return undefined;
    }
    function place() {
      const b = btnRef.current;
      if (!b) return;
      const h = listRef.current?.offsetHeight || options.length * 32 + 8;
      setPos(menuPlacement(b.getBoundingClientRect(), MENU_W, h, window.innerWidth, window.innerHeight, 4, 8, "left"));
    }
    place();
    const onScroll = (e) => {
      if (listRef.current && listRef.current.contains(e.target)) return;
      setOpen(false);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (listRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, [open]);

  // Focus the list once it is placed (a hidden element can't take focus).
  const placed = !!pos;
  useEffect(() => {
    if (open && placed) listRef.current?.focus({ preventScroll: true });
  }, [open, placed]);
  // Keys work while the list is open wherever focus is (list or the button).
  const keyRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => keyRef.current?.(e);
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const onButtonKey = (e) => {
    if (open) return;
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      openList();
    }
  };
  const onListKey = (e) => {
    const next = channelFilterMove(active, e.key, options.length);
    if (next != null) {
      e.preventDefault();
      setActive(next);
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      close(false);
    }
  };
  keyRef.current = onListKey;

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={`db-filter cf-btn${size === "sm" ? " cf-sm" : ""}${className ? ` ${className}` : ""}`}
        aria-label={`${label}: ${selected.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${baseId}-list` : undefined}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onButtonKey}
      >
        <OptionIcon value={selected.value} />
        <span className="cf-label">{selected.label}</span>
        <ChevronDown size={14} strokeWidth={1.75} />
      </button>
      {open &&
        createPortal(
          <div className={modalLayerClass(document, "sc-row-menu-layer")}>
            <div
              ref={listRef}
              id={`${baseId}-list`}
              className="cf-menu"
              role="listbox"
              tabIndex={-1}
              aria-label={label}
              aria-activedescendant={`${baseId}-o${active}`}
              style={{
                position: "fixed",
                width: MENU_W,
                left: pos?.left ?? -9999,
                top: pos?.top ?? 0,
                visibility: pos ? "visible" : "hidden",
              }}
            >
              {options.map((o, i) => (
                <div
                  key={o.value}
                  id={`${baseId}-o${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={o.value === selected.value}
                  className={`cf-opt${i === active ? " is-active" : ""}${o.value === selected.value ? " is-on" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => choose(i)}
                >
                  <OptionIcon value={o.value} />
                  <span className="cf-label">{o.label}</span>
                  {o.value === selected.value ? <Check className="cf-check" size={14} strokeWidth={2} aria-hidden="true" /> : null}
                </div>
              ))}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
