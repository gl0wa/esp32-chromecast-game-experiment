"""Upload an AtomCast application image to a provisioned, idle ESP32-S3."""
import argparse
import getpass
import hashlib
import importlib.util
import ipaddress
import os
from pathlib import Path
import re
import tempfile
import warnings


def read_app(path, expected):
    with path.open("rb") as source:
        image = source.read(0x330000 + 1)  # default_8MB.csv app slot
    # 24-byte ESP image header, 8-byte segment header, then esp_app_desc_t.
    if (not 0x120 + 32 <= len(image) <= 0x330000 or image[0] != 0xE9
            or image[3] >> 4 != 3 or image[12:14] != b"\x09\x00"
            or image[0x20:0x24] != b"\x32\x54\xcd\xab"):
        raise ValueError("Expected an 8 MiB ESP32-S3 application image. USB images cannot be used.")
    if image[23] != 1 or hashlib.sha256(image[:-32]).digest() != image[-32:]:
        raise ValueError("Invalid or missing ESP image digest")
    if expected is not None and hashlib.sha256(image).hexdigest() != expected.lower():
        raise ValueError("Firmware SHA-256 mismatch")
    return image


def load_espota():
    core = Path(os.environ.get("PLATFORMIO_CORE_DIR", Path.home() / ".platformio"))
    path = core / "packages/framework-arduinoespressif32/tools/espota.py"
    if not path.is_file():
        raise ValueError("PlatformIO espota.py missing. Run pio run -e public first.")
    spec = importlib.util.spec_from_file_location("espota", path)
    espota = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(espota)
    return espota


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ip", type=ipaddress.IPv4Address, help="device IPv4 address")
    parser.add_argument("firmware", type=Path, help="firmware.bin or release *-ota.bin")
    parser.add_argument("--sha256", metavar="HEX", help="expected SHA-256 of the entire file")
    args = parser.parse_args()
    try:
        image = read_app(args.firmware, args.sha256)
        espota = load_espota()
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            password = getpass.getpass("OTA password: ")
        if not re.fullmatch(r"[0-9a-fA-F]{32}", password):
            parser.error("Expected a 32-character hexadecimal OTA password")

        # Upload exactly the verified bytes, even if PlatformIO rebuilds meanwhile.
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "firmware.bin"
            path.write_bytes(image)
            # PlatformIO's --debug logs parsed options. Keep credentials out of argv.
            defaults = espota.parser([])
            espota.TIMEOUT = defaults.timeout
            espota.PROGRESS = True
            status = espota.serve(str(args.ip), defaults.host_ip, 3232, defaults.host_port,
                                  password, str(path))
    except (getpass.GetPassWarning, EOFError):
        parser.error("Run from an interactive terminal with password input hidden")
    except (OSError, ValueError) as error:
        parser.error(str(error))
    if status == 0:
        print("OTA complete. Device restarting.")
    return status


if __name__ == "__main__":
    raise SystemExit(main())
