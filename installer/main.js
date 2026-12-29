import { configure, device, profiles, SetupError, validate, validKey } from "./serial.js";

const get = (id) => document.getElementById(id);
const form = get("settings");
const key = get("ota-key");
const tvs = get("tvs");
const controls = document.querySelectorAll("button, input:not([type=radio]), select");
const choices = document.querySelectorAll("input[name=profile]");
const supported = window.isSecureContext && !!navigator.serial;
const selected = () => document.querySelector("input[name=profile]:checked")?.value;

function updateControls(busy = false) {
  controls.forEach((control) => (control.disabled = busy || !supported));
  choices.forEach((choice) => (choice.disabled = busy));
  if (busy || !supported) return;
  get("install").disabled = !selected();
  tvs.disabled = !tvs.querySelector('option:not([value=""])');
  get("tv").disabled = !tvs.value;
  get("copy").disabled = !validKey(key.value);
}

function showSelection() {
  const profile = selected();
  if (profile) {
    get("selection").textContent = profiles[profile];
    get("install-status").textContent = "";
    const file = {
      atoms3: "firmware",
      "atoms3-ble": "firmware-ble",
      headless: "firmware-headless",
      devkit: "firmware-devkit",
    }[profile];
    get("checksum").href = "./" + file + ".sha256";
    get("checksum").textContent = profiles[profile] + " SHA-256";
  }
  updateControls();
}

function showAddress(ip) {
  const connected = ip && ip !== "0.0.0.0";
  get("ip").textContent = connected ? ip : "BOARD_IP";
  get("address-status").classList.remove("error");
  get("address-status").textContent = !ip ? "" : connected
    ? "Board address: " + ip
    : "No address yet. Wait for Wi-Fi or check your settings.";
}

function showDevice(data) {
  const saved = data?.tvs.find((tv) => tv.id === data.selected);
  get("firmware").textContent = data ? profiles[data.profile] : "—";
  get("wifi").textContent = !data ? "—" : data.ip === "0.0.0.0" ? "Offline" : data.ip;
  get("saved-tv").textContent = !data ? "—" : saved?.name || data.selected || "None";
  get("pad").textContent = !data ? "—" :
    data.profile === "atoms3" ? "Wired only" :
    data.pairing ? "Pairing open" : data.paired ? "Connected" : "Disconnected";
  get("ota-state").textContent = data?.ota === undefined ? "—" : data.ota ? "Configured" : "Not set";
  // Device names are untrusted LAN input. Use plain text, including in options.
  tvs.replaceChildren();
  if (!saved && data?.tvs.length > 1)
    tvs.add(new Option("Choose a TV", ""));
  for (const tv of data?.tvs ?? []) {
    const name = tv.name ? tv.name + " · " + tv.id : tv.id;
    tvs.add(new Option(name, tv.id));
  }
  if (!tvs.length) tvs.add(new Option(data ? "No TVs found" : "Scan to find TVs", ""));
  if (saved) tvs.value = saved.id;
  for (const id of ["info", "scan", "pair", "tv"]) get(id + "-status").textContent = "";
}

function status(action, message, error = false) {
  const output = get(action + "-status");
  output.classList.toggle("error", error);
  output.textContent = message;
}

async function run(action, value) {
  const report = (message) => status(action, message);
  try {
    if (action === "save") validate(value);
    updateControls(true);
    report("Select the board’s USB port…");
    const port = await navigator.serial.requestPort();
    if (action === "install") {
      const { flash } = await import("./flash.js");
      report(await flash(port, report, value));
      showDevice();
      showAddress();
      return;
    }
    report("Waiting for AtomCast…");
    if (action === "save") {
      await configure(port, value);
      form.reset();
      showDevice();
      showAddress();
      report("Saved. After the board restarts, check its address below.");
    } else if (action === "address") {
      showAddress(await configure(port));
    } else {
      const data = await device(port, action.toUpperCase(), value);
      showDevice(data);
      showAddress(data.ip);
      if (action === "ota") key.value = "";
      const messages = {
        info: "Device details refreshed.",
        scan: data.tvs.length ? "Scan complete. Choose a TV below." :
          "No TVs found. Check that your TV is on and shares the board’s LAN.",
        pair: data.pairing ? "Pairing opened. Read the device again to check the connection." :
          data.paired ? "Gamepad connected." : "Pairing is closed. Try again.",
        tv: "TV saved on the board.",
        ota: "OTA key saved on the board.",
      };
      report(messages[action]);
    }
  } catch (error) {
    let message = action === "install"
      ? "Installation failed. Close serial monitors and try download mode below."
      : "USB connection failed. Check the cable and close other serial monitors.";
    if (error instanceof SetupError) message = error.message;
    else if (error.name === "NotFoundError") message = "No port selected.";
    status(action, message, true);
  } finally {
    updateControls();
  }
}

get("unsupported").hidden = supported;
choices.forEach((choice) => (choice.onchange = showSelection));
showSelection();
get("install").onclick = () => {
  const profile = selected();
  if (profile && confirm(
    "Install " + profiles[profile] + "? This replaces the installed firmware and may erase settings. Keep USB connected until installation finishes.",
  )) run("install", profile);
};
for (const action of ["address", "info", "scan", "pair"])
  get(action).onclick = () => run(action);
tvs.onchange = () => {
  status("tv", "");
  get("tv").disabled = !tvs.value;
};
get("tv").onclick = () => run("tv", tvs.value);
form.onsubmit = (event) => {
  event.preventDefault();
  run("save", {
    ssid: get("ssid").value,
    password: get("password").value,
    appId: get("appId").value,
  });
};

key.oninput = () => {
  status("ota", "");
  updateControls();
};
get("generate").onclick = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  key.value = Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");
  updateControls();
  status("ota", "Key generated. Copy it to your password manager before saving.");
};
get("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(key.value);
    status("ota", "Copied. Store in your password manager, then clear the clipboard.");
  } catch {
    status("ota", "Copy failed. Allow clipboard access or paste a key from your password manager.", true);
  }
};
get("ota-form").onsubmit = (event) => {
  event.preventDefault();
  run("ota", key.value);
};
window.addEventListener("pagehide", () => {
  form.reset();
  key.value = "";
});
