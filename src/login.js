#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const { chromium } = require("playwright");

function optionValue(args, name, fallback) {
  const prefix = `--${name}=`;
  const match = args.find((value) => value.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
}

function waitForEnter() {
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => input.question("Press Enter after login is complete: ", () => {
    input.close();
    resolve();
  }));
}

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((value) => !value.startsWith("--"));
  if (!url) throw new Error("usage: node src/login.js <url> [--output=.auth/state.json]");
  const output = path.resolve(optionValue(args, "output", path.join(__dirname, "..", ".auth", "state.json")));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const launch = { headless: false };
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) launch.executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  const browser = await chromium.launch(launch);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  console.log("Complete the login in the browser window.");
  await waitForEnter();
  await context.storageState({ path: output });
  await browser.close();
  console.log(`Saved browser state to ${output}`);
  console.log("Keep this file private. It may contain active session cookies.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { optionValue };
