import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { RELEASE, releaseInfo } from "../server/release.js";

const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; } };

test("the release number goes up whenever the app differs from what's live", (t) => {
  const changed = git("diff", "--name-only", "origin/main", "--", "public", "server", "wrangler.jsonc");
  if (!changed) return t.skip("same as live, or no copy of main to compare with");
  const live = Number(git("show", "origin/main:server/release.js")?.match(/RELEASE = (\d+)/)?.[1] || 12);
  assert.ok(RELEASE > live, `Raise RELEASE in server/release.js above ${live}`);
});
test("the date comes from Cloudflare, and is left out when there isn't one", () => {
  assert.deepEqual(releaseInfo({ CF_VERSION_METADATA: { id: "a", timestamp: "2027-01-01T15:56:40Z" } }), { number: RELEASE, updatedAt: "2027-01-01T15:56:40Z" });
  assert.equal(releaseInfo({}).updatedAt, null);
});
