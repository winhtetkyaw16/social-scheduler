import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createScrollLock, focusNoScroll, cleanFbHash, revealInScroller } from "./scrollLock.js";

const fakeEnv = () => {
  const calls = [];
  const body = { style: { overflow: "", position: "", top: "", paddingRight: "" } };
  const html = { style: { overflow: "", scrollBehavior: "smooth" }, clientWidth: 985 };
  const win = {
    scrollY: 420,
    scrollX: 0,
    innerWidth: 1000,
    getComputedStyle: () => ({ paddingRight: "0px" }),
    scrollTo: (x, y) => {
      calls.push([x, y]);
      win.scrollY = y;
    },
  };
  return { doc: { body, documentElement: html }, win, calls };
};

test("locks with overflow hidden only: never position:fixed, never moves the page", () => {
  const e = fakeEnv();
  const l = createScrollLock(() => e);
  l.lock();
  assert.equal(l.savedY(), 420);
  assert.equal(e.doc.body.style.position, "");
  assert.equal(e.doc.body.style.top, "");
  // fix15: only <html> is locked; an overflow:hidden <body> would become its own scroller and the
  // sticky header/sidebar would slide out of view while a side panel is open.
  assert.equal(e.doc.body.style.overflow, "");
  assert.equal(e.doc.documentElement.style.overflow, "hidden");
  assert.equal(e.doc.documentElement.style.scrollBehavior, "auto");
  assert.equal(e.doc.body.style.paddingRight, "15px");
  assert.equal(e.win.scrollY, 420);
  assert.equal(e.calls.length, 0);
});

test("nested locks release on last; no scrollTo when page stayed put; smooth restored", () => {
  const e = fakeEnv();
  const l = createScrollLock(() => e);
  l.lock();
  l.lock();
  assert.equal(l.count(), 2);
  l.unlock();
  assert.equal(e.doc.documentElement.style.overflow, "hidden");
  l.unlock();
  assert.equal(l.count(), 0);
  assert.equal(e.doc.body.style.overflow, "");
  assert.equal(e.doc.body.style.paddingRight, "");
  assert.equal(e.doc.documentElement.style.overflow, "");
  assert.equal(e.doc.documentElement.style.scrollBehavior, "smooth");
  assert.equal(e.calls.length, 0);
  assert.equal(e.win.scrollY, 420);
});

test("if something moved the page while open, unlock restores the saved position", () => {
  const e = fakeEnv();
  const l = createScrollLock(() => e);
  l.lock();
  e.win.scrollY = 0;
  let behaviorAtRestore = null;
  e.win.scrollTo = (x, y) => {
    behaviorAtRestore = e.doc.documentElement.style.scrollBehavior;
    e.calls.push([x, y]);
    e.win.scrollY = y;
  };
  l.unlock();
  assert.deepEqual(e.calls, [[0, 420]]);
  assert.equal(behaviorAtRestore, "auto");
  assert.equal(e.win.scrollY, 420);
});

test("extra unlock is a no-op and no padding without scrollbar", () => {
  const e = fakeEnv();
  e.doc.documentElement.clientWidth = 1000;
  const l = createScrollLock(() => e);
  l.unlock();
  assert.equal(l.count(), 0);
  l.lock();
  assert.equal(e.doc.body.style.paddingRight, "");
  l.unlock();
  assert.equal(e.doc.body.style.overflow, "");
});

test("focusNoScroll passes preventScroll", () => {
  const seen = [];
  focusNoScroll({ focus: (o) => seen.push(o) });
  focusNoScroll(null);
  assert.deepEqual(seen, [{ preventScroll: true }]);
});

test("cleanFbHash removes only #_=_", () => {
  const calls = [];
  const hist = { state: null, replaceState: (...a) => calls.push(a) };
  assert.equal(cleanFbHash({ hash: "#_=_", pathname: "/", search: "?a=1" }, hist), true);
  assert.deepEqual(calls, [[null, "", "/?a=1"]]);
  assert.equal(cleanFbHash({ hash: "#top", pathname: "/", search: "" }, hist), false);
  assert.equal(calls.length, 1);
});

test("fix15: the lock never sets body overflow (keeps the sticky app header in view)", () => {
  const e = fakeEnv();
  e.doc.body.style.overflow = "";
  const l = createScrollLock(() => e);
  l.lock();
  l.lock();
  assert.equal(e.doc.body.style.overflow, "");
  l.unlock();
  l.unlock();
  assert.equal(e.doc.body.style.overflow, "");
  assert.equal(e.doc.documentElement.style.overflow, "");
  const src = readFileSync(new URL("./scrollLock.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /body\.style\.overflow\s*=/);
  assert.doesNotMatch(src, /position\s*=\s*["']fixed/);
});

test("fix15: Post details panel focuses and reveals chips without scrolling the page", () => {
  const src = readFileSync(new URL("./engagement/PostDetailDrawer.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /scrollIntoView\(/);
  assert.doesNotMatch(src, /panelRef\.current\?\.focus\(\)/);
  assert.match(src, /focusNoScroll\(panelRef\.current\)/);
});

test("fix15: revealInScroller scrolls only the chip row sideways", () => {
  const rect = (left, right) => () => ({ left, right, top: 0, bottom: 10 });
  const body = { tagName: "BODY", scrollWidth: 2000, clientWidth: 1000, scrollLeft: 0, getBoundingClientRect: rect(0, 1000) };
  const row = { tagName: "DIV", scrollWidth: 800, clientWidth: 300, scrollLeft: 0, parentElement: body, getBoundingClientRect: rect(100, 400) };
  const wrap = { tagName: "SPAN", scrollWidth: 50, clientWidth: 50, parentElement: row };
  const chip = { parentElement: wrap, getBoundingClientRect: rect(420, 480) };
  assert.equal(revealInScroller(chip), true);
  assert.equal(row.scrollLeft, 80);
  assert.equal(body.scrollLeft, 0);
  chip.getBoundingClientRect = rect(60, 120);
  revealInScroller(chip);
  assert.equal(row.scrollLeft, 40);
  chip.getBoundingClientRect = rect(200, 260);
  assert.equal(revealInScroller(chip), false);
  const lone = { parentElement: { tagName: "DIV", scrollWidth: 10, clientWidth: 10, parentElement: body } , getBoundingClientRect: rect(1500, 1600) };
  assert.equal(revealInScroller(lone), false);
  assert.equal(body.scrollLeft, 0);
  assert.equal(revealInScroller(null), false);
});
