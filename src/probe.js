#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

function optionValue(args, name, fallback = null) {
  const prefix = `--${name}=`;
  const match = args.find((value) => value.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
}

async function main() {
  const args = process.argv.slice(2);
  const positional = args.filter((value) => !value.startsWith("--"));
  const [url, ...selectors] = positional;
  if (!url || !selectors.length) throw new Error("usage: node src/probe.js <url> <selector...> [--storage-state=.auth/state.json]");
  const storageState = optionValue(args, "storage-state", process.env.VIDEO_EXPLAINER_STORAGE_STATE || null);
  if (storageState && !fs.existsSync(path.resolve(storageState))) throw new Error(`storage state not found: ${storageState}`);
  const launch = { headless: !args.includes("--headed") };
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) launch.executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  const browser = await chromium.launch(launch);
  const contextOptions = { viewport: { width: 1280, height: 720 } };
  if (storageState) contextOptions.storageState = path.resolve(storageState);
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForTimeout(1000);
  let missing = 0;
  for (const selector of selectors) {
    const locator = page.locator(selector);
    const count = await locator.count();
    const visible = count ? await locator.first().isVisible().catch(() => false) : false;
    const sample = count ? (await locator.first().innerText().catch(() => "")).trim().replace(/\s+/g, " ").slice(0, 100) : "";
    console.log(JSON.stringify({ selector, count, visible, sample }));
    if (!count) missing++;
  }
  await browser.close();
  if (missing) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}

module.exports = { optionValue };
