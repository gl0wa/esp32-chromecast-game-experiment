#include <ArduinoJson.h>
#include <ESP32Cast.h>
#include <ESPmDNS.h>
#include <M5Unified.h>
#include <Preferences.h>
#include <WiFi.h>

#include "Config.h"
#ifdef ATOMCAST_BLE
#include "BlePad.h"
#endif
#include "Controller.h"
#include "Host.h"
#include "Pad.h"
#include "Screen.h"

esp32cast::Sender cast;
Pad pad;
Preferences prefs;
esp32cast::ReceiverList tv;
bool network = false, websocket = false;
uint32_t retry = 0;
bool queuedPress = false;

void publishController(const Pad &pad2) {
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
  encodeController(json, pad, pad2, false);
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

void display();
void discover() {
  std::string preferred =
      tv.count ? tv.entries[tv.selected].id : prefs.getString("castId", "").c_str();
  queuedPress = false;
  cast.close("Scanning");
  tv.count = 0;
  display();
  int n = esp32cast::discover(tv, preferred);
  Serial.printf("Discovery %d services, %d displays\n", n, tv.count);
  for (int i = 0; i < tv.count; i++)
    Serial.printf("TV %c %s\n", i == tv.selected ? '*' : ' ', tv.entries[i].name.c_str());
  cast.close(tv.count ? "Select TV" : "No TVs");
  retry = millis() + (tv.count ? 500 : 10000);
  display();
}

void display() { drawScreen(cast, tv, pad, network); }

void setup() {
  Serial.begin(115200);
  M5.begin();
  padBegin();

  prefs.begin("atomcast");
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
  M5.update();
#ifdef ATOMCAST_BLE
  static bool pairingHold = false;
  if (M5.BtnA.isReleased()) pairingHold = false;
  if (!pairingHold && M5.BtnA.pressedFor(2000)) {
    pairingHold = true;
    blePadPair();
  }
#endif
  static bool inLine = false;
  while (Serial.available()) {
    char c = Serial.read();
    if (!inLine && (c == 'v' || c == 'w')) {
      websocket = c == 'w';
      Serial.printf("Mode %s\n", websocket ? "WS" : "V2");
    } else {
      setupByte(prefs, c);
      inLine = c != '\n' && c != '\r';
    }
  }
  static uint32_t sent = 0, sample = 0, draw = 0, logAt = 0;
  static uint8_t previous = 0;
  uint32_t now = millis();
  if (now - sample >= 10) {
    sample = now;
    pad = padRead();
  }
  uint8_t pressed = pad.buttons & ~previous;
  previous = pad.buttons;
  if (now - sent >= 18) {
    sent = now;
    Pad pad2{};
#ifdef ATOMCAST_BLE
    pad2 = blePadRead();
#endif
    publishController(pad2);
    if (websocket || !cast.playing()) publishPads(pad, pad2);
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
    if (network) {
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
    if (cast.playing())
      retry = millis();
    else
      discover();
    return;
  }
  const bool click = M5.BtnA.wasClicked();
  const bool menu = !cast.playing() && cast.status() != "Launching";
  if (menu && ((pressed & 2) || (!tv.count && (click || int32_t(now - retry) >= 0)))) {
    discover();
    return;
  }
  if (!tv.count) return;
  if (!menu) tv.centered = false;
  if (menu && tv.move(pad.lx, pad.ly)) {
    queuedPress = false;
    cast.close("Select TV");
    Serial.printf("TV selected %s\n", tv.entries[tv.selected].name.c_str());
    retry = now + 800;
    display();
    return;
  }
  if (menu && (click || (pressed & 1))) {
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
  if (cast.hasStatus() && (queuedPress || (cast.playing() && !menu && click))) {
    if (queuedPress && !target.id.empty() && prefs.getString("castId", "") != target.id.c_str())
      prefs.putString("castId", target.id.c_str());
    queuedPress = false;
    if (cast.playing())
      cast.stop();
    else
      cast.launch();
    display();
  }
}
