import test from "node:test";
import assert from "node:assert/strict";
import { ESPLoader, Transport } from "esptool-js";
import { flash } from "./flash.js";

test("flash validates the image and target, writes at zero and releases USB", async (t) => {
  const image = new Uint8Array(0x11000);
  const port = { getInfo: () => ({}) };
  const install = () => flash(port, () => {});
  let chip = "ESP32";
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "./firmware.bin");
    return new Response(image);
  });
  const connect = t.mock.method(ESPLoader.prototype, "main", async function () {
    this.chip = { CHIP_NAME: chip };
  });
  const write = t.mock.method(ESPLoader.prototype, "writeFlash", async () => {});
  const reset = t.mock.method(ESPLoader.prototype, "after", async () => {});
  const close = t.mock.method(Transport.prototype, "disconnect", async () => {});

  await assert.rejects(install(), /missing or invalid/);
  assert.equal(connect.mock.callCount(), 0);
  image[0] = image[0x10000] = 0xe9;
  image[12] = 9;
  await assert.rejects(install(), /Wrong chip/);
  assert.equal(write.mock.callCount(), 0);
  assert.equal(close.mock.callCount(), 1);

  chip = "ESP32-S3";
  await install();
  assert.equal(write.mock.callCount(), 1);
  assert.deepEqual(write.mock.calls[0].arguments[0].fileArray, [
    { address: 0, data: image },
  ]);
  assert.deepEqual(reset.mock.calls[0].arguments, ["hard_reset"]);
  assert.equal(close.mock.callCount(), 2);
});
