import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isChunkLoadError,
  shouldAttemptChunkReload,
} from "../../../src/lib/chunkRecovery.ts";

Deno.test("recognises stale lazy-route errors in Chrome, Firefox and Safari", () => {
  assert(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: /assets/Photos-old.js")));
  assert(isChunkLoadError(new TypeError("error loading dynamically imported module")));
  assert(isChunkLoadError(new TypeError("Importing a module script failed.")));
});

Deno.test("does not mistake ordinary page errors for an old deployment", () => {
  assertEquals(isChunkLoadError(new Error("Permission denied for table bikes")), false);
  assertEquals(isChunkLoadError(new TypeError("Cannot read properties of undefined")), false);
  assertEquals(isChunkLoadError(null), false);
});

Deno.test("allows the first automatic refresh and blocks a same-page reload loop", () => {
  const url = "https://www.velodealer.com/photos";
  const now = Date.UTC(2026, 11, 13, 13, 12);
  assert(shouldAttemptChunkReload(null, url, now));
  assertEquals(shouldAttemptChunkReload({ url, at: now }, url, now + 1_000), false);
  assertEquals(shouldAttemptChunkReload({ url, at: now }, url, now + 59_999), false);
});

Deno.test("allows recovery on another page or after the one-minute guard expires", () => {
  const firstUrl = "https://www.velodealer.com/photos";
  const secondUrl = "https://www.velodealer.com/bikes";
  const now = Date.UTC(2026, 11, 13, 13, 12);
  const previous = { url: firstUrl, at: now };
  assert(shouldAttemptChunkReload(previous, secondUrl, now + 1_000));
  assert(shouldAttemptChunkReload(previous, firstUrl, now + 60_000));
});
