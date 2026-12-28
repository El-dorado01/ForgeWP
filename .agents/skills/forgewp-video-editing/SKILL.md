---
name: forgewp-video-editing
description: Edit and master ForgeWP YouTube tutorial videos (Chapter 8+) from Claude's pre-timed raw screen recordings, Alan's voiceover MP3s, finished whiteboard videos, PNG overlays, and overlay cue sheets—matching the established series style (Cabin Sketch Bold animated title card, clipped spring-bounce overlays with hard-cut exits, studio-pure double-tap button SFX, beginner-friendly pacing with zero trimmed pauses, typing speed-up hold compensation, 2–4s post-action readability holds, read-twice overlay holds, ~1s inter-scene spacing, -16.0 LUFS / -1.0 dBTP mastering, mandatory QA gates, and chapter-folder Drive delivery). Never record raw screen footage.
---
# ForgeWP Video Editing — Series Production Standard

This skill locks down the production workflow for **ForgeWP YouTube tutorial videos (Chapter 8+)**, combining the visual/audio series style reverse-engineered from **Chapters 3, 4, and 7** (`IMG_2375.mp4`, `IMG_2376.mp4`) with the **beginner-friendly pre-timed editing workflow** so viewers see zero discontinuity from chapter to chapter and can follow along without constantly pausing.

## Bundled Assets & Scripts

- `assets/button_sfx.wav` — Studio-pure double-tap button SFX (48 kHz stereo PCM16, `200.0 ms`, Tap 1 peak @ `38.29 ms` / `1542 Hz`, Tap 2 peak @ `130.50 ms` / `2275 Hz`, gap `92.21 ms`, digital silence `0.000000` RMS in gap; peak `-0.45 dBFS`, extracted via 29-hit median stacking).
- `scripts/render_title_card.py` — Reusable `Cabin Sketch Bold` animated chapter title card generator (`1920×1080 @ 30 fps`, `4.000s` exact, silent 48 kHz stereo AAC).

## Prerequisites

Ensure host tools exist before editing:
- `ffmpeg` / `ffprobe`
- `fonts-cabinsketch` (`CabinSketch-Bold.ttf` — install via `sudo apt-get install -y fonts-cabinsketch`)
- Python 3 packages: `faster-whisper`, `pillow`, `numpy`

---

## 1. Workflow Roles, Chapter Folder & Readiness Gate

### Who Does What
- **Claude** makes the script, Alan's voiceover, finished whiteboard videos, PNG overlays, overlay cue sheet, and raw screen recordings. **This editing agent does not record raw screen footage.**
- **Editor (this agent)** produces the final edited and mastered video in the established series style: title card, overlay animations, button sound effect, clean cuts, beginner-friendly pacing, `-16.0 LUFS` / `-1.0 dBTP` sound levels, and all quality checks.
- **User** reviews the final video.

### Source Folder & Readiness Gate
- **One folder per chapter:** Each chapter has its own Google Drive folder (e.g., `Chapter 08 recordings`). Use **only** the files in that chapter's folder.
- **Read the overlay cue sheet first** (for Chapter 8: `ch08-overlay-cues.md`). It lists the exact spoken words that trigger each overlay.
- **Wait for confirmation:** Do **not** start editing until the user confirms the chapter folder is complete.
- **Missing-asset gate (no fabrication):** Before editing, confirm every scene has its required raw recording + voiceover MP3 or finished whiteboard video. If a scene has no recording, voiceover, or whiteboard, **stop and tell the user — never invent or fabricate a replacement.**

---

## 2. Ingestion & Forensic Analysis

Before writing any EDL, perform all three passes:

1. **Full media inventory & dynamic scene classification:** Download only files from that chapter's folder (raw screen recordings, finished whiteboard/recap MP4s, Alan's voiceover MP3s, PNG overlays, and the overlay cue sheet). Probe resolution, fps, duration, audio LUFS, silence spans, and PNG RGBA dimensions. **Never assume fixed scene numbers** — classify each scene strictly from the folder contents: any scene that ships with a finished whiteboard video stays intact as a `reference` scene (in Chapter 8, those are Scenes `2`, `5`, and `12`); scenes backed by a raw screen recording + voiceover MP3 are `edited` scenes. Cross-reference every supplied overlay PNG against the overlay cue sheet.
2. **Word-level voiceover transcription:** Run `faster-whisper` (`small.en`, `int8`, `vad_filter=False`) decoding via `ffmpeg` to 16 kHz `f32le` numpy arrays (avoids PyAV metadata bugs). Use word-level timestamps to locate exact cue-sheet trigger words and safe silence points for freeze-frame silence insertion (**never** to trim built-in pauses).
3. **1 fps–2 fps visual micro-audit (NON-NEGOTIABLE):** Extract contact sheets over every coding walkthrough, terminal run, hover tooltip, file-tree Explorer click, and browser menu click sequence. Record exact second-level timestamps for:
   - Every Explorer folder expansion / file click / `New File` action.
   - Every typing span (start and completion) so any typing speed-up is matched with an equal-duration hold on the finished code.
   - Every finished code edit, `Ctrl+S` save, and browser or terminal result appearance (to verify `2.0–4.0s` readability holds).
   - Every VS Code highlight, intentional hover tooltip, and silent long wait (installs, exports, uploads where nobody is speaking).
   - Any unintentional capture glitch, typo, or retake recording.

---

## 3. Beginner-Friendly Pacing & Editorial Rules (CRITICAL — HIGHEST PRIORITY)

Viewers are beginners following along step by step and should **not** have to keep pausing the video. Where older editing habits differ from these rules, **these rules win**:

### A. Keep Pre-Timed Sync Intact & NEVER Trim Pauses
- Each raw recording is **already timed to its voiceover, with pauses built in**. Keep the recording and voiceover locked in sync from start to finish.
- **Never trim pauses** in the voiceover or in the raw recording. Do not cut, shorten, or tighten silent breathing room or follow-along pauses.

### B. Strict Speed-Up Policy
- **Typing:** You may speed up slow typing (typically `1.5×–3.5×`). **Whenever you speed up typing, freeze/hold on the finished code for the exact amount of time saved**, so the picture stays locked in sync with the voiceover.
- **Silent long waits only:** You may speed up long waits such as installs, exports, and uploads **only where nobody is speaking**.
- **Nothing else:** Never speed up any other footage (scrolling, mouse movement, UI clicks, code explanations, or previews during speech).

### C. Mandatory Post-Action Readability Holds (Freeze + Matching Voice Silence)
- After **new code is finished**, **a file is saved**, or **a result appears**, the screen **must stay still and readable for at least `2.0s`**.
- Use **`3.0–4.0s`** for several lines of code.
- If the raw clip does not naturally give enough still time, **freeze the picture on that frame AND insert the exact same length of silence into the voiceover** so audio and video stay in sync.
- **Log every freeze** (scene, timestamp, duration, reason) for the delivery report.

### D. Overlay Readability & Inter-Scene Spacing
- Keep each overlay up **long enough to read twice at a relaxed pace** (typically `>= 4.0s` for short labels/hooks/commands and `5.0–8.0s+` for multi-line callouts), **without covering code or UI being discussed**.
- Leave **about `1.0s` (`0.9–1.2s`)** between scenes.

### E. File-Opening Visibility & Bidirectional Highlight Lock
- **Never jump directly into an already-open code file.** Viewers must see which file is being edited and where it lives in the project. Always retain Explorer folder navigation / file clicks (or right-click → `New File` creation).
- **Guard both sync directions — video must neither lag behind voice nor run ahead of voice:** verify highlights, hovers, and UI clicks start and end aligned with their spoken clauses without leaking early into the next highlight or dropping mid-explanation.

### F. Hygiene & Encoding Standard
- **Cut only unintended capture artifacts** (e.g., stray OBS start/stop controls, task-switcher flashes, private chat windows, accidental blank tabs, unintended error retakes) — never cut intentional follow-along pauses or deliberate teaching errors (e.g., a local 404 before adding a route).
- **Swap in clean retakes** whenever a later recording replaces a mistake in an earlier clip (verify every filename/line visually).
- **Encoding standard:** `1920×1080 @ 30 fps`, H.264 High Level `4.1`, `crf 17`, `preset medium`, `yuv420p`, `-g 60`, `-video_track_timescale 30000`, AAC `192k`, `48 kHz` stereo, `-movflags +faststart`.

---

## 4. Exact Series Chapter Title Card Spec

Always place a silent **`4.000s` (`120 frames`)** title card **immediately after the opening scene (Scene 01), before the first main chapter scene**:

- **Tool:** Run bundled `scripts/render_title_card.py`:
  ```bash
  python3 scripts/render_title_card.py --chapter <N> --title "<Title Case Subtitle>" --out <out.mp4>
  ```
- **Exact text rule:** Line 1 = `Chapter <N>:`; Line 2 = **Title Case (Every Word Capitalized)** matching the series chapter title (e.g., `Custom Fields and Site Settings`, `Show Your WordPress Posts`). Do **not** include a literal slash.
- **Visual design (2× supersampled, Lanczos downscaled):**
  - Solid background `#CBCBCB` (`rgb(203, 203, 203)`).
  - Font: `CabinSketch-Bold.ttf` (`142 px` base, auto-scaled down only if Line 2 exceeds `1740 px` width including outline).
  - 2-layer render: thick rounded `#000000` outer border + solid black hatch backing (`11 px` @ `1×` disk dilation), topped with `#F8B903` (`rgb(248, 185, 3)`) golden-yellow hatching fill.
- **Exact 120-frame timing:**
  - `f0–f15` (`16f`, `0.533s`): blank `#CBCBCB`
  - `f16–f33` (`18f`, `0.600s`): left-to-right per-character fade-in (`3f` ramp per char)
  - `f34–f89` (`56f`, `1.867s`): solid hold
  - `f90–f107` (`18f`, `0.600s`): right-to-left reverse per-character erase-off (`3f` ramp)
  - `f108–f119` (`12f`, `0.400s`): blank `#CBCBCB`
- **Audio:** Silent (`48 kHz` stereo AAC).

---

## 5. Exact Overlay Animation, Button SFX, Scaling & Anchors

### Default-Use with Selective Omission (No 100% Quota)
- **There is no rule requiring `100%` of overlays to be used.** Claude now sends only the important overlays, so **use them by default**.
- **Leave an overlay out only if it covers something important or crowds the screen.**
- Record every omitted overlay (filename and reason) and report it to the user on delivery.

### A. Scaling (Pre-scale with Pillow Lanczos)
- `badge-*`: height `165 px` (default `bottom-right`).
- Progressive multi-step cards (e.g., `loop-props-*`): `scale = 0.37`, identical size across progressive steps (default `bottom-right`).
- Tall multi-line callouts (e.g., `callout-no-props`, `callout-two-loops`, `callout-three-hooks`): fit inside `840 × 260` (default `bottom-center`).
- `cmd-*`: fit inside `900 × 120` (default `mid-center`).
- Standard callouts / hooks / files / classes: `min(0.38, 840/w, 200/h)` (default `bottom-center`).

### B. Context-Aware Anchors (`1920×1080`)
- `bottom-center`: `((1920 - w) // 2, 985 - h)` — default for VS Code callouts/hooks/files.
- `mid-center`: `((1920 - w) // 2, 540 - h // 2)` — terminal commands (`cmd-*`).
- `mid-center-hi`: `((1920 - w) // 2, 435 - h // 2)` — browser preview callouts clearing lower cards.
- `bottom-right`: `(1920 - w - 56, 995 - h)` — progressive multi-step cards, tall side callouts, badges.
- `bottom-left`: `(64, 995 - h)` — Gutenberg editor popovers/shortcuts where right sidebar is busy.
- `top-right`: `(1920 - w - 48, 225)` — clears Chrome bookmarks + WordPress admin bar when bottom text must stay clear.

### C. Clipped Vertical Spring-Bounce Entrance + Hard-Cut Exit
Match `IMG_2375.mp4` strictly:
- **`anim: "spring"` (default):** Animate overlay inside a fixed transparent RGBA clip canvas (`w × ch`, `pad_y = max(22, round(0.11 * h))`, clamped to `[0, 1080]`, `y_rest_local = y - y_clip_top`, `A = min(600, max(360, round(2.45 * h)))`):
  ```
  overlay=x=0:y='if(lt(t,1.0),{y_rest_local}+{A}*exp(-6.0*t)*cos(18.849556*t),{y_rest_local})':eval=frame:format=auto:shortest=1,format=rgba
  ```
  **Always pass `format=auto`** on the inner RGBA overlay (otherwise FFmpeg drops alpha to `yuv420p` and draws a black box!). Put the filtergraph in a `-filter_complex_script` file to avoid shell escaping errors.
- **`anim: "swap"`:** Used for steps 2+ of progressive in-place reveals. Instant clean swap at exact `(x, y)` with zero bounce.
- **Exit:** **Instant hard-cut exit** (`fade_out = 0.0`). Snap overlay `start` and `end` to exact `30 fps` frame boundaries. Keep `>= 0.25s` clean gap between consecutive non-swap overlays.

### D. Button SFX Mixing
- Trigger bundled `assets/button_sfx.wav` at the exact overlay `start` sample (`int(round(start * 48000))`) for every overlay entrance (`sfx: true`), **including** progressive `swap` steps.
- **Exact gain staging order:**
  1. Assemble voice-only 48 kHz stereo PCM track and measure integrated LUFS.
  2. Apply fixed linear gain to bring voice to **`-16.0 LUFS`**.
  3. Mix `button_sfx.wav` scaled by **`0.56`** (`-5.0 dBFS` peak) at each overlay start.
  4. Pipe float32 mixed audio into `alimiter=limit=0.89:attack=3:release=40:level=0` (`-1.0 dBTP` ceiling) → PCM16 48 kHz stereo.
- **Zero background music** (matches series standard).

### E. Cue-Sheet Keyword-Onset Timing & Read-Twice Hold Rule
- **Read the chapter's overlay cue sheet first** (e.g., `ch08-overlay-cues.md`) to get the exact trigger words for each overlay.
- **Never trigger overlays at the start of a sentence or on lead-in words.** Trigger on the exact cue-sheet keyword, code symbol, or punchline word using Whisper word-level timestamps:
  ```
  vo_start = trigger_word_start + 0.05
  ```
  Target window: **`[trigger_word_start - 0.05s, trigger_word_start + 0.15s]`** (so the ~`0.25s` spring peak lands cleanly on the stressed keyword).
- **Read-twice hold duration:** Keep `vo_end` long enough that a beginner can **read the entire overlay twice at a relaxed pace** (minimum `>= 4.0s` for short labels/hooks/commands, `5.0–8.0s+` for multi-line callouts), provided it does not cover code or UI being discussed or collide with the next overlay.

---

## 6. Scene Structure & Transitions

**Never assume fixed scene numbers** — build scene order and types strictly from that chapter's own script and delivered assets:

1. **Opening Scene / Cold Open (Scene 01):** Build from **that chapter's own script and recordings** (never copy Chapter 7's homepage → single post → archive shot list). Match each spoken beat to the relevant footage from that chapter, using **`0.4s` dip-to-black** (`0.20s` out + `0.20s` in) between distinct preview shots. **Engineering note:** Apply `dip-to-black` fades **per beat segment** (`fade=t=in` on segment 0 / `fade=t=out` on the last segment), never by chaining `fade=t=out` and `fade=t=in` on the same concatenated video stream (which zeroes frames outside both windows).
2. **Chapter Title Card (`scene_01b_title`):** Silent `4.000s` Cabin Sketch Bold card immediately after the opening scene.
3. **Finished Whiteboard / Recap Reference Scenes (ANY scene number):** Any scene that comes with a finished whiteboard video **stays intact as a `reference` scene** (in Chapter 8, those are Scenes `2`, `5`, and `12`). Keep its video intact, level audio to `-16.0 LUFS` (`-1.0 dBTP` limiter), and use `fade_out: 0.35` when transitioning from a bright whiteboard into a dark-UI coding scene (and `fade_in: 0.35` when entering a mid-chapter whiteboard from a dark-UI scene for a smooth transition).
4. **Edited Coding / Browser Scenes (any non-reference scene after the title card):** Use `fade_in: 0.35` when entering directly after a whiteboard reference scene; between consecutive coding/browser scenes, use direct clean cuts (`fade_in: 0.0`, `fade_out: 0.0`).
5. **Inter-Scene Spacing (~`1.0s`):** Leave **about `1.0s` (`0.9–1.2s`)** of breathing room between scenes (using the end hold / tail pause of each scene, keeping transitions clean without awkward dead flashes).
6. **Master concat:** Concatenate all scenes in chapter order with `-c:v copy -af "aresample=async=1:first_pts=0" -c:a aac -b:a 192k -ar 48000 -ac 2 -movflags +faststart`. Confirm **zero concat warnings**.

---

## 7. Mandatory Quality Checks (QA Gates)

1. **Missing-Asset & Cue-Sheet Pre-Flight:** Confirm every scene has its required recording + voiceover or finished whiteboard video (stop if missing), and confirm every placed overlay `vo_start` lands within `[-0.05s, +0.15s]` of its cue-sheet trigger word on Whisper word timestamps.
2. **Smoke test first:** Render `scene_01b_title` and one representative coding scene before batch-rendering the full chapter. Visually inspect `qa_title_compare.jpg` (typography, color, outline, centering, type-on/erase-off) and `qa_spring_verify.jpg` (15-frame clipped bounce, zero black alpha box, 1-frame hard-cut exit).
3. **Batch render** remaining scenes (3–4 per command to avoid timeouts), then concat master.
4. **Pace & Beginner Follow-Along QA Gate (MANDATORY):**
   - **Pre-timed sync & zero trimmed pauses:** Verify raw recording and voiceover stay locked in sync start-to-finish and confirm **zero built-in pauses** were trimmed from either the voiceover or the raw recording.
   - **Speed-up audit:** Confirm speed-ups were applied **only** to typing (each compensated with an equal-duration freeze-hold on the finished code) or silent long waits (installs, exports, uploads where nobody is speaking) — nothing else.
   - **Post-action readability hold audit:** Confirm every completed code edit, file save, and appeared result stays still and readable for **at least `2.0s`** (**`3.0–4.0s`** for several lines of code). Confirm matching silence was inserted into the voiceover for every freeze-frame added, and compile the exact freeze log (scene, timestamp, duration, reason).
   - **Overlay readability & placement audit:** Confirm every placed overlay stays visible **long enough to read twice at a relaxed pace** and never covers code or UI being discussed on `qa_overlays_*.jpg`. Compile the exact list of any omitted overlays and why they were skipped.
   - **Inter-scene spacing audit:** Confirm **about `1.0s` (`0.9–1.2s`)** spacing between scenes.
5. **Technical Audio/Video & Visual Sync QA Gates (`qa_verify.py`):**
   - Every audio scene within `[-16.6, -15.4] LUFS`, true peak `<= -0.7 dBTP`.
   - Master within `[-16.5, -15.5] LUFS`, true peak `<= -0.7 dBTP`, A/V duration diff `<= 0.06s` (per-scene `< 0.05s`).
   - Automated black-frame mean-brightness guard (`>= 10.0`) on every scene `START (+0.4s)` and `END (-0.4s)` frame in `qa_scene_edges.jpg`.
   - Beat-by-beat visual sync sheet (`qa_beat_sync_*.jpg`): start/mid/end frames labeled with `beat_id` and spoken VO snippet confirming visual/audio lock in both directions.
   - Inspect `qa_scene_edges.jpg`, `qa_overlays_*.jpg`, click-sync sheet, and preview tour sheet before delivering.

---

## 8. Delivery & Google Drive Rules

- **Pre-authorized upload:** Upload the final edited video to **the same chapter's Google Drive folder**, named like earlier chapters:
  ```
  Chapter <NN> — <Chapter Title>.mp4
  ```
  (For example: `Chapter 08 — Custom Fields and Site Settings.mp4`.) The user grants standing permission to upload the final edit there for every chapter.
- **Strict Drive safety:** Do **not** delete, rename, or replace any other file, and do **not** change sharing settings. Keep the local render workspace cached so requested tweaks re-render per scene quickly.
- **Mandatory delivery report:** After uploading, send the user:
  1. Final video length (plus uploaded filename and link).
  2. Any overlays left out (and why).
  3. Every place where the picture was frozen (scene, timestamp, duration, reason).
  4. Anything specific the user should check.

---

## 9. Continuous Skill Evolution (MANDATORY)

Treat this skill as a living production handbook so the user never has to repeat the same correction twice:
- Whenever the user flags a repeatable editing, timing, sync, visual, audio, overlay, or workflow issue on any chapter:
  1. Diagnose the exact root cause and fix it in the current chapter.
  2. Generalize the fix into a crisp rule + concrete QA check in this `SKILL.md` (keeping `SKILL.md` concise and well under `24,000` bytes).
  3. Persist the updated skill across whichever stores are active in the session:
     - **Antigravity Remote:** run `update_skill(name="forgewp-video-editing", ...)` while preserving bundled `assets/button_sfx.wav` and `scripts/render_title_card.py`.
     - **Local laptop / repo:** update `SKILL.md` in `~/.gemini/config/skills/forgewp-video-editing/` and/or `.agents/skills/forgewp-video-editing/` in `El-dorado01/ForgeWP` (committing updates when confirmed).
  4. Briefly report in chat what new rule/QA check was saved to the skill.
