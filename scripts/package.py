"""Combine the public PlatformIO build for the AtomS3's default 8 MiB layout."""
import hashlib
import os
from pathlib import Path

root = Path(__file__).resolve().parents[1]
output = root / "installer/dist"
build = root / ".pio/build/public"
core = Path(os.environ.get("PLATFORMIO_CORE_DIR", Path.home() / ".platformio"))
ota = core / "packages/framework-arduinoespressif32/tools/partitions/boot_app0.bin"

if not (output / "index.html").exists():
    raise SystemExit("Run npm --prefix installer run build first")
if (root / "include/local.h").exists():
    raise SystemExit("Package from a clean checkout without include/local.h")

image = bytearray()
for offset, limit, path in [
    (0, 0x8000, build / "bootloader.bin"),
    (0x8000, 0x9000, build / "partitions.bin"),
    (0xE000, 0x10000, ota),
    (0x10000, 0x340000, build / "firmware.bin"),
]:
    part = path.read_bytes()
    if not part or offset + len(part) > limit:
        raise ValueError(f"Invalid size for {path.name}")
    if offset in (0, 0x10000) and (part[0] != 0xE9 or part[12:14] != b"\x09\x00"):
        raise ValueError(f"Not an ESP32-S3 image: {path.name}")
    image.extend(b"\xff" * (offset - len(image)))
    image.extend(part)
(output / "firmware.bin").write_bytes(image)
digest = hashlib.sha256(image).hexdigest()
(output / "firmware.sha256").write_text(f"{digest}  firmware.bin\n")
print(f"AtomS3 image: {len(image)} bytes, SHA-256 {digest}")

# Ship notices with the bundled client and the embedded dependencies.
notices = [("AtomCast", root / "LICENSE")]
for name in ("esptool-js", "esp-flasher-stub", "pako", "atob-lite"):
    folder = root / "installer/node_modules" / name
    notices.extend((name, path) for path in sorted(folder.glob("LICENSE*")))
for name in ("esp32-cast", "M5Unified", "M5GFX", "ArduinoJson"):
    folder = root / ".pio/libdeps/public" / name
    notices.extend((name, path) for path in sorted(folder.glob("LICENSE*")))
(output / "licenses.txt").write_text("\n\n".join(
    name + "\n" + path.read_text(errors="replace") for name, path in notices
))
