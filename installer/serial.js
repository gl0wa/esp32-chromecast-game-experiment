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

// Ignore boot chatter and incomplete lines. Never echo device output to the page.
async function waitFor(reader, match, timeout, message) {
  const decoder = new TextDecoder();
  let pending = "";
  const timer = setTimeout(() => reader.cancel().catch(() => {}), timeout);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new SetupError(message);
      const lines = (pending + decoder.decode(value, { stream: true })).split(
        "\n",
      );
      pending = lines.pop().slice(-256);
      for (const raw of lines) {
        const line = raw.replace(/\r$/, "");
        if (line === "ATOMCAST ERROR")
          throw new SetupError(
            "AtomCast rejected the request. Check the settings and retry.",
          );
        const result = match(line);
        if (result) return result;
      }
    }
  } finally {
    clearTimeout(timer);
  }
}

function ready(line) {
  const ip = /^ATOMCAST READY ((?:\d{1,3}\.){3}\d{1,3})$/.exec(line)?.[1];
  return ip && ip.split(".").every((part) => Number(part) <= 255) && ip;
}

export async function configure(port, settings, timeout = 10000) {
  if (settings) validate(settings);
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
      "No AtomCast reply. Wait for startup, then select the AtomS3 port again.",
    );
    if (!settings) return ip;
    const { ssid, password, appId } = settings;
    await send("ATOMCAST " + JSON.stringify({ ssid, password, appId }));
    await waitFor(
      reader,
      (line) => line === "ATOMCAST SAVED",
      timeout,
      "Save unconfirmed. Check the AtomS3 display before trying again.",
    );
  } finally {
    writer?.releaseLock();
    await reader?.cancel().catch(() => {});
    reader?.releaseLock();
    await port.close().catch(() => {}); // Reboot can disconnect USB.
  }
}
