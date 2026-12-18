"""Optimize a COPY of the public site before packaging. Never modify source masters.
Usage: python tools/site_performance.py /path/to/staged/public
Requires Pillow, fonttools[woff] and rcssmin on the build host only.
"""
import hashlib
import re
import sys
from pathlib import Path

from PIL import Image
from fontTools import subset
from fontTools.ttLib import TTFont
from rcssmin import cssmin


def fingerprint(path, data):
    target = path.with_name(f"{path.stem}-{hashlib.sha256(data).hexdigest()[:12]}{path.suffix}")
    target.write_bytes(data)
    return target


def replace_one(text, old, new):
    if text.count(old) != 1:
        raise ValueError(f"Expected one occurrence of {old!r}")
    return text.replace(old, new, 1)


def candidates(root, master, widths, existing, quality=92):
    """Generate extra sizes only when smaller than the next existing candidate."""
    with Image.open(root / master) as source:
        im = source.convert("RGB")
        icc = source.info.get("icc_profile")
        result = dict(existing)
        folder = (root / master).parent / "w"
        folder.mkdir(exist_ok=True)
        for width in sorted(widths, reverse=True):
            if width >= im.width or width in result:
                continue
            higher = [w for w in result if w > width]
            if not higher:
                continue
            target = folder / f"{Path(master).stem}-perf-{width}.webp"
            height = round(im.height * width / im.width)
            opts = {"icc_profile": icc} if icc else {}
            im.resize((width, height), Image.Resampling.LANCZOS).save(
                target, "WEBP", quality=quality, method=6, **opts
            )
            next_path = root / result[min(higher)]
            if target.stat().st_size < next_path.stat().st_size:
                result[width] = target.relative_to(root).as_posix()
                print(f"  {target.name}: {target.stat().st_size:,} B vs {next_path.stat().st_size:,} B")
            else:
                target.unlink()
        return dict(sorted(result.items()))


def parse_srcset(value):
    return {int(width[:-1]): path for path, width in
            (item.strip().split() for item in value.split(","))}


def render_srcset(items):
    return ", ".join(f"{path} {width}w" for width, path in sorted(items.items()))


def enhance_photo(root, html, name, master, widths, sizes):
    pattern = re.compile(r'(<img\b[^>]*\bsrc="assets/img/photos/w/' + re.escape(name)
                         + r'-800\.webp"[^>]*>)')
    matches = pattern.findall(html)
    if len(matches) != 1:
        raise ValueError(f"Expected one image for {name}, found {len(matches)}")
    old = matches[0]
    original_set = re.search(r'\bsrcset="([^"]+)"', old).group(1)
    original_sizes = re.search(r'\bsizes="([^"]+)"', old).group(1)
    entries = candidates(root, master, widths, parse_srcset(original_set))
    updated_set = render_srcset(entries)
    new = replace_one(old, f'srcset="{original_set}"', f'srcset="{updated_set}"')
    new = replace_one(new, f'sizes="{original_sizes}"', f'sizes="{sizes}"')
    html = replace_one(html, old, new)
    if name == "loading":
        html = replace_one(html, f'imagesrcset="{original_set}"', f'imagesrcset="{updated_set}"')
        html = replace_one(html, f'imagesizes="{original_sizes}"', f'imagesizes="{sizes}"')
    return html


def enhance_zareen(root, html):
    master = "assets/img/brands/zareen.webp"
    with Image.open(root / master) as im:
        width = im.width
    entries = candidates(root, master, (320, 480, 640, 800, 1200), {width: master}, quality=95)
    if len(entries) == 1:
        return html
    srcset = render_srcset(entries)
    sizes_category = "(max-width: 560px) calc(100vw - 32px), (max-width: 1080px) calc(50vw - 33px), 283px"
    sizes_brand = "(max-width: 560px) calc(100vw - 32px), (max-width: 1240px) calc(100vw - 44px), 1196px"
    pattern = re.compile(r'<img\b[^>]*\bsrc="' + re.escape(master) + r'"[^>]*>')
    found = pattern.findall(html)
    if len(found) != 2:
        raise ValueError("Expected category and showcase images for Zareen")
    for old in found:
        sizes = sizes_brand if "data-full=" in old else sizes_category
        new = replace_one(old, f'src="{master}"', f'src="{master}" srcset="{srcset}" sizes="{sizes}"')
        html = replace_one(html, old, new)
    return html


def optimize_font(root, html, css, js):
    original = root / "assets/fonts/Vazirmatn-wght.woff2"
    # Include common Arabic/Persian, Latin, punctuation, combining marks and
    # all literal characters present in this site (including dynamic JS labels).
    ranges = [(0x20, 0x024f), (0x0300, 0x036f), (0x0600, 0x06ff),
              (0x0750, 0x077f), (0x0870, 0x08ff), (0x2000, 0x206f),
              (0x20a0, 0x20cf), (0xfb50, 0xfdff), (0xfe70, 0xfeff)]
    requested = set(ord(c) for c in html + css + js)
    for start, end in ranges:
        requested.update(range(start, end + 1))
    with TTFont(original) as font:
        cmap = set(font.getBestCmap())
        axes = [(a.axisTag, a.minValue, a.maxValue) for a in font["fvar"].axes]
        options = subset.Options()
        options.layout_features = ["*"]
        sub = subset.Subsetter(options=options)
        sub.populate(unicodes=requested)
        sub.subset(font)
        font.flavor = "woff2"
        temp = original.with_name("Vazirmatn-site.tmp.woff2")
        font.save(temp)
    try:
        with TTFont(temp) as optimized:
            if not (cmap & requested).issubset(optimized.getBestCmap()):
                raise ValueError("Font subset lost required characters")
            if axes != [(a.axisTag, a.minValue, a.maxValue) for a in optimized["fvar"].axes]:
                raise ValueError("Font subset changed variable weight axes")
        if temp.stat().st_size >= original.stat().st_size * 0.95:
            print("  Full font retained: subset savings are small")
            return html, css
        target = fingerprint(original.with_name("Vazirmatn-site.woff2"), temp.read_bytes())
        html = replace_one(html, 'href="assets/fonts/Vazirmatn-wght.woff2" as="font"',
                           f'href="assets/fonts/{target.name}" as="font"')
        # Full original remains a fallback for glyphs outside the subset.
        face = ("@font-face{font-family:'Vazirmatn Site';src:url('../fonts/"
                + target.name + "') format('woff2');font-weight:100 900;"
                "font-style:normal;font-display:swap;}\n")
        css = face + replace_one(css, "font-family: 'Vazirmatn', Tahoma,",
                                 "font-family: 'Vazirmatn Site', 'Vazirmatn', Tahoma,")
        print(f"  Font: {original.stat().st_size:,} -> {target.stat().st_size:,} B")
        return html, css
    finally:
        temp.unlink(missing_ok=True)


def main(root):
    root = root.resolve()
    index = root / "index.html"
    css_path = root / "assets/css/style.css"
    js_path = root / "assets/js/main.js"
    html = index.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")
    js = js_path.read_text(encoding="utf-8")
    hero = "(max-width: 560px) calc(100vw - 32px), (max-width: 604px) calc(100vw - 44px), (max-width: 920px) 560px, (max-width: 1240px) calc(47.5vw - 43.7px), 545px"
    office = "(max-width: 560px) calc(100vw - 32px), (max-width: 920px) calc(100vw - 44px), (max-width: 1240px) calc(47.5vw - 49.4px), 540px"
    half = "(max-width: 560px) calc(50vw - 23px), (max-width: 920px) calc(50vw - 29px), (max-width: 1240px) calc(23.75vw - 31.7px), 263px"
    for name, file, widths, sizes in [
        ("loading", "loading.webp", (560, 680), hero),
        ("office", "office.webp", (560, 680), office),
        ("courtyard", "courtyard.webp", (280, 360, 400), half),
        ("warehouse-overview", "warehouse-overview.webp", (280, 360, 400), half),
    ]:
        html = enhance_photo(root, html, name, "assets/img/photos/" + file, widths, sizes)
    html = enhance_zareen(root, html)
    html, css = optimize_font(root, html, css, js)
    # No JS minification: audit passed and existing JS is small. CSS is minified
    # using a parser-aware minifier; keep the unmodified source file alongside it.
    css_target = fingerprint(css_path, cssmin(css).encode("utf-8"))
    js_target = fingerprint(js_path, js_path.read_bytes())
    html = replace_one(html, 'href="assets/css/style.css"', f'href="assets/css/{css_target.name}"')
    html = replace_one(html, 'src="assets/js/main.js"', f'src="assets/js/{js_target.name}"')
    # Validate newly generated paths and the unchanged full-size image references.
    for tag in re.findall(r'<(?:img|link|script)\b[^>]*>', html):
        for match in re.finditer(r'\b(?:src|href|data-full|data-pano-src)="(assets/[^"]+)"', tag):
            if not (root / match.group(1)).is_file():
                raise FileNotFoundError(match.group(1))
        for match in re.finditer(r'\b(?:srcset|imagesrcset|data-pano-srcset)="([^"]+)"', tag):
            for path in parse_srcset(match.group(1)).values():
                if path.startswith("assets/") and not (root / path).is_file():
                    raise FileNotFoundError(path)
    index.write_text(html, encoding="utf-8")
    print(f"  Versioned CSS: {css_target.name}; JS: {js_target.name}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(Path(sys.argv[1]))
