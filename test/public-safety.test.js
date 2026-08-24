"use strict";

const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const ignored = new Set([".git", "node_modules", "output"]);
const privateMarkers = [
  ["gf", "dev", "llc"].join(""),
  ["187", "77", "27", "231"].join("."),
  ["U092", "AE1836K"].join(""),
  ["claude", "ea", "vps"].join("-"),
  ["DASHBOARD", "SECRET"].join("_"),
  ["DD", "SECRET"].join("_"),
  ["jen", "voice"].join("-"),
  ["mc", ["gf", "dev", "llc"].join(""), "com"].join("."),
];

function filesUnder(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...filesUnder(full));
    else files.push(full);
  }
  return files;
}

test("public files contain no internal infrastructure markers", () => {
  const failures = [];
  for (const file of filesUnder(root)) {
    const content = fs.readFileSync(file, "utf8").toLowerCase();
    for (const marker of privateMarkers) {
      if (content.includes(marker.toLowerCase())) failures.push(`${path.relative(root, file)} contains a private marker`);
    }
  }
  assert.deepEqual(failures, []);
});

test("public files contain no common credential prefixes", () => {
  const credentialPattern = /(?:xox[baprs]-[a-z0-9-]{12,}|gh[opsu]_[a-z0-9]{20,}|sk-[a-z0-9]{20,}|-----begin (?:rsa |ec |openssh )?private key-----)/i;
  const failures = [];
  for (const file of filesUnder(root)) {
    const content = fs.readFileSync(file, "utf8");
    if (credentialPattern.test(content)) failures.push(path.relative(root, file));
  }
  assert.deepEqual(failures, []);
});
