#!/usr/bin/env python3
"""Render ForgeWP Cabin Sketch Bold animated chapter title card (exact match to series style).

Spec (verified from IMG_2376.mp4 and Chapters 3, 4, 7):
- 1920x1080 @ 30fps, 120 frames (4.000s exact), silent 48kHz stereo AAC
- Solid #CBCBCB (rgb 203, 203, 203) background
- Font: CabinSketch-Bold.ttf (Title Case: every word capitalized)
- Two lines centered: "Chapter {N}:" / "{Title}"
- 2-layer look: thick rounded #000000 stroke/backing (11px @ 1x) + #F8B903 golden-yellow fill
- Animation: 16f blank -> 18f L-to-R char fade-in -> 56f hold -> 18f R-to-L char fade-out -> 12f blank
"""

import argparse
import glob
import subprocess
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H = 1920, 1080
SS = 2  # 2x supersampling
SW, SH = W * SS, H * SS
FPS = 30
TOTAL_FRAMES = 120
BG_RGB = (203, 203, 203)
FILL_RGB = (248, 185, 3)


def find_cabin_sketch_bold() -> Path:
    candidates = [
        "/usr/share/fonts/truetype/cabinsketch/CabinSketch-Bold.ttf",
        "/usr/share/fonts/opentype/cabinsketch/CabinSketch-Bold.ttf",
    ]
    for c in candidates:
        p = Path(c)
        if p.exists():
            return p
    found = glob.glob("/usr/share/fonts/**/*CabinSketch*Bold*.ttf", recursive=True)
    if found:
        return Path(found[0])
    # Fallback via fc-match
    try:
        out = subprocess.check_output(["fc-match", "-f", "%{file}", "CabinSketch:style=Bold"], text=True).strip()
        if out and Path(out).exists():
            return Path(out)
    except Exception:
        pass
    raise FileNotFoundError("CabinSketch-Bold.ttf not found. Install fonts-cabinsketch.")


def disk_dilate_fft(mask_u8: np.ndarray, radius: int) -> np.ndarray:
    """Exact rounded circular dilation with anti-aliased edge via 2D FFT convolution."""
    h, w = mask_u8.shape
    ky, kx = np.ogrid[-radius - 1 : radius + 2, -radius - 1 : radius + 2]
    dist = np.sqrt(kx * kx + ky * ky)
    kernel = np.clip(radius + 0.6 - dist, 0.0, 1.0).astype(np.float32)
    # Use soft-threshold binary mask of glyph so faint AA still gets outline
    src = (mask_u8.astype(np.float32) / 255.0)
    src_bin = np.clip((src - 0.10) / 0.25, 0.0, 1.0)

    kh, kw = kernel.shape
    fy = 1 << (h + kh - 1).bit_length()
    fx = 1 << (w + kw - 1).bit_length()
    conv = np.fft.irfft2(np.fft.rfft2(src_bin, (fy, fx)) * np.fft.rfft2(kernel, (fy, fx)), (fy, fx))
    # Crop centered
    ry, rx = kh // 2, kw // 2
    out = conv[ry : ry + h, rx : rx + w]
    # Map convolution coverage to crisp rounded alpha (any overlap >= 0.45 is solid black)
    alpha = np.clip(out * 1.4, 0.0, 1.0)
    return (alpha * 255.0).astype(np.uint8)


def build_char_sprites(chapter: int, title: str, font_path: Path) -> list[dict]:
    line1 = f"Chapter {chapter}:"
    line2 = title

    pad_2x = 34 * SS  # extra padding around each glyph sprite for r=22 outline
    outline_r_2x = 11 * SS  # 11px @ 1x => 22px @ 2x

    # Auto-size starting at 142px @ 1x (284px @ 2x), scaling down only if Line 2 exceeds 1740px @ 1x
    font_size_1x = 142.0
    dummy = Image.new("L", (16, 16), 0)
    ddraw = ImageDraw.Draw(dummy)
    while font_size_1x > 60:
        font = ImageFont.truetype(str(font_path), int(round(font_size_1x * SS)))
        w1 = ddraw.textlength(line1, font=font) + 2 * outline_r_2x
        w2 = ddraw.textlength(line2, font=font) + 2 * outline_r_2x
        if max(w1, w2) <= 1740 * SS:
            break
        font_size_1x -= 2.0

    font_size_2x = int(round(font_size_1x * SS))
    font = ImageFont.truetype(str(font_path), font_size_2x)
    print(f"Title card font size: {font_size_1x:.1f}px (@1x), {font_size_2x}px (@2x)", flush=True)

    # Compute line metrics & vertical centering around y=532 (matches ch07_user y=383..682)
    ascent, descent = font.getmetrics()
    line_gap_2x = int(round(14 * SS))
    line_h_2x = int(round((ascent + descent) * 0.90))
    # First measure exact ink bounding boxes of full lines to center precisely
    def measure_line_ink(text: str) -> tuple[float, int, int]:
        adv = ddraw.textlength(text, font=font)
        bbox = font.getbbox(text)  # (l, t, r, b)
        return adv, bbox[1], bbox[3]

    adv1, top1, bot1 = measure_line_ink(line1)
    adv2, top2, bot2 = measure_line_ink(line2)
    ink_h1 = bot1 - top1
    ink_h2 = bot2 - top2
    total_h = ink_h1 + line_gap_2x + ink_h2
    target_cy_2x = 532 * SS
    y1_top = target_cy_2x - total_h // 2
    y1_origin = y1_top - top1
    y2_top = y1_top + ink_h1 + line_gap_2x
    y2_origin = y2_top - top2

    # Build individual character sprites (at 2x, then downscale each sprite to 1x RGBA for fast compositing)
    sprites: list[dict] = []
    for line_text, adv, y_origin in [(line1, adv1, y1_origin), (line2, adv2, y2_origin)]:
        # Center horizontally around 960 * SS
        x_start_2x = (SW - adv) / 2.0
        for idx, ch in enumerate(line_text):
            if ch.isspace():
                continue
            prefix_w = ddraw.textlength(line_text[:idx], font=font)
            gx_2x = x_start_2x + prefix_w
            gb = font.getbbox(ch)
            gw = max(1, gb[2] - gb[0])
            gh = max(1, gb[3] - gb[1])

            cw = gw + 2 * pad_2x
            ch_h = gh + 2 * pad_2x
            ox = pad_2x - gb[0]
            oy = pad_2x - gb[1]

            # Glyph mask at 2x
            gmask = Image.new("L", (cw, ch_h), 0)
            ImageDraw.Draw(gmask).text((ox, oy), ch, font=font, fill=255)
            g_arr = np.array(gmask, dtype=np.uint8)

            # Layer 1: thick rounded black outline + solid black backing
            bg_alpha = disk_dilate_fft(g_arr, outline_r_2x)

            # Composite Layer 2 (golden-yellow hatching) onto Layer 1 (black) in premultiplied/RGBA space
            canvas = np.zeros((ch_h, cw, 4), dtype=np.float32)
            # Black layer
            a_bg = bg_alpha.astype(np.float32) / 255.0
            canvas[:, :, 3] = a_bg
            # Yellow layer on top: out = fg * a_fg + bg * a_bg * (1 - a_fg) (bg RGB is 0,0,0!)
            a_fg = g_arr.astype(np.float32) / 255.0
            out_a = a_fg + a_bg * (1.0 - a_fg)
            safe_a = np.where(out_a > 1e-6, out_a, 1.0)
            canvas[:, :, 0] = (FILL_RGB[0] * a_fg) / safe_a
            canvas[:, :, 1] = (FILL_RGB[1] * a_fg) / safe_a
            canvas[:, :, 2] = (FILL_RGB[2] * a_fg) / safe_a
            canvas[:, :, 3] = out_a * 255.0

            sp_2x = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8), mode="RGBA")

            # Absolute 2x position of sprite top-left
            px_2x = gx_2x - ox
            py_2x = y_origin - oy

            # Compute exact aligned 1x coordinates preserving sub-pixel rounding via padding crop/shift
            px_1x_f = px_2x / SS
            py_1x_f = py_2x / SS
            px_1x = int(np.floor(px_1x_f))
            py_1x = int(np.floor(py_1x_f))
            # Shift inside 2x canvas by fractional residual so 2x->1x downscale lands on exact sub-pixel!
            sub_x = int(round((px_1x_f - px_1x) * SS))
            sub_y = int(round((py_1x_f - py_1x) * SS))
            # Ensure even dimensions after shift
            nw_2x = cw + sub_x + ((cw + sub_x) % SS)
            nh_2x = ch_h + sub_y + ((ch_h + sub_y) % SS)
            padded = Image.new("RGBA", (nw_2x, nh_2x), (0, 0, 0, 0))
            padded.paste(sp_2x, (sub_x, sub_y))
            sp_1x = padded.resize((nw_2x // SS, nh_2x // SS), Image.Resampling.LANCZOS)

            sprites.append({
                "ch": ch,
                "x": px_1x,
                "y": py_1x,
                "rgba": np.array(sp_1x, dtype=np.float32),
            })

    return sprites


def composite_sprite(frame: np.ndarray, sp: dict, alpha_mult: float) -> None:
    if alpha_mult <= 0.001:
        return
    rgba = sp["rgba"]
    sh, sw, _ = rgba.shape
    x0, y0 = sp["x"], sp["y"]
    x1, y1 = min(W, x0 + sw), min(H, y0 + sh)
    sx0, sy0 = max(0, -x0), max(0, -y0)
    dx0, dy0 = max(0, x0), max(0, y0)
    if x1 <= dx0 or y1 <= dy0:
        return
    sub = rgba[sy0 : sy0 + (y1 - dy0), sx0 : sx0 + (x1 - dx0)]
    a = (sub[:, :, 3:4] / 255.0) * alpha_mult
    dst = frame[dy0:y1, dx0:x1]
    frame[dy0:y1, dx0:x1] = sub[:, :, :3] * a + dst * (1.0 - a)


def char_alpha(f: int, k: int, n_chars: int) -> float:
    if f < 16 or f >= 108:
        return 0.0
    if 34 <= f <= 89:
        return 1.0
    step = 15.0 / max(1, n_chars - 1)
    if 16 <= f <= 33:
        t_start = 16.0 + k * step
        return float(np.clip((f - t_start) / 3.0, 0.0, 1.0))
    # 90 <= f <= 107: reverse right-to-left erase
    rk = (n_chars - 1) - k
    t_start = 90.0 + rk * step
    return float(np.clip(1.0 - (f - t_start) / 3.0, 0.0, 1.0))


def render_title_card(chapter: int, title: str, out_mp4: Path) -> None:
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    font_path = find_cabin_sketch_bold()
    print(f"Using font: {font_path}", flush=True)
    sprites = build_char_sprites(chapter, title, font_path)
    n_chars = len(sprites)
    print(f"Built {n_chars} character sprites for 'Chapter {chapter}:' / '{title}'", flush=True)

    bg_base = np.full((H, W, 3), BG_RGB, dtype=np.float32)

    # Pre-compute static hold frame for fast blitting on f=34..89
    hold_f = bg_base.copy()
    for sp in sprites:
        composite_sprite(hold_f, sp, 1.0)
    hold_u8 = np.clip(np.rint(hold_f), 0, 255).astype(np.uint8)
    blank_u8 = np.full((H, W, 3), BG_RGB, dtype=np.uint8)

    # Measure ink bbox on hold frame
    non_bg = np.abs(hold_u8.astype(np.int16) - np.array(BG_RGB)).max(axis=2) > 20
    ys, xs = np.where(non_bg)
    print(f"Peak title bbox: x={xs.min()}..{xs.max()} (w={xs.max()-xs.min()+1}px, cx={(xs.min()+xs.max())/2:.1f}), "
          f"y={ys.min()}..{ys.max()} (h={ys.max()-ys.min()+1}px)", flush=True)

    exact_dur = TOTAL_FRAMES / FPS
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-f", "lavfi", "-i", f"anullsrc=r=48000:cl=stereo:d={exact_dur:.6f}",
        "-t", f"{exact_dur:.6f}",
        "-c:v", "libx264", "-profile:v", "high", "-level", "4.1",
        "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p",
        "-g", "60", "-r", str(FPS), "-video_track_timescale", "30000",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2",
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None
    try:
        for f in range(TOTAL_FRAMES):
            if f < 16 or f >= 108:
                proc.stdin.write(blank_u8.tobytes())
            elif 34 <= f <= 89:
                proc.stdin.write(hold_u8.tobytes())
            else:
                # Composite black backing first for ALL visible chars at their alpha, then yellow?
                # Wait: overlapping outline halos look cleaner when each char is alpha-composited in order
                fr = bg_base.copy()
                # Pass 1: black outlines/backing (prevents adjacent char outline covering prior char yellow)
                # Actually let's check char_alpha: adjacent letters fade close together, so composite full RGBA per char
                # OR composite all black layers behind all yellow layers so letters never darken neighbors' yellow!
                for pass_idx in (0, 1):
                    for k, sp in enumerate(sprites):
                        a_m = char_alpha(f, k, n_chars)
                        if a_m <= 0.001:
                            continue
                        rgba = sp["rgba"]
                        sh, sw, _ = rgba.shape
                        x0, y0 = sp["x"], sp["y"]
                        x1, y1 = min(W, x0 + sw), min(H, y0 + sh)
                        sx0, sy0 = max(0, -x0), max(0, -y0)
                        dx0, dy0 = max(0, x0), max(0, y0)
                        if x1 <= dx0 or y1 <= dy0:
                            continue
                        sub = rgba[sy0 : sy0 + (y1 - dy0), sx0 : sx0 + (x1 - dx0)]
                        if pass_idx == 0:
                            # Black layer = full sprite alpha
                            a = (sub[:, :, 3:4] / 255.0) * a_m
                            fr[dy0:y1, dx0:x1] *= (1.0 - a)
                        else:
                            # Yellow layer = colored fraction of sprite (RGB / FILL_RGB)
                            y_frac = np.clip(sub[:, :, 0:1] / FILL_RGB[0], 0.0, 1.0)
                            a = y_frac * (sub[:, :, 3:4] / 255.0) * a_m
                            fr[dy0:y1, dx0:x1] = np.array(FILL_RGB, dtype=np.float32) * a + fr[dy0:y1, dx0:x1] * (1.0 - a)
                proc.stdin.write(np.clip(np.rint(fr), 0, 255).astype(np.uint8).tobytes())
        proc.stdin.close()
    finally:
        ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"ffmpeg failed with exit code {ret}")
    print(f"Rendered title card: {out_mp4} ({exact_dur:.3f}s, {TOTAL_FRAMES}f)", flush=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Render ForgeWP Cabin Sketch Bold chapter title card.")
    parser.add_argument("--chapter", type=int, required=True, help="Chapter number (e.g. 7)")
    parser.add_argument("--title", type=str, required=True, help="Title Case subtitle (e.g. 'Show Your WordPress Posts')")
    parser.add_argument("--out", type=Path, required=True, help="Output MP4 path")
    args = parser.parse_args()
    render_title_card(args.chapter, args.title, args.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
