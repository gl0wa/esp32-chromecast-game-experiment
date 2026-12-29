import test from "node:test";
import assert from "node:assert/strict";
import { configure, device, profiles, validate, SetupError } from "./serial.js";

const settings = { ssid: ' café" ', password: "example1", appId: "abcd1234" };

function mock(...replies) {
  let stream;
  const sent = [];
  return {
    sent,
    open(options) {
      assert.deepEqual(options, { baudRate: 115200 });
    },
    readable: new ReadableStream({
      start(controller) {
        stream = controller;
      },
    }),
    writable: new WritableStream({
      write(bytes) {
        sent.push(new TextDecoder().decode(bytes));
        for (const chunk of replies.shift() ?? [])
          stream.enqueue(new TextEncoder().encode(chunk));
      },
    }),
    async close() {
      assert(!this.readable.locked && !this.writable.locked);
      this.closed = true;
    },
  };
}

test("UTF-8 byte limits, open networks and optional ID", () => {
  validate({ ssid: "é".repeat(16), password: "", appId: "" });
  validate({ ...settings, password: "a".repeat(63) });
  for (const invalid of [
    { ssid: "" },
    { ssid: "é".repeat(17) },
    { password: "short" },
    { password: "é".repeat(32) },
    { appId: "abcd123x" },
    { appId: "12345" },
  ])
    assert.throws(() => validate({ ...settings, ...invalid }), SetupError);
});

test("fragmented boot output, handshake, JSON escaping and reboot", async () => {
  const port = mock(
    ["boot\r\nATOMCAST RE", "ADY 0.0.0.0\r\n"],
    ["ATOMCAST SAV", "ED\n"],
  );
  await configure(port, settings);
  assert.deepEqual(port.sent, [
    "ATOMCAST?\n",
    "ATOMCAST " + JSON.stringify(settings) + "\n",
  ]);
  assert(port.closed);
});

test("standalone address check sends only probe", async () => {
  const port = mock(["ATOMCAST READY 192.168.10.2\n"]);
  assert.equal(await configure(port), "192.168.10.2");
  assert.deepEqual(port.sent, ["ATOMCAST?\n"]);
  assert(port.closed);
});

test("no credentials on timeout, malformed address, unrelated or incomplete reply", async () => {
  for (const reply of [
    "",
    "ATOMCAST READY 256.0.0.0\n",
    "xATOMCAST READY 1.2.3.4\n",
    "ATOMCAST READY 0.0.0.0",
  ]) {
    const port = mock([reply]);
    await assert.rejects(configure(port, settings, 20), /No AtomCast reply/);
    assert.deepEqual(port.sent, ["ATOMCAST?\n"]);
    assert(port.closed);
  }
});

test("device error or stale acknowledgement does not report success", async () => {
  for (const reply of ["ATOMCAST ERROR\r\n", ""]) {
    const port = mock(["ATOMCAST READY 0.0.0.0\nATOMCAST SAVED\n"], [reply]);
    await assert.rejects(configure(port, settings, 20), SetupError);
    assert(port.closed);
  }
});

const ready = ["ATOMCAST READY 192.168.10.2\r\n"];
const details = {
  profile: "headless",
  ip: "192.168.10.2",
  paired: false,
  pairing: true,
  selected: "tv-1",
  tvs: [
    { id: "tv-1", name: 'Café <img src="x">' },
    { id: "tv-2", name: "Den" },
  ],
};
const reply = (fields = {}) =>
  "ATOMCAST INFO " + JSON.stringify({ ...details, ...fields }) + "\r\n";

test("device commands each require a fresh READY and accept fragmented UTF-8 INFO", async () => {
  for (const [action, value] of [
    ["INFO"], ["SCAN"], ["PAIR"], ["TV", "tv-1"], ["OTA", "aB09".repeat(8)],
  ]) {
    const fields = action === "OTA" ? { ota: true } : {};
    const port = mock(ready, ["boot\r\nATOMCAST IN", reply(fields).slice(11)]);
    assert.deepEqual(await device(port, action, value), { ...details, ...fields });
    assert.deepEqual(port.sent, [
      "ATOMCAST?\n",
      "ATOMCAST " + action + (value ? " " + value : "") + "\n",
    ]);
    assert(port.closed);
  }
});

test("supports all firmware profiles and optional OTA state", async () => {
  for (const profile of Object.keys(profiles)) {
    const fields = { profile, paired: true, pairing: false, ota: true };
    const port = mock(ready, [reply(fields)]);
    assert.deepEqual(await device(port, "INFO"), { ...details, ...fields });
  }
});

test("malformed INFO, error, stale reply or unconfirmed save never reports success", async () => {
  for (const line of [
    "ATOMCAST INFO {broken}\n",
    "ATOMCAST ERROR\r\n",
    reply({ profile: "toString" }),
    reply({ ip: "256.0.0.1" }),
    reply({ paired: "false" }),
    reply({ pairing: 1 }),
    reply({ ota: "yes" }),
    reply({ selected: "bad\nid" }),
    reply({ tvs: {} }),
    "",
  ]) {
    const port = mock([ready[0] + reply()], [line]);
    await assert.rejects(device(port, "INFO", undefined, 20), SetupError);
    assert(port.closed);
  }
  await assert.rejects(device(mock(ready, [reply()]), "TV", "tv-2"), /unconfirmed/);
  for (const ota of [false, undefined])
    await assert.rejects(
      device(mock(ready, [reply({ ota })]), "OTA", "1".repeat(32)),
      /unconfirmed/,
    );
});

test("only line-safe stable IDs can be saved, regardless of TV name", async () => {
  const tvs = [...details.tvs, null, { id: "foo", name: {} }];
  for (const id of ["", null, 2, "with spaces", "x\r", "x\nATOMCAST PAIR", "x".repeat(129)]) {
    tvs.push({ id, name: "TV" });
    const port = mock(ready);
    await assert.rejects(device(port, "TV", id), SetupError);
    assert.deepEqual(port.sent, []);
  }
  const port = mock(ready, [reply({ tvs })]);
  assert.deepEqual(await device(port, "SCAN"), details);
});

test("invalid commands and malformed keys stay off USB, no key before handshake", async () => {
  const port = mock(["not ready\n"]);
  await assert.rejects(device(port, "INFO\nATOMCAST PAIR"), SetupError);
  for (const key of ["", "a".repeat(31), "0".repeat(33), "z".repeat(32), "a".repeat(31) + "\n"])
    await assert.rejects(device(port, "OTA", key), SetupError);
  assert.deepEqual(port.sent, []);
  await assert.rejects(device(port, "OTA", "0".repeat(32), 20), /No AtomCast reply/);
  assert.deepEqual(port.sent, ["ATOMCAST?\n"]);
  assert(port.closed);
});

test("4096-byte line bound covers fragmented long replies and drops oversized lines entirely", async () => {
  const long = reply({ tvs: [{ id: "tv-1", name: "é".repeat(1500) }] });
  const port = mock(ready, [long.slice(0, 900), long.slice(900)]);
  assert.equal((await device(port, "SCAN")).tvs[0].name.length, 1500);
  const oversized = reply({ tvs: [{ id: "tv-2", name: "é".repeat(2100) }] });
  const noisy = mock(["x".repeat(4096), ready[0], ...ready], [oversized, reply()]);
  assert.deepEqual(await device(noisy, "INFO"), details);
  const fake = mock(["x".repeat(4097), ...ready]);
  await assert.rejects(configure(fake, settings, 20), /No AtomCast reply/);
  assert.deepEqual(fake.sent, ["ATOMCAST?\n"]);
});
