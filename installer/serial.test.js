import test from "node:test";
import assert from "node:assert/strict";
import { configure, validate, SetupError } from "./serial.js";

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
