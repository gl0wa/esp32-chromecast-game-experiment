#include <ArduinoJson.h>
#include <ESP32Cast.h>
#include <ESPmDNS.h>
#include <M5Unified.h>
#include <Preferences.h>
#include <WiFi.h>

#include "Config.h"
#include "Controller.h"
#include "Host.h"
#include "Pad.h"

esp32cast::Sender cast;
Pad pad;
Preferences prefs;
esp32cast::ReceiverList tv;
bool network = false, websocket = false;
uint32_t retry = 0;
bool queuedPress = false;

void publishController() {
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
  char snapshot[96], json[128];
  encodePad(snapshot, sizeof snapshot, pad);
  snprintf(json, sizeof json, R"({"pad":%s})", snapshot);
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

void display() {
  auto &d = M5.Display;
  d.startWrite();
  d.fillScreen(0x10E5);
  d.setTextWrap(false);
  d.setTextSize(1);
  d.setTextColor(0x4FFB);
  d.setCursor(4, 4);
  d.print("ATOMCAST");
  if (network && tv.count) {
    d.setCursor(88, 4);
    d.printf("%d/%d", tv.selected + 1, tv.count);
  }
  if (!network || !tv.count) {
    d.setTextSize(2);
    d.setCursor(4, 38);
    d.print(cast.status());
    d.setTextSize(1);
    d.setCursor(4, 76);
    if (!settings.ssid[0])
      d.print("Open web installer");
    else if (cast.status() == "No TVs")
      d.print("Press to rescan");
  } else if (cast.playing()) {
    d.setCursor(4, 22);
    d.printf("%.20s", tv.entries[tv.selected].name.c_str());
    d.setTextColor(TFT_WHITE);
    d.setTextSize(2);
    d.setCursor(4, 43);
    d.printf("Stars %d", stars());
    d.setTextSize(1);
    d.setCursor(4, 71);
    d.printf("%s  %s", cast.status().c_str(), hasController() ? "WS" : castLive() ? "V2" : "--");
    d.setCursor(4, 86);
    d.print(pad.connected ? "Pad" : "No pad");
    if (pad.batteryMv > 2500) d.printf(" %dmV", pad.batteryMv);
    d.setCursor(4, 104);
    d.print("Display: stop");
  } else {
    int first = std::max(0, std::min(tv.selected - 1, tv.count - 4));
    for (int i = first; i < tv.count && i < first + 4; i++) {
      int y = 17 + (i - first) * 15;
      bool active = i == tv.selected;
      if (active) d.fillRoundRect(2, y, 124, 14, 3, 0x4FFB);
      d.setTextColor(active ? 0x10E5 : TFT_WHITE);
      d.setCursor(5, y + 3);
      d.printf("%c%.18s", active ? '>' : ' ', tv.entries[i].name.c_str());
    }
    d.setTextColor(0x4FFB);
    d.setCursor(4, 80);
    d.printf("%.19s", cast.status().c_str());
    d.setTextColor(TFT_WHITE);
    d.setCursor(4, 93);
    d.print(cast.status() == "Replace?" ? "Press to confirm"
            : customConfigured()        ? "Press: Airplane"
                                        : "Press: Baseline");
    d.setCursor(4, 104);
    d.print("L3: play  R3: scan");
  }
  d.setTextSize(1);
  d.setTextColor(0xBE18);
  d.setCursor(4, 117);
  d.print(WiFi.localIP());
  d.endWrite();
}
void setup() {
  Serial.begin(115200);
  M5.begin();
  padBegin();

  prefs.begin("atomcast");
  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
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
    publishController();
    if (websocket || !cast.playing()) publishPad(pad);
  }
  if (now - draw > 400) {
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
