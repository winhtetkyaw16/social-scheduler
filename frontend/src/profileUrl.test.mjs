import test from "node:test";
import assert from "node:assert/strict";
import { profileUrl } from "./bs/profileUrl.js";

test("profile links per network, only when we have what we need", () => {
  assert.equal(profileUrl({ platform: "instagram", extra_metadata: { username: "harborcoffee" } }), "https://www.instagram.com/harborcoffee/");
  assert.equal(profileUrl({ platform: "x", username: "@harbor" }), "https://x.com/harbor");
  assert.equal(profileUrl({ platform: "tiktok", extra_metadata: { username: "harbor" } }), "https://www.tiktok.com/@harbor");
  assert.equal(profileUrl({ platform: "facebook", platform_account_id: "1001" }), "https://www.facebook.com/1001");
  assert.equal(profileUrl({ platform: "facebook", platform_account_id: "abc" }), "");
  assert.equal(profileUrl({ platform: "linkedin", account_type: "organization", platform_account_id: "3003" }), "https://www.linkedin.com/company/3003/");
  assert.equal(profileUrl({ platform: "linkedin", account_type: "user", platform_account_id: "3003" }), "");
  assert.equal(profileUrl({ platform: "youtube", platform_account_id: "UCabc" }), "https://www.youtube.com/channel/UCabc");
  assert.equal(profileUrl({ platform: "instagram" }), "");
  assert.equal(profileUrl({ platform: "x", extra_metadata: { profile_url: "javascript:alert(1)" }, username: "a" }), "https://x.com/a");
  assert.equal(profileUrl(null), "");
});
