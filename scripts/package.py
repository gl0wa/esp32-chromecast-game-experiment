"""Package only credential-free PlatformIO environments for GitHub Pages."""
import hashlib
import json
import os
from pathlib import Path
import struct
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
output = root / "installer/dist"
core = Path(os.environ.get("PLATFORMIO_CORE_DIR", Path.home() / ".platformio"))
ota = core / "packages/framework-arduinoespressif32/tools/partitions/boot_app0.bin"

# Never discover environments by globbing. The developer build can contain Wi-Fi settings.
images = {
    "public": "firmware.bin",
    "ble": "firmware-ble.bin",
    "headless": "firmware-headless.bin",
    "devkit": "firmware-devkit.bin",
}
APP_OFFSET = 0x10000
APP_SIZE = 0x330000


def check_configuration():
    if len(sys.argv) != 1 or (root / "include/local.h").exists():
        raise SystemExit("Run python scripts/package.py from a clean checkout without include/local.h")
    if not (output / "index.html").is_file():
        raise SystemExit("Run npm --prefix installer run build first")
    # Resolve inherited build flags, including those of the BLE and headless builds.
    raw = subprocess.check_output(["pio", "project", "config", "--json-output"], cwd=root)
    config = dict(json.loads(raw))
    for env in images:
        flags = " ".join(dict(config["env:" + env])["build_flags"])
        if "-DATOMCAST_PUBLIC=1" not in flags.split() or any(
            key in flags for key in ("WIFI_NAME", "WIFI_PASSWORD", "CUSTOM_APP_ID")
        ):
            raise SystemExit(f"Refusing to package non-public environment {env}")


def merged_image(env):
    build = root / ".pio/build" / env
    image = bytearray()
    for offset, limit, path in [
        (0, 0x8000, build / "bootloader.bin"),
        (0x8000, 0x9000, build / "partitions.bin"),
        (0xE000, APP_OFFSET, ota),
        (APP_OFFSET, APP_OFFSET + APP_SIZE, build / "firmware.bin"),
    ]:
        if path.parent == build and path.resolve() != path:
            raise ValueError(f"Unexpected build path for {env}/{path.name}")
        part = path.read_bytes()
        if not part or offset + len(part) > limit:
            raise ValueError(f"Invalid size for {path}")
        if offset in (0, APP_OFFSET):
            # ESP image header, 8 MiB flash, S3 chip ID and appended image digest.
            if (
                len(part) < 56
                or part[0] != 0xE9
                or part[3] >> 4 != 3
                or part[12:14] != b"\x09\x00"
                or part[23] != 1
                or hashlib.sha256(part[:-32]).digest() != part[-32:]
            ):
                raise ValueError(f"Invalid ESP32-S3 image for 8 MiB flash: {path}")
            # Only the application carries esp_app_desc_t after the segment header.
            if (part[0x20:0x24] == b"\x32\x54\xcd\xab") != (offset == APP_OFFSET):
                raise ValueError(f"Wrong image type for offset {offset:#x}: {path}")
        if offset == 0x8000:
            # Arduino default_8MB.csv starts with NVS, OTA data and two app slots.
            expected = [
                (1, 2, 0x9000, 0x5000),
                (1, 0, 0xE000, 0x2000),
                (0, 0x10, APP_OFFSET, APP_SIZE),
                (0, 0x11, APP_OFFSET + APP_SIZE, APP_SIZE),
            ]
            for index, entry in enumerate(expected):
                if not part.startswith(struct.pack("<HBBII", 0x50AA, *entry), index * 32):
                    raise ValueError(f"Unexpected partition layout: {path}")
        image.extend(b"\xff" * (offset - len(image)))
        image.extend(part)
    return image


def licenses():
    notices = [("AtomCast", root / "LICENSE")]
    for folder, names in [
        ("installer/node_modules", ("esptool-js", "esp-flasher-stub", "pako", "atob-lite")),
        (".pio/libdeps/public", ("esp32-cast", "M5Unified", "M5GFX", "ArduinoJson")),
        (".pio/libdeps/ble", (
            "NimBLE-Arduino",
            "NimBLE-Arduino/src/nimble",
            "NimBLE-Arduino/src/nimble/ext/tinycrypt",
            "XboxControllerNotificationParser",
        )),
    ]:
        for name in names:
            library = root / folder / name
            paths = sorted(library.glob("LICENSE*"))
            if not paths:
                raise ValueError(f"Missing license for {name}")
            paths.extend(sorted(library.glob("NOTICE*")))
            notices.extend((name, path) for path in paths)
    return "\n\n".join(
        name + "\n" + path.read_text(errors="replace") for name, path in notices
    )


def write_image(path, image):
    path.write_bytes(image)
    digest = hashlib.sha256(image).hexdigest()
    path.with_suffix(".sha256").write_text(f"{digest}  {path.name}\n")
    print(f"{path.name}: {len(image)} bytes, SHA-256 {digest}")


if __name__ == "__main__":
    check_configuration()
    notices = licenses()
    packages = {name: merged_image(env) for env, name in images.items()}
    for name, image in packages.items():
        path = output / name
        write_image(path, image)
        # OTA writes only the application to the inactive slot, never the USB prefix.
        write_image(output / f"{path.stem}-ota.bin", image[APP_OFFSET:])
    (output / "licenses.txt").write_text(notices)
