from pathlib import Path
from PIL import Image

ROOT = Path(r"d:\Desktop\Logos")
SRC = ROOT / "ico.png"
ASSETS = ROOT / "assets"
DESKTOP_ICON = ROOT / "desktop" / "build" / "windows" / "icon.ico"
DESKTOP_APPICON = ROOT / "desktop" / "build" / "appicon.png"
INSTALLER_DIR = ROOT / "desktop" / "installer"
ANDROID_RES = ROOT / "android" / "app" / "src" / "main" / "res"


def ensure_dirs():
    for d in [
        ASSETS,
        DESKTOP_ICON.parent,
        INSTALLER_DIR,
        ANDROID_RES / "drawable",
        ANDROID_RES / "mipmap-anydpi-v26",
        ANDROID_RES / "values",
    ]:
        d.mkdir(parents=True, exist_ok=True)


def make_ico(img: Image.Image, target: Path):
    sizes = [(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)]
    img.save(target, format="ICO", sizes=sizes)


def make_android_icons(img: Image.Image):
    densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    for folder, size in densities.items():
        out_dir = ANDROID_RES / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        resized = img.resize((size, size), Image.Resampling.LANCZOS)
        resized.save(out_dir / "ic_launcher.png", format="PNG")
        resized.save(out_dir / "ic_launcher_round.png", format="PNG")

        # Adaptive foreground (108dp canvas with safe zone padding ~72% center)
        fg_size = int(size * 108 / 48)
        fg_canvas = Image.new("RGBA", (fg_size, fg_size), (0, 0, 0, 0))
        inner = int(fg_size * 0.72)
        fg_inner = img.resize((inner, inner), Image.Resampling.LANCZOS)
        offset = (fg_size - inner) // 2
        fg_canvas.paste(fg_inner, (offset, offset), fg_inner)
        fg_canvas.save(out_dir / "ic_launcher_foreground.png", format="PNG")


def make_installer_bmp(img: Image.Image):
    # NSIS Modern UI header bitmap (150x57) and welcome/finish sidebar bitmap (164x314)
    bg_color = (12, 19, 32)
    header = Image.new("RGB", (150, 57), bg_color)
    icon_h = img.resize((45, 45), Image.Resampling.LANCZOS)
    header.paste(icon_h, (98, 6), icon_h)
    header.save(INSTALLER_DIR / "header.bmp", format="BMP")

    wizard = Image.new("RGB", (164, 314), bg_color)
    icon_w = img.resize((128, 128), Image.Resampling.LANCZOS)
    wizard.paste(icon_w, (18, 93), icon_w)
    wizard.save(INSTALLER_DIR / "wizard.bmp", format="BMP")


def main():
    ensure_dirs()
    img = Image.open(SRC).convert("RGBA")

    # Standard PNG exports
    for size in [32, 64, 128, 192, 256, 512]:
        img.resize((size, size), Image.Resampling.LANCZOS).save(
            ASSETS / f"logos_{size}.png", format="PNG"
        )
    img.resize((1024, 1024), Image.Resampling.LANCZOS).save(DESKTOP_APPICON, format="PNG")

    # Windows multi-res .ico
    make_ico(img, ASSETS / "logos.ico")
    make_ico(img, DESKTOP_ICON)
    make_ico(img, INSTALLER_DIR / "logos.ico")

    # NSIS installer BMP banners matching ico.png palette
    make_installer_bmp(img)

    # Android mipmaps
    make_android_icons(img)
    print("Generated all icon assets successfully from", SRC)


if __name__ == "__main__":
    main()
