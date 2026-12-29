---
name: forgewp-video-editing
description: Edit and master ForgeWP YouTube tutorial videos (Chapter 8+) from Claude's pre-timed raw screen recordings, Alan's voiceover MP3s, finished whiteboard videos, PNG overlays, and overlay cue sheets—matching the established series style (Cabin Sketch Bold animated title card between Scene 1 and Scene 2, clipped spring-bounce overlays with hard-cut exits, studio-pure double-tap button SFX, 1.0x locked A/V pace starting at 0:00 with zero speed changes/pause trims/freezes/added silence, -16.0 LUFS / -1.0 dBTP mastering, mandatory QA gates, and approval-gated full-quality delivery to ForgeWP final videos). Never record raw screen footage or upload to YouTube.
---
# ForgeWP Video Editing — Series Production Standard

This skill locks down the production workflow for **ForgeWP YouTube tutorial videos (Chapter 8+)**, combining the visual/audio series style reverse-engineered from **Chapters 3, 4, and 7** (`IMG_2375.mp4`, `IMG_2376.mp4`) with the **1:1 pre-timed editing workflow** so viewers see zero discontinuity from chapter to chapter.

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
- **Claude** makes the script, Alan's voiceover, finished whiteboard videos, PNG overlays, overlay cue sheet, and raw screen recordings, and handles **YouTube uploads**. **This editing agent does not record raw screen footage or upload to YouTube.**
- **Editor (this agent)** produces the final edited and mastered video in the established series style: title card, overlay animations, button sound effect, clean cuts, `-16.0 LUFS` / `-1.0 dBTP` sound levels, and all quality checks.
- **User** reviews and approves the final video before it is uploaded to the shared finals folder.

### Source Folder & Readiness Gate
- **One raw folder per chapter (READ-ONLY):** Raw files come from each chapter's own Google Drive folder (e.g., `Chapter 08 recordings`). Use **only** the files in that chapter's folder. **Only read from it — never change, upload to, or delete anything there.**
- **Read the overlay cue sheet first** (for Chapter 8: `ch08-overlay-cues.md`). It lists the exact spoken words that trigger each overlay.
- **Wait for confirmation:** Do **not** start editing until the user confirms the chapter folder is complete.
- **Missing-asset gate (no fabrication):** Before editing, confirm every scene has its required raw recording + voiceover MP3 or finished whiteboard video. If a scene has no recording, voiceover, or whiteboard, **stop and tell the user — never invent or fabricate a replacement.**

---

## 2. Ingestion & Forensic Analysis

Before writing any EDL, perform all three passes:

1. **Full media inventory & dynamic scene classification:** Download only files from that chapter's folder (raw screen recordings, finished whiteboard/recap MP4s, Alan's voiceover MP3s, PNG overlays, and the overlay cue sheet). Probe resolution, fps, duration, audio LUFS, silence spans, and PNG RGBA dimensions. Verify each recorded scene has a matching-length pair (`chNN-scene-NN-recording.mp4` + `chNN-scene-NN-*.mp3`). **Never assume fixed scene numbers** — classify each scene strictly from the folder contents: any scene that ships with a finished whiteboard video stays intact as a `reference` scene (in Chapter 8, those are Scenes `2`, `5`, and `12`); scenes backed by a raw screen recording + voiceover MP3 are `edited` scenes. Cross-reference every supplied overlay PNG against the overlay cue sheet.
2. **Word-level voiceover transcription:** Run `faster-whisper` (`small.en`, `int8`, `vad_filter=False`) decoding via `ffmpeg` to 16 kHz `f32le` numpy arrays (avoids PyAV metadata bugs). Use word-level timestamps strictly to confirm exact cue-sheet trigger words (**never** to cut or trim pauses).
3. **Visual cue-frame audit (NON-NEGOTIABLE):** Render gallery sheets of all supplied PNG overlays and extract video frames at each cue trigger (`trigger + 0.8s`) and end window (`min(until + 1.5s, scene_dur - 0.5s)`), plus start/end edge frames (`+0.2s` / `-0.2s`) of every raw and reference scene. Visually inspect them to choose clean, non-occluding anchors for every overlay and check whether whiteboards already fade at their edges.

---

## 3. Pace Rules & Full-Quality Standard (HIGHEST PRIORITY)

The typing in the raw recordings is **already fast** and the **pauses are already right**:

- **Start together at `0:00`:** Start each raw recording and its matching voiceover MP3 together at `0:00`.
- **Keep `1.0×` speed throughout:** Do **not** change the speed of either the video or the voiceover (no typing speed-ups, no wait speed-ups, no slowdowns).
- **Never trim pauses:** Do **not** cut, shorten, or tighten pauses in either the voiceover or the recording.
- **Never add freezes or silence:** Do **not** add freeze frames or artificial silence — not after typing, not for post-action readability holds, not for overlays, and not as spacers between scenes.
- **Overlay readability without freezing:** Keep each overlay up long enough to read comfortably without covering discussed code or UI. Where the cue sheet's `"Until"` time leaves too little time to read an overlay, **extend the overlay cleanly into the next sentence** (keeping `>= 0.25s` clean gap before the next non-swap overlay) — **never freeze the video for it**.
- **Full-quality encoding standard (never shrink or compress to save space):** `1920×1080 @ 30 fps`, H.264 High Level `4.1`, `crf 17`, `preset medium`, `yuv420p`, `-g 60`, `-video_track_timescale 30000`, single video encode per scene + `-c:v copy` concat on the master (zero second-generation video re-encoding), AAC `192k`, `48 kHz` stereo, `-movflags +faststart`.

---

## 4. Exact Series Chapter Title Card Spec

Always place a silent **`4.000s` (`120 frames`)** title card **between Scene 1 and Scene 2** (immediately after the opening scene, before the first main chapter scene):

- **Tool:** Run bundled `scripts/render_title_card.py`:
  ```bash
  python3 scripts/render_title_card.py --chapter <N> --title "<Title Case Subtitle>" --out <out.mp4>
  ```
- **Exact text rule:** Line 1 = `Chapter <N>:`; Line 2 = **Title Case (Every Word Capitalized)** matching the series chapter title (e.g., `Custom Fields & Site Settings`, `Show Your WordPress Posts`). Do **not** include a literal slash.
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
- **There is no rule requiring `100%` of overlays to be used.** Claude sends only the important overlays, so **use them by default**.
- **Leave an overlay out only if it covers something important or crowds the screen.**
- Record every omitted overlay (filename and reason) and report it to the user on delivery.

### A. Scaling (Pre-scale with Pillow Lanczos)
- `badge-*`: height `165 px` (default `bottom-right`).
- Progressive multi-step cards (e.g., `loop-props-*`, `setting-parts-*`, `field-group-*`): `scale = 0.37` (or exact matched box fitting comfortably without covering active code/fields), identical size and exact `(x, y)` anchor across progressive steps (default `bottom-right`).
- Tall multi-line callouts / card drawings (e.g., `card-no-number.png`): fit inside `840 × 260` (keep `card-no-number.png` clear of real post cards).
- `cmd-*`: fit inside `900 × 120` (default `mid-center`).
- Standard callouts / hooks / files / classes / `place-*`: `min(0.38, 840/w, 200/h)` (default `bottom-center`).

### B. Context-Aware Anchors (`1920×1080`)
- `bottom-center`: `((1920 - w) // 2, 985 - h)` — default for VS Code callouts/hooks/files.
- `mid-center`: `((1920 - w) // 2, 540 - h // 2)` — terminal commands (`cmd-*`).
- `mid-center-hi`: `((1920 - w) // 2, 435 - h // 2)` — browser preview callouts clearing lower cards.
- `bottom-right`: `(1920 - w - 56, 995 - h)` — progressive multi-step cards, tall side callouts, badges.
- `bottom-left`: `(64, 995 - h)` — Gutenberg/WordPress screens where right sidebar is busy.
- `top-right`: `(1920 - w - 48, 225)` — clears Chrome bookmarks + WordPress admin bar when bottom text must stay clear.

### C. Clipped Vertical Spring-Bounce Entrance + Hard-Cut Exit
Match `IMG_2375.mp4` strictly:
- **`anim: "spring"` (default):** Animate overlay inside a fixed transparent RGBA clip canvas (`w × ch`, `pad_y = max(22, round(0.11 * h))`, clamped to `[0, 1080]`, `y_rest_local = y - y_clip_top`, `A = min(600, max(360, round(2.45 * h)))`):
  ```
  overlay=x=0:y='if(lt(t,1.0),{y_rest_local}+{A}*exp(-6.0*t)*cos(18.849556*t),{y_rest_local})':eval=frame:format=auto:shortest=1,format=rgba
  ```
  **Always pass `format=auto`** on the inner RGBA overlay (otherwise FFmpeg drops alpha to `yuv420p` and draws a black box!). Put the filtergraph in a `-filter_complex_script` file to avoid shell escaping errors.
- **`anim: "swap"`:** Used for steps 2+ of progressive in-place reveals (`*-2`, `*-3`). Instant clean swap at exact `(x, y)` with zero bounce and `end_prev == start_next` (zero flicker gap).
- **Exit:** **Instant hard-cut exit** (`fade_out = 0.0`). Snap overlay `start` and `end` to exact `30 fps` frame boundaries. Keep `>= 0.25s` clean gap between consecutive non-swap overlays.

### D. Button SFX Mixing
- Trigger bundled `assets/button_sfx.wav` at the exact overlay `start` sample (`int(round(start * 48000))`) for every overlay entrance (`sfx: true`), **including** progressive `swap` steps.
- **Exact gain staging order:**
  1. Assemble voice-only 48 kHz stereo PCM track and measure integrated LUFS.
  2. Apply fixed linear gain to bring voice to **`-16.0 LUFS`**.
  3. Mix `button_sfx.wav` scaled by **`0.56`** (`-5.0 dBFS` peak) at each overlay start.
  4. Pipe float32 mixed audio into `alimiter=limit=0.89:attack=3:release=40:level=0` (`-1.0 dBTP` ceiling) → PCM16 48 kHz stereo.
- **Zero background music** (matches series standard).

### E. Cue-Sheet Keyword-Onset Timing & Non-Freezing Readability Extension
- **Read the chapter's overlay cue sheet first** (e.g., `ch08-overlay-cues.md`) to get exact trigger words and `"Until"` times.
- **Never trigger overlays at the start of a sentence or on lead-in words.** Align to the exact cue-sheet keyword using Whisper word-level timestamps: `start = trigger_word_start + 0.05` (target `[-0.05s, +0.15s]`).
- **Readability without freezing:** If `"Until" - "Trigger"` leaves too little time to read comfortably, extend `end` into the next sentence (keeping `>= 0.25s` gap before the next non-swap overlay and staying clear of newly active code/UI) — **never freeze the video**.

---

## 6. Scene Structure & Transitions

**Never assume fixed scene numbers** — build scene order and types strictly from that chapter's own script and delivered assets:

1. **Opening Scene / Cold Open (Scene 01):** Build from **that chapter's own script and recording** (never copy Chapter 7's shots). Paired `1:1` with its voiceover starting at `0:00`.
2. **Chapter Title Card (`scene_01b_title`):** Silent `4.000s` Cabin Sketch Bold card **between Scene 1 and Scene 2**.
3. **Finished Whiteboard / Recap Reference Scenes (ANY scene number):** Any scene that comes with a finished whiteboard video **stays intact as a `reference` scene** (in Chapter 8, those are Scenes `2`, `5`, and `12`). Keep its video intact, level audio to `-16.0 LUFS` (`-1.0 dBTP` limiter), and use `0.35s` fade transitions between bright whiteboards and dark-UI coding scenes where the raw whiteboard does not already fade.
4. **Edited Coding / Browser Scenes:** Paired `1:1` at `0:00` and `1.0×` speed, with direct clean cuts between consecutive dark-UI scenes and **no added silence or black spacers** (pauses are already built into each recording).
5. **Master concat:** Concatenate all scenes in chapter order with `-c:v copy -af "aresample=async=1:first_pts=0,apad,atrim=0:<exact_total_dur>" -c:a aac -b:a 192k -ar 48000 -ac 2 -t <exact_total_dur> -movflags +faststart`. Confirm **zero concat warnings**.

---

## 7. Mandatory Quality Checks (QA Gates)

1. **Missing-Asset & Cue-Sheet Pre-Flight:** Confirm every scene has its required recording + voiceover or finished whiteboard video (stop if missing), confirm every paired scene starts together at `0:00` with matching lengths, and verify every placed overlay `start` lands within `[-0.05s, +0.15s]` of its cue-sheet trigger word on Whisper word timestamps.
2. **Smoke test first:** Render `scene_01b_title`, one standard coding scene, and one progressive-card scene before batch-rendering. Visually inspect `qa_title_compare.jpg` (text, color, outline, centering, animation), `qa_spring_verify.jpg` (15-frame clipped bounce, zero black alpha box, 1-frame hard-cut exit), and `qa_swap_verify.jpg` (seamless in-place `1→2→3` swap with zero flicker).
3. **Batch render** remaining scenes (in manageable groups), then concat master.
4. **1:1 Pace & Title Placement QA Gate (MANDATORY):**
   - Confirm every recorded scene starts video + voiceover together at `0:00` at **`1.00×` speed** (scene duration matches raw recording within `±0.05s`).
   - Confirm **zero pauses trimmed**, **zero speed changes**, **zero freeze frames**, and **zero artificial silence added**.
   - Confirm the silent **`4.000s` Cabin Sketch Bold chapter title card** is placed between **Scene 1 and Scene 2**.
   - Confirm every short-`"Until"` overlay that needed extra reading time extends cleanly into the next sentence without overlapping the next non-swap overlay or covering active code/UI.
5. **Technical Audio/Video & Visual QA Gates (`qa_verify.py`):**
   - Every audio scene within `[-16.6, -15.4] LUFS`, true peak `<= -0.7 dBTP`.
   - Master within `[-16.5, -15.5] LUFS`, true peak `<= -0.7 dBTP`, A/V duration diff `<= 0.06s` (per-scene `< 0.05s`).
   - Automated black-frame mean-brightness guard (`>= 10.0`) on every scene `START (+0.4s)` and `END (-0.4s)` frame in `qa_scene_edges.jpg`.
   - Visually inspect **every single placed overlay** on `qa_overlays_*.jpg` (settled at `start + 1.0s`): crisp scale, zero black alpha box, zero occlusion of code/headings/WordPress fields/real post cards. Log any omitted overlays and reasons.

---

## 8. Delivery & Google Drive Rules

### Where Files Go
- **Raw chapter folders are READ-ONLY** (e.g., `Chapter 08 recordings`): only read from them. **Do not change, upload to, or delete anything there.**
- **Shared finals folder — `ForgeWP final videos`:** Finished approved videos go in one shared folder:
  `https://drive.google.com/drive/folders/1r_ggutold9R1bjNCkWK34Bt42WsLT7q9` (folder ID: `1r_ggutold9R1bjNCkWK34Bt42WsLT7q9`).
- **Finals only:** Put **only the final approved video** in `ForgeWP final videos`. No drafts, project files, audio, overlays, or test exports.

### Before You Upload
- **Approval gate:** Show the user the finished edit first. Upload it to `ForgeWP final videos` **only after the user explicitly says it is approved**.
- **Full quality:** Export at full quality (`1920×1080 @ 30 fps`, H.264 High `4.1`, `crf 17`, `preset medium`, `-c:v copy` concat). **Never shrink or compress the file to save space.**
- **Naming convention:** Match the existing videos in the folder:
  ```
  Chapter <NN> — <Chapter Title>.mp4
  ```
  (For example: `Chapter 08 — Custom Fields & Site Settings.mp4`.)
- **One version per chapter (ask before replacing):** Check `ForgeWP final videos` first; if a video for that chapter already exists and needs replacing, **ask the user first** so there is only ever one version of each chapter.
- **Strict folder safety:** Never rename, move, or delete other videos in `ForgeWP final videos`, and never change sharing settings. Keep the local render workspace cached so requested tweaks re-render quickly.
- **No YouTube uploads:** Do **not** upload anything to YouTube — Claude handles YouTube.

### Post-Upload Report
- After uploading the approved video to `ForgeWP final videos`, send the user:
  1. Exact **file name** (and Drive link).
  2. Exact **length**.
  3. Exact **size**.
  4. Any overlays left out (and why) and anything specific to note if applicable.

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
