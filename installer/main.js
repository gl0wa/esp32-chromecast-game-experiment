import { configure, validate, SetupError } from "./serial.js";

const get = (id) => document.getElementById(id);
const form = get("settings");
const controls = document.querySelectorAll("button, input");
const supported = window.isSecureContext && !!navigator.serial;
const setDisabled = (value) =>
  controls.forEach((control) => (control.disabled = value));
if (!supported) {
  get("unsupported").hidden = false;
  setDisabled(true);
}

async function run(action, settings) {
  const output = get(action + "-status");
  const status = (text) => {
    output.textContent = text;
  };
  output.classList.remove("error");
  try {
    if (settings) validate(settings);
    setDisabled(true);
    status("Select the AtomS3 USB port…");
    const port = await navigator.serial.requestPort();
    if (action === "install") {
      const { flash } = await import("./flash.js");
      status(await flash(port, status));
      return;
    }
    status("Waiting for AtomCast…");
    const address = await configure(port, settings);
    if (settings) {
      form.reset();
      get("address-status").textContent = "";
      get("ip").textContent = "ATOM_IP";
      status("Saved. After the AtomS3 restarts, check its address below.");
    } else {
      const connected = address !== "0.0.0.0";
      get("ip").textContent = connected ? address : "ATOM_IP";
      status(
        connected
          ? "AtomS3 address: " + address
          : "No address yet. Wait for Wi-Fi or check your settings.",
      );
    }
  } catch (error) {
    output.classList.add("error");
    if (error instanceof SetupError) status(error.message);
    else if (error.name === "NotFoundError") status("No port selected.");
    else
      status(
        action === "install"
          ? "Installation failed. Close serial monitors and try download mode below."
          : "USB connection failed. Check the cable and close other serial monitors.",
      );
  } finally {
    setDisabled(!supported);
  }
}

get("install").onclick = () => {
  if (
    confirm(
      "Replace the installed firmware and settings on your AtomS3? Keep USB connected until installation finishes.",
    )
  )
    run("install");
};
get("address").onclick = () => run("address");
form.onsubmit = (event) => {
  event.preventDefault();
  run("save", {
    ssid: get("ssid").value,
    password: get("password").value,
    appId: get("appId").value,
  });
};
window.addEventListener("pagehide", () => form.reset());
