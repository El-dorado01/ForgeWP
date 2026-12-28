---
name: forgewp-video-editing
description: Edit and master ForgeWP YouTube tutorial videos (Chapter 8+) to match the exact established series production style—including the Cabin Sketch Bold animated chapter title card, clipped vertical spring-bounce overlay entrances with hard-cut exits, keyword-onset pop-up sync, the studio-pure double-tap button SFX, Explorer file-opening visibility, sub-beat A/V highlight/click micro-sync, seamless scene transitions, -16.0 LUFS / -1.0 dBTP audio mastering, and mandatory QA gates. Use whenever editing, revising, or assembling any ForgeWP tutorial chapter from raw recordings, voiceover MP3s, reference whiteboards, and PNG overlays.
---

# ForgeWP Video Editing — Series Production Standard

This skill locks down the exact production workflow reverse-engineered from **Chapters 3, 4, and 7** plus sample clips (`IMG_2375.mp4`, `IMG_2376.mp4`) so YouTube viewers see zero discontinuity from chapter to chapter.

## Bundled Assets & Scripts

- `assets/button_sfx.wav` — Studio-pure double-tap button SFX (48 kHz stereo PCM16, `200.0 ms`, Tap 1 peak @ `38.29 ms` / `1542 Hz`, Tap 2 peak @ `130.50 ms` / `2275 Hz`, gap `92.21 ms`, digital silence `0.000000` RMS in gap; peak `-0.45 dBFS`, extracted via 29-hit median stacking).
- `scripts/render_title_card.py` — Reusable `Cabin Sketch Bold` animated chapter title card generator (`1920×1080 @ 30 fps`, `4.000s` exact, silent 48 kHz stereo AAC).

## Prerequisites

Ensure host tools exist before editing:
- `ffmpeg` / `ffprobe`
- `fonts-cabinsketch` (`CabinSketch-Bold.ttf` — install via `sudo apt-get install -y fonts-cabinsketch`)
- Python 3 packages: `faster-whisper`, `pillow`, `numpy`

---

## 1. Ingestion & Mandatory Forensic Analysis

Before writing any EDL, perform ALL four passes:

1. **Full media inventory & dynamic scene classification:** Download all raw ingredients (OBS MP4s, reference whiteboard/recap MP4s, voiceover MP3s, cropped RGBA PNG overlays). Probe resolution, fps, duration, audio LUFS, silence spans, and PNG RGBA dimensions. **Never assume fixed scene numbers** — classify each scene from the chapter's actual folder contents: any scene that ships with a finished whiteboard or recap reference MP4 is a `reference` scene (kept intact), while scenes backed by raw OBS screen recordings + voiceover MP3 are `edited` scenes.
2. **Word-level voiceover transcription:** Run `faster-whisper` (`small.en`, `int8`, `vad_filter=False`) decoding via `ffmpeg` to 16 kHz `f32le` numpy arrays (avoids PyAV metadata bugs). Cross-reference every inter-word gap `>= 0.30s` with `ffmpeg silencedetect` (`-35dB`, `>= 0.25s`).
3. **2 fps activity & window-state scan:** Map every OBS start/stop, Windows Task View (`Win+Tab`), desktop flash, private chat/Claude snippet window, blank white Chrome loading tab, VS Code editor, terminal, and WordPress dashboard span.
4. **1 fps visual micro-audit (NON-NEGOTIABLE):** Extract 1 fps contact sheets over EVERY coding walkthrough, terminal run, hover tooltip, file-tree Explorer click, and browser menu click sequence. Record exact second-level timestamps for:
   - Every Explorer folder expansion / file click / `New File` action.
   - Every VS Code blue selection highlight (`<h1>`, `<p>`, grid, prop, class, hook).
   - Every intentional CSS/TS hover tooltip.
   - Every typo, accidental error stack trace, failed command, or retake recording.

---

## 2. Strict Editorial Rules

### A. File-Opening Visibility Rule (CRITICAL)
- **Never jump directly into an already-open code file.** Viewers must see which file is being edited and where it lives in the project.
- Always retain the VS Code Explorer folder navigation / file click (or right-click → `New File` creation) before the editor edits begin (e.g., `src/app/page.tsx`, `src/components/post-card.tsx`, `src/app/globals.css`, `wp.config.ts`).

### B. Sub-Beat A/V Micro-Sync & Bidirectional Highlight Lock Rule (CRITICAL)
- **Guard BOTH directions — video must neither lag behind voice NOR run ahead of voice:**
  - *Prevent video lagging:* **Never lump multi-clause walkthroughs into coarse 7–15s beats.** If voiceover mentions 3 elements in one sentence (e.g., *"one heading, one sentence, and the same three feature cards"* or *"Appearance, Themes, Add Theme, Upload Theme"*), **split the voiceover at natural silent gaps** (with 15 ms linear micro-fades on interior cuts) and lock each clause to its own exact highlight, hover, or UI click sub-beat.
  - *Prevent video jumping ahead (early highlight leak / premature unhighlight):* On the 1 fps contact sheets, record **both** the exact second each highlight **begins** AND the exact second it **ends or moves**. Never allow a beat's trailing segment to leak into the next highlight early, and never leave a `> 6s` beat unsplit if the screen highlight changes state inside it (e.g., hold `<p>{excerpt}</p>` cleanly until *"and the excerpt goes below it"* finishes, cut to `PostCard()` only on *"This card has no props"*, and hold the highlight cleanly without letting it drop/re-highlight mid-explanation).
- Speed up slow typing/loading/upload spinners cleanly (typically `1.5×–3.5×` for typing, `5×–14×` for build/upload spinners) and freeze-hold (`hold_tail: true`) rather than slowing real-time footage below `0.78×`.
- Insert natural breathing holds (`pad_after`: `0.4–2.8s`) where needed so the viewer sees the action complete before the next spoken cue.

### C. Hygiene & Pro Polish
- **Cut completely:** OBS control screens, Windows Task View (`Win+Tab`) switches, desktop wallpapers, blank white Chrome loading tabs, private apps/Claude snippet chats, stray unrelated tooltips, coding typos/errors when clean takes exist, and failed export/build stack traces.
- **Swap in clean retakes** whenever a later recording fixes a mistake in an earlier clip (verify every filename/line visually).
- **Preserve intentional teaching errors** (e.g., deliberate local 404 before adding a route).
- **Encoding standard:** `1920×1080 @ 30 fps`, H.264 High Level `4.1`, `crf 17`, `preset medium`, `yuv420p`, `-g 60`, `-video_track_timescale 30000`, AAC `192k`, `48 kHz` stereo, `-movflags +faststart`.

---

## 3. Exact Series Chapter Title Card Spec

Always place a silent **`4.000s` (`120 frames`)** title card **immediately after the Cold Open (Scene 01), before the first main chapter scene**:

- **Tool:** Run bundled `scripts/render_title_card.py`:
  ```bash
  python3 scripts/render_title_card.py --chapter <N> --title "<Title Case Subtitle>" --out <out.mp4>
  ```
- **Exact text rule:** Line 1 = `Chapter <N>:`; Line 2 = **Title Case (Every Word Capitalized)** matching the series chapter title (e.g., `Show Your WordPress Posts`, `Tour Your ForgeWP Project`, `WordPress Basics`). Do **not** include a literal slash.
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

## 4. Exact Overlay Animation, Button SFX, Scaling & Anchors

### Selective Overlay Usage (CRITICAL)
- **Use only the overlays that genuinely help the viewer.** Do **not** force `100%` of supplied PNG overlays into the edit.
- Skip redundant, low-value, or visually crowded overlays, and respect curated folders where only the important overlays are provided.

### A. Scaling (Pre-scale with Pillow Lanczos)
- `badge-*`: height `165 px` (default `bottom-right`).
- Progressive multi-step cards (e.g., `loop-props-*`): `scale = 0.37`, identical size across progressive steps (default `bottom-right`).
- Tall multi-line callouts (e.g., `callout-no-props`, `callout-two-loops`, `callout-three-hooks`): fit inside `840 × 260` (default `bottom-center`).
- `cmd-*`: fit inside `900 × 120` (default `mid-center`).
- Standard callouts / hooks / files / classes: `min(0.38, 840/w, 200/h)` (default `bottom-center`).

### B. Context-Aware Anchors (`1920×1080`)
- `bottom-center`: `((1920 - w) // 2, 985 - h)` — default for VS Code callouts/hooks/files.
- `mid-center`: `((1920 - w) // 2, 540 - h // 2)` — terminal commands (`cmd-*`).
- `mid-center-hi`: `((1920 - w) // 2, 435 - h // 2)` — browser preview callouts clearing lower post cards.
- `bottom-right`: `(1920 - w - 56, 995 - h)` — progressive multi-step cards (e.g., `loop-props-*`), tall side callouts, badges.
- `bottom-left`: `(64, 995 - h)` — Gutenberg editor popovers/shortcuts where right sidebar is busy.
- `top-right`: `(1920 - w - 48, 225)` — clears Chrome bookmarks + WordPress admin bar when bottom text must stay clear.

### C. Clipped Vertical Spring-Bounce Entrance + Hard-Cut Exit
Match `IMG_2375.mp4` strictly:
- **`anim: "spring"` (default):** Animate overlay inside a fixed transparent RGBA clip canvas (`w × ch`, `pad_y = max(22, round(0.11 * h))`, clamped to `[0, 1080]`, `y_rest_local = y - y_clip_top`, `A = min(600, max(360, round(2.45 * h)))`):
  ```
  overlay=x=0:y='if(lt(t,1.0),{y_rest_local}+{A}*exp(-6.0*t)*cos(18.849556*t),{y_rest_local})':eval=frame:format=auto:shortest=1,format=rgba
  ```
  **Always pass `format=auto`** on the inner RGBA overlay (otherwise FFmpeg drops alpha to `yuv420p` and draws a black box!). Put the filtergraph in a `-filter_complex_script` file to avoid shell escaping errors.
- **`anim: "swap"`:** Used for steps 2+ of progressive in-place reveals (e.g., `loop-props-2`, `loop-props-3`). Instant clean swap at exact `(x, y)` with zero bounce.
- **Exit:** **Instant hard-cut exit** (`fade_out = 0.0`). Snap overlay `start` and `end` to exact `30 fps` frame boundaries. Keep `>= 0.25s` clean gap between consecutive non-swap overlays.

### D. Button SFX Mixing
- Trigger bundled `assets/button_sfx.wav` at the exact overlay `start` sample (`int(round(start * 48000))`) for every overlay entrance (`sfx: true`), **including** progressive `swap` steps.
- **Exact gain staging order:**
  1. Assemble voice-only 48 kHz stereo PCM track and measure integrated LUFS.
  2. Apply fixed linear gain to bring voice to **`-16.0 LUFS`**.
  3. Mix `button_sfx.wav` scaled by **`0.56`** (`-5.0 dBFS` peak) at each overlay start.
  4. Pipe float32 mixed audio into `alimiter=limit=0.89:attack=3:release=40:level=0` (`-1.0 dBTP` ceiling) → PCM16 48 kHz stereo.
- **Zero background music** (matches series standard).

### E. Keyword-Onset Pop-Up Timing Rule (CRITICAL)
Measured across all 31 high-confidence overlay entrances (`sfx_r >= 0.65`) in `ch07_user.mp4`:
- **Never trigger overlays at the start of a sentence or on lead-in words.** Always trigger on the **exact spoken keyword, code symbol, or punchline word** that names what is on the card.
- **Exact Whisper formula:** From `analysis/transcripts/*.json` word-level timestamps, set:
  ```
  vo_start = trigger_word_start + 0.05
  ```
  Target window: **`[trigger_word_start - 0.05s, trigger_word_start + 0.15s]`** (median observed in the user's edits is `+0.11s`, so the ~`0.25s` spring peak lands dead-on the stressed keyword).
- **Concrete reference examples (`ch07_user.mp4`):**
  - `callout-loop` → `"WP Query Loop"` (not `"That something"`).
  - `loop-props-1/2/3` → `"Post type"`, `"Posts per page"`, `"order by"` (not `"The loop takes a few props"`).
  - `hook-*` → exact hook name (`"wpDate"`, `"wpTaxonomyList"`, `"useWpContent"`, `"wpArchiveTitle"`), not `"Use"` / `"And use"`.
  - `cmd-*` → command token (`"pnpm"`), not `"Type"`.
  - `callout-wpimage` / `callout-single-php` / `callout-inner-html` / `callout-version` → `"wpImage"`, `"single.php"`, `"dangerouslySetInnerHTML"`, `"0.4.0"` (not setup clauses like `"For the picture"`, `"WordPress uses"`, `"so React needs"`, `"In wp.config.ts"`).
  - `badge-single` / `badge-archive` → `"single.tsx"` / `"archive.tsx"` (not `"This is your"` / `"That's"`).
  - Conceptual punchline callouts (`callout-archive`, `callout-one-post`, `callout-no-export`) → trigger on the punchline phrase (`"archive"`, `"one post"`, `"Three pages updated"`), not the opening setup sentence.
- Keep `vo_end` tight to the end of the relevant clause/thought (~`2.5–6.5s` typical) rather than overly long holds.

---

## 5. Scene Structure & Transitions

**Never assume fixed scene numbers** — build scene order and types from that chapter's own script and delivered assets:

1. **Cold Open (Scene 01):** Build the cold open from **that chapter's own cold-open script/voiceover and screen recordings** (never copy Chapter 7's homepage → single post → archive shot list). Match each spoken beat to the relevant preview/demo footage from that chapter, using **`0.4s` dip-to-black** (`0.20s` out + `0.20s` in) between distinct preview shots. No overlays needed here if badges belong in the live tour. **Engineering note:** Always apply `dip-to-black` fades **per beat segment** (`fade=t=in` on segment 0 / `fade=t=out` on the last segment), never by chaining `fade=t=out` and `fade=t=in` on the same concatenated video stream (which zeroes frames outside both windows).
2. **Chapter Title Card (`scene_01b_title`):** Silent `4.000s` Cabin Sketch Bold card immediately after the Cold Open.
3. **Finished Whiteboard / Recap Reference Scenes (ANY scene number):** Any scene that comes with a finished whiteboard or recap reference video (e.g., Scene 02, a mid-chapter whiteboard like Scene 05 in Chapter 8, or the closing recap scene) **stays intact as a `reference` scene** — never treat it as an edited coding scene. Keep its video intact, level audio to `-16.0 LUFS` (`-1.0 dBTP` limiter), and use `fade_out: 0.35` when transitioning from a bright whiteboard into a dark-UI coding scene (and `fade_in: 0.35` when entering a mid-chapter whiteboard from a dark-UI scene if helpful for a smooth visual transition).
4. **Edited Coding / Browser Scenes (any non-reference scene after the title card):** Use `fade_in: 0.35` when entering directly after a whiteboard reference scene; between consecutive coding/browser scenes, use **direct clean cuts (`fade_in: 0.0`, `fade_out: 0.0`) with `0.6–0.9s` breathing hold** and **ZERO black spacers**.
5. **Master concat:** Concatenate all scenes in chapter order with `-c:v copy -af "aresample=async=1:first_pts=0" -c:a aac -b:a 192k -ar 48000 -ac 2 -movflags +faststart`. Confirm **ZERO concat warnings**.

---

## 6. Mandatory Verification Gates & Delivery

1. **Pre-render Overlay Word-Sync Gate:** Before rendering, run a script that maps every EDL overlay `vo_start` onto its Whisper word-level transcript (`[-0.6s, +0.8s]` context window) and verify every single overlay lands within `[-0.05s, +0.15s]` of its target keyword, code symbol, or punchline (zero lead-in early triggers).
2. **Smoke test first:** Render `scene_01b_title` and one representative coding scene before batch-rendering the full chapter. Visually inspect:
   - `qa_title_compare.jpg` (typography, color, outline, centering, type-on/erase-off)
   - `qa_spring_verify.jpg` (15-frame clipped bounce, zero black alpha box, 1-frame hard-cut exit)
   - Sub-beat highlight sync sheet for multi-clause beats.
3. **Batch render** remaining scenes (3–4 per command to avoid timeouts), then concat master.
4. **Automated QA gates (`qa_verify.py`):**
   - Every audio scene within `[-16.6, -15.4] LUFS`, true peak `<= -0.7 dBTP`.
   - Master within `[-16.5, -15.5] LUFS`, true peak `<= -0.7 dBTP`, A/V duration diff `<= 0.06s` (per-scene `< 0.05s`).
   - Automated black-frame mean-brightness guard (`>= 10.0`) on every scene `START (+0.4s)` and `END (-0.4s)` frame in `qa_scene_edges.jpg`.
   - **Beat-by-beat visual sync sheet (`qa_beat_sync_*.jpg`):** For every coding/UI beat, render start/mid/end frames labeled with `beat_id` and the beat's spoken VO snippet, and visually inspect that the highlighted code/UI matches the spoken clause from start to finish (zero late highlights and zero premature jumps/unhighlights).
   - Every overlay *used* in the EDL is visually verified on `qa_overlays_*.jpg` (crisp scale, zero occlusion of code/popovers/WP admin bar, and genuinely helpful to the viewer). Never enforce a `100%` raw PNG usage quota.
   - Inspect `qa_scene_edges.jpg`, click-sync sheet, and live tour sheet before declaring ready.
5. **Google Drive safety:** Never run `gdrive mutate upload` (or modify sharing permissions) without explicit user confirmation. Keep the local render workspace cached so requested tweaks re-render per scene in under a minute.

---

## 7. Continuous Skill Evolution (MANDATORY)

Treat this skill as a living production handbook so the user never has to repeat the same correction twice:
- Whenever the user flags a repeatable editing, timing, sync, visual, audio, overlay, or workflow issue on any chapter:
  1. Diagnose the exact root cause and fix it in the current chapter.
  2. Generalize the fix into a crisp rule + concrete QA check in this `SKILL.md` (keeping `SKILL.md` concise and well under 24,000 bytes).
  3. Persist the updated skill across whichever stores are active in the session:
     - **Antigravity Remote:** run `update_skill(name="forgewp-video-editing", ...)` while preserving bundled `assets/button_sfx.wav` and `scripts/render_title_card.py`.
     - **Local laptop / repo:** update `SKILL.md` in `~/.gemini/config/skills/forgewp-video-editing/` and/or `.agents/skills/forgewp-video-editing/` in `El-dorado01/ForgeWP` (committing updates when appropriate).
  4. Briefly report in chat what new rule/QA check was saved to the skill.

