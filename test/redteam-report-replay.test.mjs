import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseTarget,
  buildHttpRequest,
  buildCurlCommand,
} from "../lib/redteam/report-replay.js";

test("parseTarget preserves the query and strips userinfo through the last @", () => {
  assert.deepEqual(parseTarget("https://user:p@ss@example.com:8443/a/b?x=1&y=2#fragment"), {
    scheme: "https",
    host: "example.com",
    port: 8443,
    path: "/a/b?x=1&y=2",
    authority: "example.com:8443",
    ipv6: false,
  });

  assert.deepEqual(parseTarget("http://user@[2001:db8::1]:8080/x?y=1"), {
    scheme: "http",
    host: "2001:db8::1",
    port: 8080,
    path: "/x?y=1",
    authority: "[2001:db8::1]:8080",
    ipv6: true,
  });
});

test("parseTarget normalizes a query-only URL to the root path", () => {
  assert.equal(parseTarget("https://example.com?x=1&y=2")?.path, "/?x=1&y=2");
});

test("parseTarget rejects URLs whose host is empty", () => {
  for (const url of ["http://:8080/", "http://user@:8080/", "http://user@/", "http://@/"]) {
    assert.equal(parseTarget(url), null, url);
  }
});

test("buildHttpRequest emits Host without overriding an explicit Host header", () => {
  const generated = buildHttpRequest({
    url: "https://example.com:8443/search?q=one",
    headers: ["X-Test: yes"],
  });
  assert.equal(generated, [
    "GET /search?q=one HTTP/1.1",
    "Host: example.com:8443",
    "X-Test: yes",
    "User-Agent: Mozilla/5.0",
    "Accept: */*",
    "Connection: close",
    "",
    "",
  ].join("\r\n"));

  const explicit = buildHttpRequest({
    url: "http://internal.example/",
    headers: ["Host: virtual.example", "X-Test: yes"],
  });
  const hostHeaders = explicit.split("\r\n").filter((line) => /^Host:/i.test(line));
  assert.deepEqual(hostHeaders, ["Host: virtual.example"]);
});

test("buildCurlCommand emits headers and shell-quotes replay arguments", () => {
  const command = buildCurlCommand({
    url: "https://example.com:8443/search?q=it's&x=1",
    method: "post",
    headers: ["X-Test: it's", "", "Authorization: Bearer token"],
    cookie: "sid=a'b",
    data: "note=it's",
  });
  assert.equal(command, [
    "curl -i -s -X POST",
    "-H 'X-Test: it'\\''s'",
    "-H 'Authorization: Bearer token'",
    "-b 'sid=a'\\''b'",
    "-d 'note=it'\\''s'",
    "'https://example.com:8443/search?q=it'\\''s&x=1'",
  ].join(" "));
});
