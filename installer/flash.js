import { ESPLoader, Transport } from "esptool-js";
import { SetupError } from "./serial.js";

export async function flash(port, status) {
  status("Loading firmware…");
  const response = await fetch("./firmware.bin", { cache: "no-store" });
  const data = new Uint8Array(await response.arrayBuffer());
  // Merged image begins with the ESP32-S3 bootloader (chip ID 9).
  if (
    !response.ok ||
    data.length <= 0x10000 ||
    data[0] !== 0xe9 ||
    data[12] !== 9 ||
    data[13] !== 0 ||
    data[0x10000] !== 0xe9
  )
    throw new SetupError(
      "AtomS3 firmware is missing or invalid. Reload this page and try again.",
    );

  const transport = new Transport(port);
  const loader = new ESPLoader({
    transport,
    baudrate: 115200,
    terminal: { clean() {}, write() {}, writeLine() {} },
  });
  try {
    status("Connecting to the bootloader…");
    await loader.main();
    if (loader.chip.CHIP_NAME !== "ESP32-S3")
      throw new SetupError(
        "Wrong chip. Select the ESP32-S3 port on your AtomS3.",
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
      return "Installed. Unplug and reconnect the AtomS3 to start it.";
    }
    return "Installed. Wait for startup, then set up Wi-Fi.";
  } finally {
    await transport.disconnect().catch(() => {});
  }
}
