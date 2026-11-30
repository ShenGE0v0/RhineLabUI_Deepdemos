import assert from "node:assert/strict";
import test from "node:test";
import {
  isAllowedDataUrl,
  isDirectCoverUrl,
  isHttpUrl,
  sanitizeCoverUrl,
  sanitizeHttpUrl,
} from "../src/url.ts";

test("sanitizeHttpUrl allows only http(s) URLs and rejects control chars or other schemes", () => {
  assert.equal(sanitizeHttpUrl("https://deepdemos.top/demo/1"), "https://deepdemos.top/demo/1");
  assert.equal(sanitizeHttpUrl("  http://example.com/a?b=1  "), "http://example.com/a?b=1");
  assert.equal(sanitizeHttpUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeHttpUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(sanitizeHttpUrl("https://example.com/\nfoo"), "");
  assert.equal(sanitizeHttpUrl("example.com"), "");
  assert.equal(sanitizeHttpUrl(null), "");
});

test("sanitizeCoverUrl allows relative paths, http(s), data:image/*, and blob:, rejecting unsafe schemes", () => {
  assert.equal(sanitizeCoverUrl("assets/covers/X-001.webp"), "assets/covers/X-001.webp");
  assert.equal(sanitizeCoverUrl("/api/cover?id=1"), "/api/cover?id=1");
  assert.equal(sanitizeCoverUrl("https://cdn.example.com/a.webp"), "https://cdn.example.com/a.webp");
  assert.equal(sanitizeCoverUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
  assert.equal(sanitizeCoverUrl("blob:https://example.com/uuid"), "blob:https://example.com/uuid");

  assert.equal(sanitizeCoverUrl("data:text/html,<svg onload=alert(1)>"), undefined);
  assert.equal(sanitizeCoverUrl("javascript:alert(1)"), undefined);
  assert.equal(sanitizeCoverUrl("//evil.example/a.png"), undefined);
  assert.equal(sanitizeCoverUrl("\\\\evil.example\\a.png"), undefined);
  assert.equal(sanitizeCoverUrl("assets/a\u0000.png"), undefined);
  assert.equal(sanitizeCoverUrl("   "), undefined);
  assert.equal(sanitizeCoverUrl(42), undefined);
});

test("isDirectCoverUrl and isHttpUrl classify cover URLs consistently", () => {
  assert.equal(isDirectCoverUrl("https://cdn.example.com/a.webp"), true);
  assert.equal(isDirectCoverUrl("data:image/webp;base64,AAAA"), true);
  assert.equal(isDirectCoverUrl("blob:https://example.com/1"), true);
  assert.equal(isDirectCoverUrl("/api/cover/1"), true);
  assert.equal(isDirectCoverUrl("assets/covers/X-001.webp"), false);
  assert.equal(isDirectCoverUrl("data:text/plain,hello"), false);

  assert.equal(isHttpUrl("https://example.com/a.png"), true);
  assert.equal(isHttpUrl("http://example.com/a.png"), true);
  assert.equal(isHttpUrl("data:image/png;base64,AA"), false);
  assert.equal(isHttpUrl("/local/a.png"), false);
});

test("isAllowedDataUrl accepts same-origin relative and http(s) URLs only", () => {
  assert.equal(isAllowedDataUrl("/api/demos.json"), true);
  assert.equal(isAllowedDataUrl("demos/list.json"), true);
  assert.equal(isAllowedDataUrl("https://api.example.com/demos.json"), true);
  assert.equal(isAllowedDataUrl("http://127.0.0.1:8080/demos.json"), true);

  assert.equal(isAllowedDataUrl("//evil.example/demos.json"), false);
  assert.equal(isAllowedDataUrl("javascript:alert(1)"), false);
  assert.equal(isAllowedDataUrl("file:///etc/passwd"), false);
  assert.equal(isAllowedDataUrl("data:application/json,{}"), false);
  assert.equal(isAllowedDataUrl("/api/\ndemos.json"), false);
  assert.equal(isAllowedDataUrl("   "), false);
});
