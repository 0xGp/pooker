#!/usr/bin/env python3
"""Assemble a timed ~180s Pooker storyboard MP4 matching docs/SUBMISSION.md.

This is B-roll / practice track only — Zama requires a real-person pitch.
"""
from __future__ import annotations

import subprocess
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "demo3m"
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_MP4 = ROOT / "pooker-season5-3min-storyboard.mp4"
W, H = 1280, 720
FPS = 30

# Exact chapter durations (seconds) — sum must be 180
CHAPTERS: list[tuple[str, float, str, Path | None]] = [
    (
        "HOOK",
        25,
        "Pooker — fog checkers on Zama\nFar pieces stay hidden.\nIf an explorer showed every enemy piece,\nthis game would not exist.",
        ROOT / "01-your-board.png",
    ),
    (
        "CONFIDENTIAL",
        25,
        "Why confidential\nFar army locked with encryption.\nYou only see contact — or a paid Peek.\nReal secret, not a dark UI filter.",
        ROOT / "03-lock.png",
    ),
    (
        "UI · HOW TO PLAY",
        20,
        "How the UI works\nBoard → Move → Lock → Peek → Win",
        ROOT / "02-move.png",
    ),
    (
        "PRACTICE · FOG",
        30,
        "Practice table\nGold visible. Far Gray = empty fog.\nHide-and-seek checkers.",
        ROOT / "07-practice-board.png",
    ),
    (
        "MOVE",
        20,
        "Move\nTap piece → glow square.\nJumps forced. Kings fly.",
        ROOT / "02-move.png",
    ),
    (
        "PEEK",
        20,
        "Peek last move\nYellow trail: from / to / capture.\nOpponent is notified.\nNot the whole army.",
        ROOT / "04-peek.png",
    ),
    (
        "ENCRYPTION",
        20,
        "On-chain encryption\nSeal 24 pieces on Sepolia.\nContact opens vision.\nPeek fee on encrypted tables.",
        ROOT / "03-lock.png",
    ),
    (
        "GUEST / CLOSE",
        20,
        "Guests can bird's-eye Practice.\nDemo: pooker-gamma.vercel.app\nRepo: github.com/0xGp/pooker\nThanks Zama.",
        ROOT / "05-win.png",
    ),
]


def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in (
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial.ttf",
    ):
        try:
            return ImageFont.truetype(path, size=size)
        except OSError:
            continue
    return ImageFont.load_default()


def fit_cover(img: Image.Image, size: tuple[int, int]) -> Image.Image:
    tw, th = size
    scale = max(tw / img.width, th / img.height)
    nw, nh = int(img.width * scale), int(img.height * scale)
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - tw) // 2
    top = (nh - th) // 2
    return resized.crop((left, top, left + tw, top + th))


def make_slide(title: str, body: str, bg_path: Path | None, index: int, total: int) -> Path:
    canvas = Image.new("RGB", (W, H), (18, 42, 74))
    draw = ImageDraw.Draw(canvas)

    if bg_path and bg_path.exists():
        bg = Image.open(bg_path).convert("RGB")
        canvas.paste(fit_cover(bg, (W, H)))
        # darken for readable captions
        overlay = Image.new("RGBA", (W, H), (10, 24, 48, 150))
        canvas = Image.alpha_composite(canvas.convert("RGBA"), overlay).convert("RGB")
        draw = ImageDraw.Draw(canvas)

    # caption bar
    bar = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    bar_draw = ImageDraw.Draw(bar)
    bar_draw.rectangle((0, H - 210, W, H), fill=(8, 18, 36, 210))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), bar).convert("RGB")
    draw = ImageDraw.Draw(canvas)

    draw.text((40, 28), f"POOKER · Season 5 demo storyboard  {index}/{total}", fill=(255, 220, 120), font=font(22))
    draw.text((40, 70), title, fill=(255, 255, 255), font=font(42))

    y = H - 190
    for line in body.split("\n"):
        for wrapped in textwrap.wrap(line, width=52) or [""]:
            draw.text((40, y), wrapped, fill=(235, 242, 255), font=font(28))
            y += 34

    draw.text((40, H - 36), "B-roll only · say the SUBMISSION.md script on camera", fill=(180, 196, 220), font=font(18))
    out = OUT_DIR / f"slide-{index:02d}.png"
    canvas.save(out)
    return out


def main() -> None:
    import imageio_ffmpeg

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    total = len(CHAPTERS)
    assert abs(sum(d for _, d, _, _ in CHAPTERS) - 180) < 0.01, "chapters must total 180s"

    slides: list[tuple[Path, float]] = []
    for i, (title, dur, body, bg) in enumerate(CHAPTERS, start=1):
        slides.append((make_slide(title, body, bg, i, total), dur))

    # concat demuxer list
    list_path = OUT_DIR / "concat.txt"
    lines: list[str] = []
    for path, dur in slides:
        lines.append(f"file '{path.resolve()}'")
        lines.append(f"duration {dur}")
    # last file must repeat for concat demuxer
    lines.append(f"file '{slides[-1][0].resolve()}'")
    list_path.write_text("\n".join(lines) + "\n", encoding="utf-8")

    cmd = [
        ffmpeg,
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_path),
        "-vf",
        f"fps={FPS},format=yuv420p",
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-t",
        "180",
        str(OUT_MP4),
    ]
    print("Running:", " ".join(cmd))
    subprocess.check_call(cmd)
    print("Wrote", OUT_MP4, "size", OUT_MP4.stat().st_size)


if __name__ == "__main__":
    main()
