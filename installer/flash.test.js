import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { ESPLoader, Transport } from "esptool-js";
import { flash } from "./flash.js";

const profiles = [
  ["atoms3", "firmware", "public"],
  ["atoms3-ble", "firmware-ble", "ble"],
  ["headless", "firmware-headless", "headless"],
  ["devkit", "firmware-devkit", "devkit"],
];
const install = (profile) => flash({ getInfo: () => ({}) }, () => {}, profile);
const checksum = (data, name) =>
  createHash("sha256").update(data).digest("hex") + "  " + name + ".bin\n";

function mockDevice(t) {
  const device = { chip: "ESP32-S3", size: "8MB" };
  const loader = ESPLoader.prototype;
  device.connect = t.mock.method(loader, "main", async function () {
    this.chip = { CHIP_NAME: device.chip };
  });
  device.detect = t.mock.method(loader, "detectFlashSize", async () => device.size);
  device.write = t.mock.method(loader, "writeFlash", async () => {});
  device.reset = t.mock.method(loader, "after", async () => {});
  device.close = t.mock.method(Transport.prototype, "disconnect", async () => {});
  return device;
}

function mockDownload(t, name) {
  const data = new Uint8Array(0x11000);
  for (const offset of [0, 0x10000]) {
    data[offset] = 0xe9;
    data[offset + 3] = 0x3f;
    data[offset + 12] = 9;
  }
  data.set([0x32, 0x54, 0xcd, 0xab], 0x10020);
  const file = { data, name, status: 200 };
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === `./${name}.bin`)
      return new Response(file.data, { status: file.status });
    assert.equal(url, `./${name}.sha256`);
    return new Response(file.digest ?? checksum(file.data, file.name));
  });
  return file;
}

for (const [profile, name] of profiles) {
  test(`${profile} selects ${name}.bin and writes at zero`, async (t) => {
    const device = mockDevice(t);
    const file = mockDownload(t, name);
    await install(profile);
    assert.equal(device.write.mock.callCount(), 1);
    const options = device.write.mock.calls[0].arguments[0];
    assert.deepEqual(options.fileArray, [{ address: 0, data: file.data }]);
    assert.equal(options.eraseAll, false);
    assert.deepEqual(device.reset.mock.calls[0].arguments, ["hard_reset"]);
    assert.equal(device.close.mock.callCount(), 1);
  });
}

test("requires explicit selection before downloading", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => {});
  for (const profile of [undefined, "", "atom", "constructor", "../devkit"])
    await assert.rejects(install(profile), /Select the board/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("rejects missing, corrupt or mismatched images before USB", async (t) => {
  const device = mockDevice(t);
  const file = mockDownload(t, "firmware");
  const reject = () => assert.rejects(install("atoms3"), /missing or invalid/);
  file.status = 404;
  await reject();
  file.status = 200;
  file.name = "firmware-devkit";
  await reject();
  file.name = "firmware";
  file.digest = checksum(file.data, file.name);
  file.data[0x10400] ^= 1;
  await reject();
  file.digest = undefined; // Correct checksums cannot bypass image checks.
  for (const offset of [0, 0x10000]) {
    for (const index of [0, 3, 12, 13]) {
      file.data[offset + index] ^= 0x10;
      await reject();
      file.data[offset + index] ^= 0x10;
    }
  }
  file.data[0x10020] ^= 1;
  await reject();
  file.data[0x10020] ^= 1;
  const image = file.data;
  file.data = image.slice(0, 0x10000 + 23);
  await reject();
  file.data = new Uint8Array(0x340001);
  file.data.set(image);
  await reject();
  assert.equal(device.connect.mock.callCount(), 0);
});

test("rejects wrong chip or undersized flash and releases USB", async (t) => {
  const device = mockDevice(t);
  mockDownload(t, "firmware-headless");
  device.chip = "ESP32";
  await assert.rejects(install("headless"), /Wrong chip/);
  assert.equal(device.detect.mock.callCount(), 0);
  device.chip = "ESP32-S3";
  for (device.size of ["512KB", "4MB"])
    await assert.rejects(install("headless"), /at least 8 MB/);
  assert.equal(device.write.mock.callCount(), 0);
  assert.equal(device.close.mock.callCount(), 3);
  for (device.size of ["16MB", undefined]) await install("headless");
  assert.equal(device.write.mock.callCount(), 2);
});

test("gives board-specific download mode instructions on failed connection", async (t) => {
  const device = mockDevice(t);
  device.connect.mock.mockImplementation(async () => {
    throw new Error("sync failed");
  });
  mockDownload(t, "firmware-devkit");
  await assert.rejects(install("devkit"), /native USB.*BOOT.*RESET/);
  mockDownload(t, "firmware-headless");
  await assert.rejects(install("headless"), /side reset button/);
  assert.equal(device.write.mock.callCount(), 0);
  assert.equal(device.close.mock.callCount(), 2);
});

// In Pages CI, exercise the actual downloads with a mocked serial port.
if (process.env.ATOMCAST_TEST_PACKAGES) {
  for (const [profile, name, env] of profiles) {
    test(`packaged ${profile} USB and OTA images match the build`, async (t) => {
      const device = mockDevice(t);
      const file = (path) => readFile(new URL(path, import.meta.url));
      t.mock.method(globalThis, "fetch", async (url) =>
        new Response(await file("./dist/" + url)),
      );
      await install(profile);
      const [{ data }] = device.write.mock.calls[0].arguments[0].fileArray;
      const app = await file(`../.pio/build/${env}/firmware.bin`);
      const ota = await file(`./dist/${name}-ota.bin`);
      assert.deepEqual(ota, app);
      assert.deepEqual(Buffer.from(data.subarray(0x10000)), app);
      assert.equal(
        (await file(`./dist/${name}-ota.sha256`)).toString(),
        checksum(app, name + "-ota"),
      );
    });
  }
}
