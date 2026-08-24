"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ELEVENLABS_MODEL = "eleven_multilingual_v2";

function loadEnvFile(file) {
  const values = {};
  if (!fs.existsSync(file)) return values;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) values[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
  return values;
}

function resolveVoiceSettings(repoRoot) {
  const local = loadEnvFile(path.join(repoRoot, ".env"));
  return {
    apiKey: process.env.ELEVENLABS_API_KEY || local.ELEVENLABS_API_KEY || "",
    voiceId: process.env.ELEVENLABS_VOICE_ID || local.ELEVENLABS_VOICE_ID || "",
  };
}

function hashKey(parts) {
  return crypto.createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 20);
}

function probeDurationMs(file) {
  const output = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file,
  ], { encoding: "utf8" }).trim();
  const seconds = Number.parseFloat(output);
  if (!Number.isFinite(seconds)) throw new Error(`FFprobe returned no duration for ${file}`);
  return Math.round(seconds * 1000);
}

async function synthesizeElevenLabs(text, outputFile, settings, voiceId) {
  const selectedVoice = voiceId || settings.voiceId;
  if (!settings.apiKey) throw new Error("ELEVENLABS_API_KEY is required for ElevenLabs narration");
  if (!selectedVoice) throw new Error("ELEVENLABS_VOICE_ID is required for ElevenLabs narration");
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(selectedVoice)}`, {
    method: "POST",
    headers: {
      "xi-api-key": settings.apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      text,
      model_id: ELEVENLABS_MODEL,
      voice_settings: {
        stability: 0.42,
        similarity_boost: 0.8,
        style: 0.28,
        use_speaker_boost: true,
      },
    }),
  });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`ElevenLabs returned HTTP ${response.status}: ${detail}`);
  }
  fs.writeFileSync(outputFile, Buffer.from(await response.arrayBuffer()));
}

function synthesizeSystem(text, outputFile) {
  if (process.platform !== "darwin") throw new Error("system voice currently requires macOS");
  const aiffFile = `${outputFile}.aiff`;
  execFileSync("say", ["-v", process.env.SYSTEM_VOICE || "Samantha", "-o", aiffFile, text]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", aiffFile, outputFile]);
  fs.unlinkSync(aiffFile);
}

async function buildClips(lines, options) {
  const { provider, cacheDir, repoRoot, voiceId } = options;
  if (provider === "none" || !lines.length) return new Map();
  if (!["elevenlabs", "system"].includes(provider)) throw new Error(`unknown voice provider: ${provider}`);
  fs.mkdirSync(cacheDir, { recursive: true });
  const settings = resolveVoiceSettings(repoRoot);
  const clips = new Map();
  let created = 0;
  for (const text of lines) {
    if (clips.has(text)) continue;
    const id = hashKey([provider, voiceId || settings.voiceId || "default", text]);
    const file = path.join(cacheDir, `${id}.mp3`);
    if (!fs.existsSync(file) || fs.statSync(file).size < 512) {
      if (provider === "elevenlabs") await synthesizeElevenLabs(text, file, settings, voiceId);
      else synthesizeSystem(text, file);
      created++;
    }
    clips.set(text, { file, durationMs: probeDurationMs(file) });
  }
  console.log(`Voice clips: ${clips.size}, new: ${created}, cached: ${clips.size - created}`);
  return clips;
}

function mixTrack(placements, totalMs, outputFile) {
  if (!placements.length) return null;
  const args = ["-y", "-loglevel", "error"];
  for (const placement of placements) args.push("-i", placement.file);
  const delays = placements.map((placement, index) => `[${index}:a]adelay=${placement.offsetMs}:all=1[a${index}]`).join(";");
  const inputs = placements.map((_, index) => `[a${index}]`).join("");
  const filter = `${delays};${inputs}amix=inputs=${placements.length}:normalize=0:dropout_transition=0[mixed];[mixed]apad,atrim=0:${(totalMs / 1000).toFixed(3)},alimiter=limit=0.95[aout]`;
  args.push("-filter_complex", filter, "-map", "[aout]", "-ar", "48000", "-ac", "2", outputFile);
  execFileSync("ffmpeg", args);
  return outputFile;
}

module.exports = {
  buildClips,
  hashKey,
  mixTrack,
  probeDurationMs,
  resolveVoiceSettings,
};
