# Video Explainer Skill

[![Tests](https://github.com/Gregfranc/video-explainer-skill/actions/workflows/test.yml/badge.svg)](https://github.com/Gregfranc/video-explainer-skill/actions/workflows/test.yml)

Turn a live website or dashboard into a polished narrated 1080p walkthrough. Define the story in a small scene file, then let the runner move the cursor, click, scroll, zoom, highlight, caption, narrate, and render the final MP4.

[Watch a finished example](https://drive.google.com/file/d/1gCtlHXcHNBhpDkOO0NoVi35l77WHDk3J/view?usp=sharing)

## Why use it

- Repeatable: update the scene text and render again when the product changes.
- Voice timed: each scene stays visible until its narration finishes.
- Sharp output: capture at double resolution, then downscale to 1920 by 1080.
- Headless: no screen recorder or video editor is required.
- Agent ready: the included `SKILL.md` teaches Claude Code and Codex how to build and verify demos.
- Private by default: login state, API keys, audio, and rendered videos are ignored by Git.

## Quick start

Requirements:

- Node.js 20 or newer
- FFmpeg and FFprobe
- Chromium installed through Playwright

```bash
git clone https://github.com/Gregfranc/video-explainer-skill.git
cd video-explainer-skill
npm install
npx playwright install chromium
npm run example
```

The MP4 is written to `output/`.

## Create your own walkthrough

Copy `demos/sample.json` and change the URL, selectors, captions, and narration.

```bash
cp demos/sample.json demos/my-product.json
npm run demo -- my-product --voice=none
```

Add ElevenLabs narration only when you want a metered voice render:

```bash
cp .env.example .env
```

Fill in `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID`, then run:

```bash
npm run demo -- my-product --voice=elevenlabs
```

Silent rendering is the default. This prevents unexpected voice charges while you refine selectors and timing.

## Record an authenticated website

Create a local browser session file. It is saved under `.auth/` and never committed.

```bash
npm run login -- https://app.example.com
```

Complete the login in the opened browser, return to the terminal, and press Enter. Then render with:

```bash
npm run demo -- my-product --storage-state=.auth/state.json
```

Never commit a browser session file. It can contain active cookies.

## Check selectors

Probe selectors against a page before writing a long scene script:

```bash
npm run probe -- https://example.com "h1" "a:has-text('More information')"
```

For an authenticated page:

```bash
npm run probe -- https://app.example.com "button:has-text('Reports')" --storage-state=.auth/state.json
```

## Scene format

```json
{
  "name": "Product overview",
  "description": "A short guided tour",
  "viewport": { "width": 1280, "height": 720 },
  "scenes": [
    { "type": "title", "text": "Meet the product", "subtitle": "A two minute tour" },
    { "type": "navigate", "url": "https://example.com", "waitForSelector": "h1" },
    { "type": "highlight", "selector": "h1", "say": "Start with the result your audience cares about." },
    { "type": "click", "selector": "a:has-text('More information')", "say": "Then show the next action a user would take." },
    { "type": "caption", "kicker": "Key idea", "text": "Keep one idea on screen at a time." },
    { "type": "title", "text": "Ready to try it?" }
  ]
}
```

Supported scene types:

| Type | Purpose |
|---|---|
| `title` | Open or close with a full-screen title card |
| `navigate` | Load a URL and optionally wait for a selector |
| `click` | Move the cursor and click an element |
| `hover` | Move the cursor and hover over an element |
| `type` | Clear an input and type visible text |
| `caption` | Display a caption and optionally narrate it |
| `highlight` | Draw a ring around an element |
| `scroll` | Scroll to an element or by a pixel amount |
| `zoom` | Zoom the full page toward an element |
| `zoomOut` | Return to the full page before another action |
| `narrate` | Add narration without a new visual action |
| `wait` | Hold the current frame for a fixed time |

Any scene can include `say`. A caption without `say` narrates its own text when a voice provider is enabled.

## Install as an agent skill

Claude Code:

```bash
git clone https://github.com/Gregfranc/video-explainer-skill.git ~/.claude/skills/video-explainer
```

Codex:

```bash
git clone https://github.com/Gregfranc/video-explainer-skill.git ~/.codex/skills/video-explainer
```

Restart the agent after installation. Then ask:

> Make a narrated walkthrough of this dashboard and save it as an MP4.

## Safety

- Keep `.env`, `.auth/`, `output/`, and voice cache files private.
- Use a test account when a scene clicks or types on a live application.
- Do not place passwords, cookies, tokens, or customer data inside scene files.
- Review every scene before rendering against a production system.
- Use `--voice=none` until the script is ready to avoid unnecessary provider charges.

## Contributing

Issues and pull requests are welcome. If this saves you time, star the repository so other builders can find it.
