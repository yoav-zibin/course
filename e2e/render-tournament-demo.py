"""Make a paced, silent walkthrough from the Playwright test's actual frames."""

import argparse
import json
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont

FONT = Path("/usr/share/fonts/truetype/dejavu")


def wrap(text: str, font: ImageFont.FreeTypeFont, width: int) -> str:
    lines = []
    line = ""
    for word in text.split():
        candidate = f"{line} {word}" if line else word
        if line and font.getlength(candidate) > width:
            lines.append(line)
            line = word
        else:
            line = candidate
    return "\n".join([*lines, line])


def render(manifest: Path, output: Path) -> None:
    frames = json.loads(manifest.read_text())
    if not frames:
        raise ValueError("The browser test produced no walkthrough frames")

    title_font = ImageFont.truetype(str(FONT / "DejaVuSans-Bold.ttf"), 68)
    body_font = ImageFont.truetype(str(FONT / "DejaVuSans.ttf"), 30)
    label_font = ImageFont.truetype(str(FONT / "DejaVuSans-Bold.ttf"), 27)
    with tempfile.TemporaryDirectory(prefix="tournament-walkthrough-") as tmp:
        clips = Path(tmp)
        timeline = []
        for index, frame in enumerate(frames, 1):
            canvas = Image.new("RGB", (1600, 1000), "#0e1420")
            draw = ImageDraw.Draw(canvas)
            screenshot = Image.open(manifest.parent / frame["file"]).convert("RGB")
            screenshot.thumbnail((660, 920), Image.Resampling.LANCZOS)
            x, y = 880, (1000 - screenshot.height) // 2
            draw.rounded_rectangle((x - 6, y - 6, x + screenshot.width + 6, y + screenshot.height + 6),
                                   radius=16, fill="#33435c")
            canvas.paste(screenshot, (x, y))
            draw.text((82, 105), "BUILDPLAY  /  TIC-TAC-TOE TOURNAMENT", font=label_font, fill="#c6f432")
            draw.text((82, 210), frame["time"], font=body_font, fill="#a5b8d6")
            title = wrap(frame["title"], title_font, 745)
            draw.multiline_text((82, 300), title, font=title_font, fill="#ffffff", spacing=12)
            bottom = draw.multiline_textbbox((82, 300), title, font=title_font, spacing=12)[3]
            draw.multiline_text((84, bottom + 46), wrap(frame["subtitle"], body_font, 745),
                                font=body_font, fill="#c6d2e2", spacing=12)
            draw.text((84, 900), "Playwright capture · simulated tournament clock", font=body_font, fill="#a5b8d6")
            png = clips / f"{index:03}.png"
            canvas.save(png)
            timeline.extend((f"file {png.name}", f"duration {frame['seconds']}"))
        timeline.append(f"file {len(frames):03}.png")
        (clips / "timeline.txt").write_text("\n".join(timeline) + "\n")
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "1",
            "-i", "timeline.txt", "-vf", "fps=24", "-an", "-c:v", "libx264", "-preset", "fast",
            "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output.resolve()),
        ], cwd=clips, check=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    render(args.manifest, args.output)
