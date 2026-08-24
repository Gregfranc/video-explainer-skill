#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");
const { OVERLAY_BOOTSTRAP } = require("./lib/overlay");
const { Screencast } = require("./lib/screencast");
const narration = require("./lib/narration");

const ROOT = path.resolve(__dirname, "..");
const DEMOS_DIR = path.join(ROOT, "demos");
const DEFAULT_OUTPUT_DIR = path.join(ROOT, "output");
const BREATH_MS = 420;
const SCENE_TYPES = new Set(["title", "navigate", "wait", "click", "hover", "type", "caption", "highlight", "scroll", "zoom", "zoomOut", "narrate"]);

function optionValue(args, name, fallback = null) {
  const prefix = `--${name}=`;
  const match = args.find((value) => value.startsWith(prefix));
  return match ? match.slice(prefix.length) : fallback;
}

function parseOptions(args) {
  return {
    demo: args.find((value) => !value.startsWith("--")) || "list",
    voice: optionValue(args, "voice", "none"),
    voiceId: optionValue(args, "voice-id", null),
    storageState: optionValue(args, "storage-state", process.env.VIDEO_EXPLAINER_STORAGE_STATE || null),
    outputDir: path.resolve(optionValue(args, "output-dir", DEFAULT_OUTPUT_DIR)),
    noCaptions: args.includes("--no-captions"),
    dryRun: args.includes("--dry-run"),
    headed: args.includes("--headed"),
    strictSelectors: args.includes("--strict-selectors"),
  };
}

function resolveDemoPath(name) {
  const direct = path.resolve(name);
  if (name.endsWith(".json") && fs.existsSync(direct)) return direct;
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(name)) throw new Error("demo name may use letters, numbers, dots, underscores, and hyphens");
  return path.join(DEMOS_DIR, `${name}.json`);
}

function readDemo(file) {
  if (!fs.existsSync(file)) throw new Error(`demo not found: ${file}`);
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!config || !Array.isArray(config.scenes) || !config.scenes.length) throw new Error("demo needs at least one scene");
  config.scenes.forEach((scene, index) => {
    if (!scene || !SCENE_TYPES.has(scene.type)) throw new Error(`scene ${index + 1} has an unsupported type`);
    if (["click", "hover", "type", "highlight"].includes(scene.type) && !scene.selector) throw new Error(`scene ${index + 1} needs a selector`);
    if (scene.type === "navigate" && !scene.url) throw new Error(`scene ${index + 1} needs a URL`);
    if (scene.type === "type" && typeof scene.text !== "string") throw new Error(`scene ${index + 1} needs text`);
  });
  return config;
}

function listDemos() {
  if (!fs.existsSync(DEMOS_DIR)) return [];
  return fs.readdirSync(DEMOS_DIR).filter((file) => file.endsWith(".json")).sort().map((file) => {
    const config = readDemo(path.join(DEMOS_DIR, file));
    return { name: file.replace(/\.json$/, ""), description: config.description || "" };
  });
}

function narrationTextFor(scene) {
  if (scene.say) return scene.say;
  if (scene.type === "caption" && scene.text) return scene.text;
  if (scene.type === "narrate" && scene.text) return scene.text;
  return null;
}

async function ensureOverlays(page) {
  await page.evaluate(OVERLAY_BOOTSTRAP);
}

async function boxOf(page, selector) {
  try {
    const element = page.locator(selector).first();
    await element.scrollIntoViewIfNeeded({ timeout: 4000 });
    await page.waitForTimeout(220);
    return await element.boundingBox();
  } catch {
    return null;
  }
}

async function runScene(page, scene, index, warnings) {
  const label = `[${String(index + 1).padStart(2, "0")}]`;
  if (scene.type === "title") {
    console.log(`${label} title: ${scene.text}`);
    await ensureOverlays(page);
    await page.evaluate(({ text, subtitle }) => window.__veShowTitle(text, subtitle), { text: scene.text || "", subtitle: scene.subtitle || "" });
    return scene.durationMs || 2600;
  }
  if (scene.type === "navigate") {
    console.log(`${label} navigate: ${scene.url}`);
    const allowedWaits = new Set(["load", "domcontentloaded", "networkidle", "commit"]);
    const waitUntil = allowedWaits.has(scene.waitUntil) ? scene.waitUntil : "domcontentloaded";
    await page.goto(scene.url, { waitUntil, timeout: scene.timeoutMs || 45000 });
    await ensureOverlays(page);
    if (scene.waitForSelector) {
      try {
        await page.waitForSelector(scene.waitForSelector, { timeout: scene.selectorTimeoutMs || 15000 });
      } catch {
        warnings.push(`${label} missing wait selector: ${scene.waitForSelector}`);
      }
    }
    await page.waitForTimeout(scene.settleMs || 1200);
    return 350;
  }
  if (scene.type === "wait") return scene.ms || 800;
  if (scene.type === "click") {
    console.log(`${label} click: ${scene.selector}`);
    await ensureOverlays(page);
    const box = await boxOf(page, scene.selector);
    if (!box) {
      warnings.push(`${label} missing click selector: ${scene.selector}`);
      return scene.waitAfter || 900;
    }
    const travel = await page.evaluate((rect) => window.__veMoveCursorRect(rect), box);
    await page.waitForTimeout(travel + 120);
    await page.evaluate(() => window.__veClickRipple());
    await page.waitForTimeout(140);
    try {
      await page.locator(scene.selector).first().click({ timeout: 8000 });
    } catch (error) {
      warnings.push(`${label} click failed: ${error.message.split("\n")[0]}`);
    }
    return scene.waitAfter || 900;
  }
  if (scene.type === "hover") {
    console.log(`${label} hover: ${scene.selector}`);
    await ensureOverlays(page);
    const box = await boxOf(page, scene.selector);
    if (!box) {
      warnings.push(`${label} missing hover selector: ${scene.selector}`);
      return scene.waitAfter || 700;
    }
    const travel = await page.evaluate((rect) => window.__veMoveCursorRect(rect), box);
    await page.waitForTimeout(travel + 100);
    try {
      await page.locator(scene.selector).first().hover({ timeout: 6000 });
    } catch (error) {
      warnings.push(`${label} hover failed: ${error.message.split("\n")[0]}`);
    }
    return scene.waitAfter || 700;
  }
  if (scene.type === "type") {
    console.log(`${label} type: ${String(scene.text).slice(0, 40)}`);
    await ensureOverlays(page);
    const box = await boxOf(page, scene.selector);
    if (box) {
      const travel = await page.evaluate((rect) => window.__veMoveCursorRect(rect), box);
      await page.waitForTimeout(travel + 120);
      await page.evaluate(() => window.__veClickRipple());
    }
    try {
      const target = page.locator(scene.selector).first();
      await target.click({ timeout: 6000 });
      await target.fill("");
      await target.pressSequentially(scene.text, { delay: scene.keyDelayMs || 55 });
    } catch (error) {
      warnings.push(`${label} type failed: ${error.message.split("\n")[0]}`);
    }
    return scene.waitAfter || 800;
  }
  if (scene.type === "caption") {
    console.log(`${label} caption: ${String(scene.text).slice(0, 54)}`);
    await ensureOverlays(page);
    await page.evaluate(({ text, position, kicker }) => window.__veShowCaption(text, position, kicker), {
      text: scene.text || "",
      position: scene.position || "bottom",
      kicker: scene.kicker || "",
    });
    return scene.durationMs || 2400;
  }
  if (scene.type === "highlight") {
    console.log(`${label} highlight: ${scene.selector}`);
    await ensureOverlays(page);
    const box = await boxOf(page, scene.selector);
    if (box) await page.evaluate(({ rect, padding }) => window.__veHighlightRect(rect, padding), { rect: box, padding: scene.pad });
    else warnings.push(`${label} missing highlight selector: ${scene.selector}`);
    return scene.durationMs || 2200;
  }
  if (scene.type === "scroll") {
    await ensureOverlays(page);
    if (scene.selector) {
      try {
        await page.locator(scene.selector).first().scrollIntoViewIfNeeded({ timeout: 6000 });
      } catch {
        warnings.push(`${label} missing scroll selector: ${scene.selector}`);
      }
    } else if (Number.isFinite(scene.by)) {
      await page.evaluate((amount) => window.scrollBy({ top: amount, behavior: "smooth" }), scene.by);
    }
    return scene.durationMs || 1100;
  }
  if (scene.type === "zoom") {
    console.log(`${label} zoom: ${scene.selector || "center"}`);
    await ensureOverlays(page);
    const box = scene.selector ? await boxOf(page, scene.selector) : null;
    if (scene.selector && !box) warnings.push(`${label} missing zoom selector: ${scene.selector}`);
    const duration = await page.evaluate(({ rect, scale }) => window.__veZoomTo(rect, scale, 780), { rect: box, scale: scene.scale || 1.5 });
    return duration + (scene.holdMs || 900);
  }
  if (scene.type === "zoomOut") {
    await ensureOverlays(page);
    const duration = await page.evaluate(() => window.__veZoomOut(680));
    return duration + 160;
  }
  return 0;
}

async function clearTransient(page, scene) {
  if (scene.type === "caption" && scene.keepVisible !== true) {
    await page.evaluate(() => window.__veHideCaption());
    await page.waitForTimeout(300);
  }
  if (scene.type === "highlight") await page.evaluate(() => window.__veClearHighlight());
  if (scene.type === "title") {
    await page.evaluate(() => window.__veHideTitle());
    await page.waitForTimeout(400);
  }
}

function browserLaunchOptions(options) {
  const launch = { headless: !options.headed };
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) launch.executablePath = process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  return launch;
}

async function renderDemo(config, name, options) {
  fs.mkdirSync(options.outputDir, { recursive: true });
  const workRoot = path.join(options.outputDir, ".work");
  const voiceCache = path.join(options.outputDir, ".voice-cache");
  fs.mkdirSync(workRoot, { recursive: true });
  const scenes = config.scenes.filter((scene) => !(options.noCaptions && scene.type === "caption"));
  const lines = scenes.map(narrationTextFor).filter(Boolean);
  console.log(`Demo: ${config.name || name}`);
  console.log(`Scenes: ${scenes.length}`);
  console.log(`Voice: ${options.voice}`);
  const clips = await narration.buildClips(lines, {
    provider: options.voice,
    cacheDir: voiceCache,
    repoRoot: ROOT,
    voiceId: options.voiceId,
  });
  if (options.dryRun) return { dryRun: true, warnings: [] };

  if (options.storageState && !fs.existsSync(path.resolve(options.storageState))) throw new Error(`storage state not found: ${options.storageState}`);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const safeName = path.basename(name).replace(/\.json$/i, "").replace(/[^a-z0-9._-]+/gi, "-");
  const workDir = path.join(workRoot, `${safeName}_${stamp}`);
  fs.mkdirSync(workDir, { recursive: true });
  const viewport = config.viewport || { width: 1280, height: 720 };
  const browser = await chromium.launch(browserLaunchOptions(options));
  const contextOptions = {
    viewport,
    deviceScaleFactor: 2,
    colorScheme: config.colorScheme || "dark",
    reducedMotion: "no-preference",
  };
  if (options.storageState) contextOptions.storageState = path.resolve(options.storageState);
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const warnings = [];
  page.on("pageerror", (error) => warnings.push(`page error: ${error.message}`));
  await page.goto("about:blank");
  const screencast = new Screencast(page, workDir, {
    maxWidth: viewport.width * 2,
    maxHeight: viewport.height * 2,
  });
  await screencast.start();
  const waitStart = Date.now();
  while (!screencast.frameCount && Date.now() - waitStart < 5000) await page.waitForTimeout(50);
  const anchorMs = Date.now();
  const placements = [];
  let fatalError = null;
  try {
    for (let index = 0; index < scenes.length; index++) {
      const scene = scenes[index];
      const spoken = narrationTextFor(scene);
      const clip = spoken ? clips.get(spoken) : null;
      const visualMs = await runScene(page, scene, index, warnings);
      if (clip) placements.push({ file: clip.file, offsetMs: Math.max(0, Date.now() - anchorMs) });
      const spokenMs = clip ? clip.durationMs + BREATH_MS : 0;
      const holdMs = Math.max(visualMs, spokenMs);
      if (holdMs) await page.waitForTimeout(holdMs);
      await clearTransient(page, scene);
    }
  } catch (error) {
    fatalError = error;
  }
  await page.waitForTimeout(600);
  await screencast.stop();
  await context.close();
  await browser.close();
  if (fatalError) throw fatalError;

  console.log(`Captured frames: ${screencast.frameCount}`);
  const silentFile = path.join(workDir, "silent.mp4");
  screencast.render(silentFile, { fps: 30, width: 1920, height: 1080 });
  const finalFile = path.join(options.outputDir, `${safeName}_${stamp}.mp4`);
  if (placements.length) {
    const voiceFile = narration.mixTrack(placements, screencast.durationMs + 1200, path.join(workDir, "voice.wav"));
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-i", silentFile, "-i", voiceFile,
      "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest",
      "-movflags", "+faststart", finalFile,
    ]);
  } else {
    fs.copyFileSync(silentFile, finalFile);
  }
  const sizeMb = (fs.statSync(finalFile).size / 1024 / 1024).toFixed(1);
  const durationSeconds = narration.probeDurationMs(finalFile) / 1000;
  console.log(`Output: ${finalFile}`);
  console.log(`Size: ${sizeMb} MB`);
  console.log(`Duration: ${durationSeconds.toFixed(1)} seconds`);
  if (warnings.length) {
    console.log("Warnings:");
    warnings.forEach((warning) => console.log(`  ${warning}`));
  }
  if (options.strictSelectors && warnings.length) throw new Error(`render completed with ${warnings.length} warning${warnings.length === 1 ? "" : "s"}`);
  return { finalFile, warnings, durationSeconds };
}

async function main() {
  const options = parseOptions(process.argv.slice(2));
  if (options.demo === "list") {
    console.log("Available demos:");
    for (const demo of listDemos()) console.log(`  ${demo.name.padEnd(24)} ${demo.description}`);
    return;
  }
  const demoPath = resolveDemoPath(options.demo);
  const config = readDemo(demoPath);
  await renderDemo(config, path.basename(demoPath, ".json"), options);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  });
}

module.exports = {
  listDemos,
  narrationTextFor,
  optionValue,
  parseOptions,
  readDemo,
  renderDemo,
  resolveDemoPath,
};
