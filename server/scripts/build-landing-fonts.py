"""소개 페이지(index.html)에 쓰인 글자만 담은 작은 Pretendard 글꼴을 만든다.

준비: pip install fonttools brotli
실행: python server/scripts/build-landing-fonts.py
"""
import re
from pathlib import Path

from fontTools import subset

public = Path(__file__).resolve().parent.parent / "public"
fonts = public / "media" / "fonts"
html = (public / "index.html").read_text(encoding="utf-8")
text = re.sub(r"<style>.*?</style>", "", html, flags=re.S)
chars = "".join(sorted({c for c in text if c.isprintable()} | {chr(c) for c in range(32, 127)}))

for weight in ("Regular", "SemiBold", "Bold"):
    out = fonts / f"landing-{weight.lower()}.woff2"
    subset.main([
        str(fonts / f"Pretendard-{weight}.subset.woff2"),
        f"--text={chars}",
        "--flavor=woff2",
        "--layout-features=*",
        f"--output-file={out}",
    ])
    print(out.name, out.stat().st_size)
