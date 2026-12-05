import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createToastStore, toastKind, TOAST_DURATION, MAX_TOASTS } from "./bs/toastModel.js";
import { remoteDeleteFailedToast, remoteDeleteFailedMessage } from "./publishedDelete.js";
import { BANNED_COPY } from "./bs/confirmCopy.js";
import { requestError } from "./requestErrors.js";

function fakeClock() {
  let t = 0;
  let next = 1;
  const timers = new Map();
  return {
    now: () => t,
    setTimer: (fn, ms) => {
      const id = next++;
      timers.set(id, { fn, at: t + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    advance(ms) {
      const end = t + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        t = due[1].at;
        timers.delete(due[0]);
        due[1].fn();
      }
      t = end;
    },
  };
}

test("durations: success and info about 4s, errors about 7s", () => {
  assert.equal(TOAST_DURATION.success, 4000);
  assert.equal(TOAST_DURATION.info, 4000);
  assert.equal(TOAST_DURATION.error, 7000);
  const c = fakeClock();
  const s = createToastStore(c);
  s.show({ kind: "success", title: "Draft deleted" });
  s.show({ kind: "error", title: "Couldn't delete from Threads", action: { label: "Try again", onClick() {} } });
  c.advance(3999);
  assert.equal(s.list().length, 2);
  c.advance(1);
  assert.deepEqual(s.list().map((t) => t.kind), ["error"]);
  c.advance(2999);
  assert.equal(s.list().length, 1);
  c.advance(1);
  assert.equal(s.list().length, 0, "error toast goes away on its own");
});

test("hover pauses the timer and leaving resumes the remaining time", () => {
  const c = fakeClock();
  const s = createToastStore(c);
  const id = s.show({ kind: "error", title: "Couldn't archive" });
  c.advance(5000);
  s.pause(id);
  c.advance(60000);
  assert.equal(s.list().length, 1, "stays while hovered");
  s.resume(id);
  c.advance(1999);
  assert.equal(s.list().length, 1);
  c.advance(1);
  assert.equal(s.list().length, 0);
});

test("X closes, and an action click runs the action then closes", () => {
  const c = fakeClock();
  const s = createToastStore(c);
  const a = s.show({ title: "Link copied", kind: "success" });
  s.dismiss(a);
  assert.equal(s.list().length, 0);
  let ran = 0;
  const b = s.show({ kind: "error", title: "Couldn't delete from X", action: { label: "Try again", onClick: () => (ran += 1) } });
  s.runAction(b);
  assert.equal(ran, 1);
  assert.equal(s.list().length, 0);
});

test("at most 3 toasts; the oldest goes first; repeats refresh instead of stacking", () => {
  const c = fakeClock();
  const s = createToastStore(c);
  for (let i = 1; i <= 5; i += 1) s.show({ kind: "info", title: `Note ${i}` });
  assert.equal(MAX_TOASTS, 3);
  assert.deepEqual(s.list().map((t) => t.title), ["Note 3", "Note 4", "Note 5"]);
  c.advance(3000);
  s.show({ kind: "info", title: "Note 4" });
  assert.equal(s.list().length, 3);
  c.advance(1000);
  assert.deepEqual(s.list().map((t) => t.title), ["Note 4"], "refreshed toast restarted its timer");
});

test("a success toast with an action (Undo) stays as long as an error", () => {
  const c = fakeClock();
  const s = createToastStore(c);
  s.show({ kind: "success", title: "Media updated for 2 accounts", action: { label: "Undo", onClick() {} } });
  c.advance(6999);
  assert.equal(s.list().length, 1);
  c.advance(1);
  assert.equal(s.list().length, 0);
});

test("subscribers hear every change", () => {
  const c = fakeClock();
  const s = createToastStore(c);
  const seen = [];
  const off = s.subscribe((list) => seen.push(list.length));
  const id = s.show({ title: "Saved", kind: "success" });
  s.dismiss(id);
  off();
  s.show({ title: "Later", kind: "success" });
  assert.deepEqual(seen, [1, 0]);
});

test("kind falls back from the title when none is given", () => {
  assert.equal(toastKind({ title: "Couldn’t create your post" }), "error");
  assert.equal(toastKind({ title: "Could not delete" }), "error");
  assert.equal(toastKind({ title: "Draft opened" }), "info");
  assert.equal(toastKind({ title: "Saved", kind: "success" }), "success");
  assert.equal(toastKind({ title: "x", kind: "warning" }), "error");
});

test("remote delete toast copy: generic and blocked versions, no banned words", () => {
  const generic = remoteDeleteFailedToast("Threads", { status: 502, message: "Remote delete failed (HTTP 500)." });
  assert.equal(generic.title, "Couldn't delete from Threads");
  assert.equal(generic.message, "It's not your fault \u2014 please try again later.");
  assert.equal(`${generic.title}. ${generic.message}`, remoteDeleteFailedMessage("Threads"));
  const blocked = remoteDeleteFailedToast("Threads", { status: 409, message: "Remote delete failed (HTTP 403). The post was kept in SocialStudio." });
  assert.equal(blocked.title, "Couldn't delete from Threads");
  assert.match(blocked.message, /Reconnect Threads/);
  assert.match(blocked.message, /Threads app/);
  const fromRequest = requestError(409, { detail: "Remote delete failed (HTTP 403). The post was kept in SocialStudio." }, { get: () => null });
  assert.equal(fromRequest.providerStatus, 403);
  assert.doesNotMatch(fromRequest.message, /HTTP|403/, "raw server text is not shown");
  const viaRequest = remoteDeleteFailedToast("Threads", fromRequest);
  assert.equal(viaRequest.message, blocked.message);
  assert.equal(requestError(502, { detail: "Remote delete failed (HTTP 500)." }, { get: () => null }).providerStatus, 500);
  assert.equal(requestError(409, { detail: "Something else" }, { get: () => null }).providerStatus, undefined);
  for (const t of [generic, blocked, viaRequest]) {
    assert.doesNotMatch(t.title, BANNED_COPY);
    assert.doesNotMatch(t.message, BANNED_COPY);
  }
});

test("toast component copy has no banned words and every toast has a close button", () => {
  const src = readFileSync(new URL("./bs/Toaster.jsx", import.meta.url), "utf8");
  const strings = [...src.matchAll(/"([^"\n]{3,})"/g)].map((m) => m[1]).filter((s) => /\s/.test(s) && !/[{}<>=]/.test(s));
  for (const s of strings) assert.doesNotMatch(s, BANNED_COPY, s);
  assert.match(src, /aria-label="Dismiss notification"/);
});
