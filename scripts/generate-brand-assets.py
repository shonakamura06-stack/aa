#!/usr/bin/env python3
"""Genera los PNG de marca de Fechaya a partir de un icono vectorial dibujado
con primitivas de ImageMagick (el sandbox no tiene rsvg-convert, así que no se
puede rasterizar SVG).

Uso: python3 scripts/generate-brand-assets.py
Salidas en public/: icon-512.png, icon-192.png, apple-touch-icon.png,
icon-maskable-512.png, favicon.ico, og.png
"""

import subprocess
from pathlib import Path

OUT = Path("public")
BG = "#1C1917"
FG = "#F5F1EA"
MUTED = "#78716C"

# Coordenadas base del icono (viewBox 0 0 64 64), iguales a public/favicon.svg
BODY = (15, 17, 49, 49)      # calendario
HEADER_Y = 26
HANGS = ((24, 12.5, 24, 19.5), (40, 12.5, 40, 19.5))
DOTS = ((23.5, 31.5, MUTED), (31.5, 31.5, MUTED))
CHECK = ((21.5, 40.5), (28.5, 46.5), (42, 35.5))


def tile(size: int, glyph: float, rounded: bool) -> str:
    """Devuelve el comando `convert` para un icono cuadrado."""
    unit = size / 64.0 * glyph
    off = (size - 64 * unit) / 2.0

    def x(v):
        return round(off + v * unit, 2)

    def w(v):
        return max(1.0, round(v * unit, 2))

    radius = 15 * unit if rounded else 0
    bg = (
        f"roundrectangle 0,0 {size - 1},{size - 1} {radius},{radius}"
        if rounded
        else f"rectangle 0,0 {size},{size}"
    )
    canvas = "xc:none" if rounded else f"xc:{BG}"

    parts = [
        "convert",
        "-size", f"{size}x{size}",
        canvas,
        "-fill", BG,
        "-draw", bg,
        "-fill", "none",
        "-stroke", FG,
        "-strokewidth", str(w(2.8)),
        "-draw",
        f"roundrectangle {x(BODY[0])},{x(BODY[1])} {x(BODY[2])},{x(BODY[3])} {w(7)},{w(7)}",
        "-strokewidth", str(w(2.4)),
        "-draw", f"line {x(BODY[0])},{x(HEADER_Y)} {x(BODY[2])},{x(HEADER_Y)}",
    ]
    for hx1, hy1, hx2, hy2 in HANGS:
        parts += ["-strokewidth", str(w(2.8)), "-draw", f"line {x(hx1)},{x(hy1)} {x(hx2)},{x(hy2)}"]
    for cx, cy, color in DOTS:
        parts += ["-stroke", "none", "-fill", color, "-draw", f"circle {x(cx)},{x(cy)} {x(cx)},{round(x(cy) + w(2.2), 2)}"]
    parts += [
        "-stroke", FG,
        "-fill", "none",
        "-strokewidth", str(w(3.4)),
        "-draw",
        "stroke-linecap round stroke-linejoin round polyline "
        + " ".join(f"{x(px)},{x(py)}" for px, py in CHECK),
        "-strip",
        "PNG32:" + str(OUT / f"_tmp_{size}.png"),
    ]
    return parts


def run(cmd):
    subprocess.run(cmd, check=True)


def main():
    # Iconos cuadrados
    for name, size, glyph, rounded in (
        ("icon-512.png", 512, 1.0, True),
        ("icon-192.png", 192, 1.0, True),
        ("apple-touch-icon.png", 180, 1.0, True),
        ("icon-maskable-512.png", 512, 0.62, False),
    ):
        run(tile(size, glyph, rounded))
        run(["convert", str(OUT / f"_tmp_{size}.png"), str(OUT / name)])
        (OUT / f"_tmp_{size}.png").unlink()

    # favicon.ico multi-tamaño (16/32/48)
    run(tile(48, 1.0, True))
    run(tile(32, 1.0, True))
    run(tile(16, 1.0, True))
    run([
        "convert",
        str(OUT / "_tmp_16.png"), str(OUT / "_tmp_32.png"), str(OUT / "_tmp_48.png"),
        str(OUT / "favicon.ico"),
    ])
    for size in (16, 32, 48):
        (OUT / f"_tmp_{size}.png").unlink()

    # og.png 1200x630: icono grande + wordmark + eslogan
    run(tile(240, 1.0, True))
    run([
        "convert",
        "-size", "1200x630", "xc:#F6F3EE",
        # banda inferior suave
        "-fill", "#EFEAE1", "-draw", "rectangle 0,520 1200,630",
        "(", str(OUT / "_tmp_240.png"), "-resize", "240x240", ")",
        "-geometry", "+96+150", "-composite",
        "-font", "DejaVu-Serif-Bold", "-pointsize", "124", "-fill", "#1C1917",
        "-annotate", "+392+280", "Fechaya",
        "-font", "DejaVu-Sans", "-pointsize", "33", "-fill", "#57534E",
        "-annotate", "+396+336", "Organiza juntes y eventos con tu grupo",
        "-font", "DejaVu-Sans-Bold", "-pointsize", "27", "-fill", "#1C1917",
        "-annotate", "+96+588", "Elige la fecha, reparte qué llevar y confirma por WhatsApp.",
        "-strip", str(OUT / "og.png"),
    ])
    (OUT / "_tmp_240.png").unlink()

    for f in sorted(OUT.glob("*.png")) + [OUT / "favicon.ico"]:
        print(f"{f.name:28} {f.stat().st_size / 1024:7.1f} KB")


if __name__ == "__main__":
    main()
