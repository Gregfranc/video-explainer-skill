"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

function concatPath(file) {
  return String(file).replace(/'/g, "'\\''");
}

class Screencast {
  constructor(page, workDir, options = {}) {
    this.page = page;
    this.dir = path.join(workDir, "frames");
    this.quality = options.quality || 92;
    this.maxWidth = options.maxWidth || 2560;
    this.maxHeight = options.maxHeight || 1440;
    this.frames = [];
    this.client = null;
    this.startedAt = null;
    this.stopped = false;
  }

  async start() {
    fs.mkdirSync(this.dir, { recursive: true });
    this.client = await this.page.context().newCDPSession(this.page);
    this.client.on("Page.screencastFrame", (event) => {
      this.client.send("Page.screencastFrameAck", { sessionId: event.sessionId }).catch(() => {});
      if (this.stopped) return;
      const timestamp = event.metadata && event.metadata.timestamp ? event.metadata.timestamp * 1000 : Date.now();
      if (this.startedAt === null) this.startedAt = timestamp;
      const file = path.join(this.dir, `f${String(this.frames.length).padStart(6, "0")}.jpg`);
      fs.writeFileSync(file, Buffer.from(event.data, "base64"));
      this.frames.push({ file, atMs: timestamp - this.startedAt });
    });
    await this.client.send("Page.startScreencast", {
      format: "jpeg",
      quality: this.quality,
      maxWidth: this.maxWidth,
      maxHeight: this.maxHeight,
      everyNthFrame: 1,
    });
  }

  async stop() {
    this.stopped = true;
    try {
      await this.client.send("Page.stopScreencast");
    } catch {}
  }

  get frameCount() {
    return this.frames.length;
  }

  get durationMs() {
    if (!this.frames.length) return 0;
    return this.frames[this.frames.length - 1].atMs;
  }

  render(outputFile, options = {}) {
    if (!this.frames.length) throw new Error("screencast captured no frames");
    const fps = options.fps || 30;
    const width = options.width || 1920;
    const height = options.height || 1080;
    const tailMs = options.tailMs || 900;
    const lines = [];
    for (let index = 0; index < this.frames.length; index++) {
      const current = this.frames[index];
      const next = this.frames[index + 1];
      const durationMs = next ? Math.max(1, next.atMs - current.atMs) : tailMs;
      lines.push(`file '${concatPath(current.file)}'`);
      lines.push(`duration ${(durationMs / 1000).toFixed(4)}`);
    }
    lines.push(`file '${concatPath(this.frames[this.frames.length - 1].file)}'`);
    const listFile = path.join(this.dir, "concat.txt");
    fs.writeFileSync(listFile, lines.join("\n"));
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile,
      "-vf", `scale=${width}:${height}:flags=lanczos,format=yuv420p`,
      "-r", String(fps), "-fps_mode", "cfr", "-c:v", "libx264", "-preset", "slow",
      "-crf", "19", "-movflags", "+faststart", outputFile,
    ]);
    return outputFile;
  }
}

module.exports = { Screencast };
