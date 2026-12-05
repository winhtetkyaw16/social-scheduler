// Small SVG charts for the blue-slate screens. Colours come from CSS variables.
import React, { useEffect, useRef, useState } from "react";
import { compact } from "./accountStats.js";

/** Line chart with soft area fill, y gridlines and a few x labels. */
export function LineChart({
  points = [],
  prev = null,
  color = "var(--chart)",
  height = 180,
  format = compact,
  xLabel = (t) => new Date(t).toLocaleDateString([], { day: "numeric", month: "short" }),
}) {
  // Draw at the real pixel width so text and lines are never stretched.
  const box = useRef(null);
  const [W, setW] = useState(640);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      if (w > 0) setW(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height;
  const padL = 40;
  const padR = 12;
  const padT = 12;
  const padB = 24;
  const values = [...points.map((p) => p.value), ...(prev || []).map((p) => p.value)];
  const max = Math.max(1, ...values);
  const nice = (() => {
    const pow = 10 ** Math.floor(Math.log10(max));
    const n = Math.ceil(max / pow);
    return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
  })();
  const n = Math.max(1, points.length - 1);
  const x = (i) => padL + (i / n) * (W - padL - padR);
  const y = (v) => padT + (1 - v / nice) * (H - padT - padB);
  const path = (list) => list.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const ticks = [0, 0.5, 1].map((f) => f * nice);
  const labelEvery = Math.max(1, Math.ceil(points.length / 5));
  return (
    <div ref={box} className="bs-chart-box" style={{ height: H }}>
    <svg className="bs-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Chart">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} className="bs-chart-grid" />
          <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="bs-chart-axis">
            {format(t)}
          </text>
        </g>
      ))}
      {points.map((p, i) =>
        i % labelEvery === 0 || i === points.length - 1 ? (
          <text
            key={p.t ?? i}
            x={x(i)}
            y={H - 6}
            textAnchor={i === points.length - 1 ? "end" : i === 0 ? "start" : "middle"}
            className="bs-chart-axis"
          >
            {xLabel(p.t)}
          </text>
        ) : null,
      )}
      {points.length > 1 ? (
        <>
          <path
            d={`${path(points)} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`}
            style={{ fill: color, opacity: 0.08 }}
          />
          {prev && prev.length > 1 ? <path d={path(prev)} className="bs-chart-prev" /> : null}
          <path d={path(points)} style={{ stroke: color }} className="bs-chart-line" />
          <circle
            cx={x(points.length - 1)}
            cy={y(points[points.length - 1].value)}
            r="4"
            className="bs-chart-dot"
            style={{ stroke: color }}
          />
        </>
      ) : null}
    </svg>
    </div>
  );
}

/** Vertical bars with value labels on top and a label underneath. */
export function Bars({ items = [], color = "var(--chart)", height = 120 }) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <div className="bs-bars" style={{ height }}>
      {items.map((item, i) => (
        <div className="bs-bar" key={item.key ?? i}>
          <span className="bs-bar-v">{item.value}</span>
          <span className="bs-bar-track">
            <i style={{ height: `${Math.max(item.value ? 4 : 0, (item.value / max) * 100)}%`, background: item.color || color, opacity: item.faded ? 0.45 : 1 }} />
          </span>
          <span className="bs-bar-l">{item.label}</span>
        </div>
      ))}
    </div>
  );
}

/** A segmented horizontal bar, e.g. "Where it came from" by network. */
export function SegBar({ parts = [] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div className="bs-segbar" role="img" aria-label="Share by network">
      {parts.map((p) => (
        <i key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />
      ))}
    </div>
  );
}
