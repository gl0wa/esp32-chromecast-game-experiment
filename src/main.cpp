#include <ArduinoJson.h>
#include <ESP32Cast.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <WiFi.h>

#ifndef ATOMCAST_HEADLESS
#include <M5Unified.h>
#include "Screen.h"
#endif

#include "Config.h"
#ifdef ATOMCAST_BLE
#include "BlePad.h"
#endif
#include "Controller.h"
#include "DeviceInfo.h"
#include "Host.h"
#include "Ota.h"
#include "Pad.h"

esp32cast::Sender cast;
Pad pad;
Preferences prefs;
esp32cast::ReceiverList tv;
std::string savedId;
bool network = false, websocket = false;
uint32_t retry = 0;
bool queuedPress = false;

void publishController(const Pad &primary, const Pad &pad2) {
  if (!customConfigured() || !cast.playing()) return;
  // Only mode selection travels over Cast while WebSocket is selected.
  static uint32_t lastMode = 0;
  if (websocket) {
    if (millis() - lastMode >= 1000) {
      lastMode = millis();
      cast.sendMessage(R"({"ws":true})");
    }
    return;
  }
  lastMode = 0;
  ControllerFrame json;
  encodeController(json, primary, pad2, false);
  cast.sendMessage(json);
}

void controllerMessage(const uint8_t *json, size_t length) {
  if (length > 256) return;
  StaticJsonDocument<320> reply;
  if (deserializeJson(reply, json, length)) return;
  const char *msg = reply["msg"] | "";
  if (!strncmp(msg, "ping:", 5)) {
    char echo[160];
    if (measureJson(reply) < sizeof echo) {
      serializeJson(reply, echo);
      cast.sendMessage(echo);
    }
  } else
    feedback(msg, true);
  return;
}

void display() {
#ifndef ATOMCAST_HEADLESS
  drawScreen(cast, tv, pad, network);
#endif
}

bool idle() { return !cast.playing() && !cast.busy(); }

bool rememberTv(const std::string &id) {
  if (!validTvId(id)) return false;
  if (savedId == id) return true;
  if (prefs.putString("castId", id.c_str()) != id.size()) return false;
  savedId = id;
  return true;
}

bool targetAvailable() {
  if (!tv.count) return false;
#ifdef ATOMCAST_HEADLESS
  // ReceiverList::select falls back to the first display if the ID is absent.
  // Never connect to that fallback on a board without a visible picker.
  const auto &id = tv.entries[tv.selected].id;
  return validTvId(id) && (savedId.empty() ? tv.count == 1 : id == savedId);
#else
  return true;
#endif
}

void discover() {
  std::string preferred = savedId;
#ifndef ATOMCAST_HEADLESS
  if (tv.count) preferred = tv.entries[tv.selected].id;
#endif
  queuedPress = false;
  cast.close("Scanning");
  tv.count = 0;
  display();
  int n = esp32cast::discover(tv, preferred);
  Serial.printf("Discovery %d services, %d displays\n", n, tv.count);
  const bool available = targetAvailable();
  cast.close(available ? "Select TV" : tv.count ? "Choose TV over USB" : "No TVs");
  retry = millis() + (available ? 500 : 10000);
  display();
}

bool selectTv(const char *id) {
  for (int i = 0; i < tv.count; ++i) {
    if (tv.entries[i].id != id) continue;
    if (!rememberTv(tv.entries[i].id)) return false;
    queuedPress = false;
    cast.close("Select TV");
    tv.selected = i;
    tv.centered = false;
    retry = millis() + 500;
    display();
    return true;
  }
  return false;
}

bool deviceCommand(const char *command) {
  if (!strcmp(command, "SCAN")) {
    if (!network || !WiFi.isConnected() || !idle()) return false;
    discover();
  } else if (!strncmp(command, "TV ", 3)) {
    if (!network || !WiFi.isConnected() || !idle() || !selectTv(command + 3)) return false;
#ifdef ATOMCAST_BLE
  } else if (!strcmp(command, "PAIR")) {
    if (!blePadPair()) return false;
#endif
  } else if (!strncmp(command, "OTA ", 4)) {
    if (!otaProvision(prefs, command + 4)) return false;
  } else if (strcmp(command, "INFO")) {
    return false;
  }
  return sendDeviceInfo(tv, savedId);
}

#if defined(ATOMCAST_HEADLESS) && !defined(ATOMCAST_DEVKIT)
// M5Unified maps BtnA to active-low GPIO41 on both AtomS3 and AtomS3 Lite.
constexpr int atomButton = 41;
#endif

bool boardClick() {
#if defined(ATOMCAST_DEVKIT)
  return false;
#elif defined(ATOMCAST_HEADLESS)
  static bool down = false, longPress = false;
  static uint32_t start = 0;
  const bool pressed = digitalRead(atomButton) == LOW;
  const uint32_t now = millis();
  if (pressed && !down) {
    down = true;
    longPress = false;
    start = now;
  }
  if (!down) return false;
  if (!longPress && now - start >= 2000) {
    longPress = true;
    blePadPair();
  }
  if (pressed) return false;
  down = false;
  return !longPress && now - start >= 30;
#else
  M5.update();
#ifdef ATOMCAST_BLE
  static bool pairingHold = false;
  if (M5.BtnA.isReleased()) pairingHold = false;
  if (!pairingHold && M5.BtnA.pressedFor(2000)) {
    pairingHold = true;
    blePadPair();
  }
#endif
  return M5.BtnA.wasClicked();
#endif
}

void setup() {
  Serial.begin(115200);
#ifndef ATOMCAST_HEADLESS
  M5.begin();
  padBegin();
#elif !defined(ATOMCAST_DEVKIT)
  pinMode(atomButton, INPUT_PULLUP);
#endif

  prefs.begin("atomcast");
  savedId = prefs.getString("castId", "").c_str();
  otaLoad(prefs);
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
#ifdef ATOMCAST_BLE
  // Wi-Fi/BLE radio coexistence requires modem sleep.
  WiFi.setSleep(true);
  blePadBegin();
#else
  WiFi.setSleep(false);
#endif
  loadSettings(prefs);
  if (customConfigured()) cast.setApplication(settings.appId);
#ifdef CAST_SHA256
  cast.setFingerprint(CAST_SHA256);
#else
  cast.allowUnverifiedPeer();
#endif
  cast.onMessage(controllerNamespace, controllerMessage);
  if (settings.ssid[0]) {
    WiFi.begin(settings.ssid, settings.password);
    cast.close("Wi-Fi...");
  } else
    cast.close("USB setup");
  display();
}

void loop() {
  const bool click = boardClick();
  static bool inLine = false;
  while (Serial.available()) {
    char c = Serial.read();
    if (!inLine && (c == 'v' || c == 'w')) {
      websocket = c == 'w';
      Serial.printf("Mode %s\n", websocket ? "WS" : "V2");
    } else {
      setupByte(prefs, c, deviceCommand);
      inLine = c != '\n';
    }
  }
  static uint32_t sent = 0, sample = 0, draw = 0, logAt = 0;
  static uint8_t previous = 0;
  uint32_t now = millis();
  if (now - sample >= 10) {
    sample = now;
#ifdef ATOMCAST_HEADLESS
    pad = blePadRead();
#else
    pad = padRead();
#endif
  }
  uint8_t pressed = pad.buttons & ~previous;
  previous = pad.buttons;
  static bool previousStop = false;
  const bool stop = pad.stop && !previousStop;
  previousStop = pad.stop;
#ifdef ATOMCAST_HEADLESS
  // The press that launches Cast must not also select a game on the first frame.
  static bool launchHeld = false;
  if (!(pad.buttons & 1)) launchHeld = false;
  if (!cast.playing() && (pressed & 1)) launchHeld = true;
#endif
  if (now - sent >= 18) {
    sent = now;
    Pad pad2{};
    Pad primary = pad;
#ifdef ATOMCAST_HEADLESS
    if (launchHeld) primary.buttons &= ~1;
#elif defined(ATOMCAST_BLE)
    pad2 = blePadRead();
#endif
    publishController(primary, pad2);
    if (websocket || !cast.playing()) publishPads(primary, pad2);
  }
  if (now - draw >= 150) {
    draw = now;
    display();
  }
  if (now - logAt >= 5000) {
    logAt = now;
    Serial.printf("t=%u wifi=%d pad=%d battery=%d heap=%u min=%u largest=%u stack=%u\n", now,
                  WiFi.status(), pad.connected, pad.batteryMv, ESP.getFreeHeap(),
                  ESP.getMinFreeHeap(), ESP.getMaxAllocHeap(),
                  uxTaskGetStackHighWaterMark(nullptr));
  }
  delay(1);
  if (!WiFi.isConnected()) {
    otaPoll(false, false);
    if (network) {
      queuedPress = false;
      cast.close("Wi-Fi lost");
      MDNS.end();
      network = false;
    }
    return;
  }
  if (!network) {
    network = true;
    static bool hosting = false;
    if (!hosting) hosting = startHost();
    if (!hosting) Serial.println("HTTP failed");
    Serial.printf("Wi-Fi %ums http://%s/receiver.html?cast=1\n", now,
                  WiFi.localIP().toString().c_str());
    MDNS.begin("atomcast");
    otaPoll(true, idle());
    if (cast.playing())
      retry = millis();
    else
      discover();
    return;
  }
  const bool menu = idle();
  otaPoll(true, menu);
  const bool available = targetAvailable();
  const bool launch = click || (pressed & 1);
  const bool rescan = (!tv.count || !savedId.empty()) && int32_t(now - retry) >= 0;
  if (menu && ((pressed & 2) || (!available && (launch || rescan)))) {
    discover();
    return;
  }
  if (!available) return;
#ifndef ATOMCAST_HEADLESS
  if (!menu) tv.centered = false;
  if (menu && tv.move(pad.lx, pad.ly)) {
    queuedPress = false;
    cast.close("Select TV");
    retry = now + 800;
    display();
    return;
  }
#endif
  if (menu && launch) {
    queuedPress = true;
    retry = now;
  }
  const esp32cast::Receiver &target = tv.entries[tv.selected];
  if (!cast.connected() && int32_t(now - retry) >= 0) {
    cast.close("Connecting");
    display();
    if (!cast.open(IPAddress(target.ip))) queuedPress = false;
    retry = millis() + 5000;
  }
  cast.poll();
  if (!cast.connected()) queuedPress = false;
  static bool chord = false;
  bool held = (pad.buttons & 3) == 3;
  if (cast.playing() && held && !chord) websocket = !websocket;
  chord = held;
#if defined(ATOMCAST_ONCE) && defined(ATOMCAST_BENCH_ID)
  // Optional integration test. Consume before acting, even when busy.
  static bool tested = false;
  if (!tested && cast.hasStatus()) {
    tested = true;
    if (prefs.getUInt("bench", 0) != ATOMCAST_ONCE &&
        prefs.putUInt("bench", ATOMCAST_ONCE) == sizeof(uint32_t) && customConfigured() &&
        target.id == ATOMCAST_BENCH_ID && cast.application().isEmpty() &&
        cast.sessionId().isEmpty()) {
      Serial.println("Cast idle boot test");
      cast.launch();
      return;
    }
  }
#endif
  if (cast.hasStatus() && (queuedPress || (cast.playing() && !menu && (click || stop)))) {
    queuedPress = false;
    if (cast.playing()) {
      cast.stop();
    } else {
#ifdef ATOMCAST_HEADLESS
      if (!rememberTv(target.id)) return;
#else
      rememberTv(target.id);
#endif
      cast.launch();
    }
    display();
  }
}
