"use strict";

const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const test = require("node:test");
const demo = require("../src/demo");
const narration = require("../src/lib/narration");

test("sample demo is valid and listed", () => {
  const items = demo.listDemos();
  assert.ok(items.some((item) => item.name === "sample"));
  const config = demo.readDemo(path.join(__dirname, "..", "demos", "sample.json"));
  assert.equal(config.viewport.width, 1280);
  assert.ok(config.scenes.length >= 5);
});

test("invalid scene types and missing selectors are rejected", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "video-explainer-test-"));
  const badType = path.join(dir, "bad-type.json");
  fs.writeFileSync(badType, JSON.stringify({ scenes: [{ type: "unknown" }] }));
  assert.throws(() => demo.readDemo(badType), /unsupported type/);
  const badSelector = path.join(dir, "bad-selector.json");
  fs.writeFileSync(badSelector, JSON.stringify({ scenes: [{ type: "click" }] }));
  assert.throws(() => demo.readDemo(badSelector), /needs a selector/);
});

test("silent voice is the default and private browser state is optional", () => {
  const options = demo.parseOptions(["sample"]);
  assert.equal(options.voice, "none");
  assert.equal(options.storageState, null);
  assert.equal(options.demo, "sample");
});

test("narration timing text follows say and caption rules", () => {
  assert.equal(demo.narrationTextFor({ type: "highlight", say: "Focus here" }), "Focus here");
  assert.equal(demo.narrationTextFor({ type: "caption", text: "A caption" }), "A caption");
  assert.equal(demo.narrationTextFor({ type: "wait", ms: 100 }), null);
});

test("voice cache keys are stable without revealing the input", () => {
  const first = narration.hashKey(["none", "voice", "private narration"]);
  const second = narration.hashKey(["none", "voice", "private narration"]);
  assert.equal(first, second);
  assert.equal(first.length, 20);
  assert.ok(!first.includes("private"));
});
