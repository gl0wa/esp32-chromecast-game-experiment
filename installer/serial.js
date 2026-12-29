const encoder = new TextEncoder();

export class SetupError extends Error {}

export function validate({ ssid, password, appId }) {
  const size = (value) => encoder.encode(value).length;
  if (!ssid || size(ssid) > 32)
    throw new SetupError("Enter a Wi-Fi name of 1–32 bytes.");
  if (password && (size(password) < 8 || size(password) > 63))
    throw new SetupError(
      "Use 8–63 bytes for the password or leave it empty for an open network.",
    );
  if (appId && !/^[a-fA-F0-9]{8}$/.test(appId))
    throw new SetupError(
      "Enter eight hexadecimal digits for the application ID or leave it blank.",
    );
}

export const profiles = {
  atoms3: "AtomS3 · Wired solo",
  "atoms3-ble": "AtomS3 · BLE co-op",
  headless: "AtomS3 Lite / AtomS3 · Headless",
  devkit: "ESP32-S3-DevKitC-1 N8 · Headless",
};

// Frame bytes before decoding. Drop a whole oversized boot line, never keep
// its suffix (which could otherwise look like a valid handshake).
async function waitFor(reader, match, timeout, message) {
  const decoder = new TextDecoder();
  const buffer = new Uint8Array(4096);
  let length = 0;
  const timer = setTimeout(() => reader.cancel().catch(() => {}), timeout);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new SetupError(message);
      for (const byte of value) {
        if (byte !== 10) {
          if (length < buffer.length) buffer[length] = byte;
          length++;
          continue;
        }
        if (length > buffer.length) {
          length = 0;
          continue;
        }
        const line = decoder.decode(buffer.subarray(0, length)).replace(/\r$/, "");
        length = 0;
        if (line === "ATOMCAST ERROR")
          throw new SetupError(
            "Request rejected. Check your settings and firmware. Older builds only support Wi-Fi setup and address checks.",
          );
        const result = match(line);
        if (result) return result;
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

function validIp(ip) {
  return typeof ip === "string" && /^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip) &&
    ip.split(".").every((part) => Number(part) <= 255);
}

function ready(line) {
  const ip = line.startsWith("ATOMCAST READY ") && line.slice(15);
  return validIp(ip) && ip;
}

async function exchange(port, timeout, request) {
  await port.open({ baudRate: 115200 });
  let reader, writer;
  try {
    reader = port.readable.getReader();
    writer = port.writable.getWriter();
    const send = (line) => writer.write(encoder.encode(line + "\n"));
    await send("ATOMCAST?");
    const ip = await waitFor(
      reader,
      ready,
      timeout,
      "No AtomCast reply. Wait for startup, then select the board’s USB port again.",
    );
    if (!request) return ip;
    await send(request.line);
    return await waitFor(reader, request.match, timeout, request.message);
  } finally {
    writer?.releaseLock();
    await reader?.cancel().catch(() => {});
    reader?.releaseLock();
    await port.close().catch(() => {}); // Reboot can disconnect USB.
  }
}

export async function configure(port, settings, timeout = 10000) {
  if (!settings) return exchange(port, timeout);
  validate(settings);
  const { ssid, password, appId } = settings;
  await exchange(port, timeout, {
    line: "ATOMCAST " + JSON.stringify({ ssid, password, appId }),
    match: (line) => line === "ATOMCAST SAVED",
    message: "Save unconfirmed. Wait for startup and check the address before retrying.",
  });
}

// Never copy arbitrary mDNS metadata into a line-oriented command.
function validId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9._:-]{1,128}$/.test(id);
}

function info(line) {
  if (!line.startsWith("ATOMCAST INFO ")) return;
  const invalid = new SetupError("Invalid device details. Read the device again.");
  let data;
  try {
    data = JSON.parse(line.slice(14));
  } catch {
    throw invalid;
  }
  if (
    !data || typeof data.profile !== "string" ||
    !Object.hasOwn(profiles, data.profile) || !validIp(data.ip) ||
    typeof data.paired !== "boolean" || typeof data.pairing !== "boolean" ||
    (data.ota !== undefined && typeof data.ota !== "boolean") ||
    !(data.selected === "" || validId(data.selected)) || !Array.isArray(data.tvs)
  ) throw invalid;
  // A display without a stable Cast ID cannot be saved.
  const tvs = data.tvs.filter((tv) => validId(tv?.id) && typeof tv.name === "string");
  return { ...data, tvs };
}

export function validKey(key) {
  return typeof key === "string" && /^[a-fA-F0-9]{32}$/.test(key);
}

export async function device(port, action, value, timeout = 10000) {
  let command = action;
  if (action === "TV") {
    if (!validId(value)) throw new SetupError("Select a TV with a stable Cast ID.");
    command += " " + value;
  } else if (action === "OTA") {
    if (!validKey(value)) throw new SetupError("Use a key of 32 hexadecimal characters.");
    command += " " + value;
  } else if (!["INFO", "SCAN", "PAIR"].includes(action)) {
    throw new SetupError("Invalid device action.");
  }
  const data = await exchange(port, timeout, {
    line: "ATOMCAST " + command,
    match: info,
    message: "No device details received. Check that the board runs current firmware.",
  });
  if (action === "TV" && data.selected !== value)
    throw new SetupError("TV save unconfirmed. Scan for TVs and try again.");
  if (action === "OTA" && data.ota !== true)
    throw new SetupError("Key save unconfirmed. Check the installed firmware.");
  return data;
}
