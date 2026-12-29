import { ESPLoader, Transport } from "esptool-js";
import { SetupError } from "./serial.js";

// Native USB IDs identify the ESP32-S3, not the board or attached controls.
const profiles = new Map([
  ["atoms3", "firmware"],
  ["atoms3-ble", "firmware-ble"],
  ["headless", "firmware-headless"],
  ["devkit", "firmware-devkit"],
]);

function isS3Image(data, start) {
  return (
    data[start] === 0xe9 &&
    data[start + 3] >> 4 === 3 && // 8 MiB
    data[start + 12] === 9 &&
    data[start + 13] === 0
  );
}

async function download(name) {
  const invalid = new SetupError(
    "Firmware is missing or invalid for the selected board. Reload and try again.",
  );
  const [response, checksum] = await Promise.all(
    ["bin", "sha256"].map((ext) =>
      fetch(`./${name}.${ext}`, { cache: "no-store" }),
    ),
  ).catch(() => {
    throw invalid;
  });
  if (!response.ok || !checksum.ok) throw invalid;

  const data = new Uint8Array(await response.arrayBuffer());
  // Only install the merged USB image. The raw OTA file has no bootloader.
  if (
    data.length < 0x10000 + 0x120 + 32 ||
    data.length > 0x340000 ||
    !isS3Image(data, 0) ||
    !isS3Image(data, 0x10000) ||
    new DataView(data.buffer).getUint32(0x10020, true) !== 0xabcd5432
  )
    throw invalid;

  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  const hex = Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
  if ((await checksum.text()).trim() !== `${hex}  ${name}.bin`) throw invalid;
  return data;
}

export async function flash(port, status, profile) {
  const name = profiles.get(profile);
  if (!name)
    throw new SetupError("Select the board and controls you have connected.");
  status("Loading and checking firmware…");
  const data = await download(name);

  const transport = new Transport(port);
  const loader = new ESPLoader({
    transport,
    baudrate: 115200,
    terminal: { clean() {}, write() {}, writeLine() {} },
  });
  try {
    status("Connecting to the ESP32-S3 bootloader…");
    try {
      await loader.main();
    } catch {
      const steps =
        profile === "devkit"
          ? "Use native USB. Hold BOOT, tap RESET, then release BOOT."
          : "Hold the side reset button until the green light appears, then release it.";
      throw new SetupError(
        `Cannot connect to the ESP32-S3 bootloader. Close serial monitors. ${steps} Retry and select the new USB port.`,
      );
    }
    if (loader.chip.CHIP_NAME !== "ESP32-S3")
      throw new SetupError("Wrong chip. Select the connected ESP32-S3 board.");

    // An unrecognized flash ID returns undefined. The user must choose the
    // physical 8 MiB board explicitly even when capacity detection succeeds.
    const size = await loader.detectFlashSize();
    if (size && loader.flashSizeBytes(size) < 8 * 1024 * 1024)
      throw new SetupError(
        `Detected ${size} flash. This firmware requires at least 8 MB.`,
      );

    await loader.writeFlash({
      fileArray: [{ data, address: 0 }],
      flashSize: "keep",
      flashMode: "keep",
      flashFreq: "keep",
      compress: true,
      eraseAll: false,
      reportProgress: (_, written, total) =>
        status(
          written === total
            ? "Verifying firmware…"
            : "Installing… " + Math.floor((100 * written) / total) + "%",
        ),
    });
    try {
      await loader.after("hard_reset");
    } catch {
      return "Installed. Unplug and reconnect the board to start it.";
    }
    return "Installed. Wait for startup, then set up Wi-Fi.";
  } finally {
    await transport.disconnect().catch(() => {});
  }
}
