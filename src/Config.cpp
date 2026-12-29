#include "Config.h"

#include <ArduinoJson.h>
#include <WiFi.h>

Settings settings{};

static bool validId(const char *id) {
  return strlen(id) == 8 && strspn(id, "0123456789abcdefABCDEF") == 8;
}

bool customConfigured() { return validId(settings.appId); }

static bool valid(const Settings &s) {
  return s.ssid[0] && (!s.password[0] || strlen(s.password) >= 8) &&
         (!s.appId[0] || validId(s.appId));
}

void loadSettings(Preferences &prefs) {
  Settings stored{};
  if (prefs.getBytesLength("setup") == sizeof stored &&
      prefs.getBytes("setup", &stored, sizeof stored) == sizeof stored && !stored.ssid[32] &&
      !stored.password[63] && !stored.appId[8] && valid(stored)) {
    settings = stored;
    return;
  }
#if defined(WIFI_NAME) && defined(WIFI_PASSWORD) && defined(CUSTOM_APP_ID)
  Settings defaults{WIFI_NAME, WIFI_PASSWORD, CUSTOM_APP_ID};
  if (valid(defaults)) settings = defaults;
#endif
}

template <size_t N>
static bool copyText(char (&out)[N], JsonVariantConst field) {
  if (!field.is<const char *>()) return false;
  JsonString value = field.as<JsonString>();
  if (value.size() >= N || value.size() != strlen(value.c_str())) return false;
  memcpy(out, value.c_str(), value.size() + 1);
  return true;
}

static bool save(Preferences &prefs, char *payload) {
  StaticJsonDocument<512> doc;
  if (deserializeJson(doc, payload)) return false;
  Settings s{};
  if (!copyText(s.ssid, doc["ssid"]) || !copyText(s.password, doc["password"]) ||
      !copyText(s.appId, doc["appId"]) || !valid(s))
    return false;
  return prefs.putBytes("setup", &s, sizeof s) == sizeof s;
}

// A physical USB connection is required. Never log the incoming line.
void setupByte(Preferences &prefs, char c, bool (*deviceCommand)(const char *)) {
  static char line[768];
  static size_t used = 0;
  static bool overflow = false;
  static uint32_t handshake = 0;
  if (c != '\n') {
    if (!c || used >= sizeof(line) - 1)
      overflow = true;
    else
      line[used++] = c;
    return;
  }
  // Accept CRLF, but never silently remove a byte inside a TV ID or secret.
  if (used && line[used - 1] == '\r') --used;
  line[used] = 0;
  if (strchr(line, '\r')) overflow = true;
  if (!overflow && !strcmp(line, "ATOMCAST?")) {
    handshake = millis();
    Serial.printf("ATOMCAST READY %s\n", WiFi.localIP().toString().c_str());
  } else if (used || overflow) {
    const bool authorized = handshake && millis() - handshake < 60000;
    handshake = 0;
    char *command = line + 9;
    const bool allowed = !overflow && !strncmp(line, "ATOMCAST ", 9) &&
                         (authorized || !strcmp(command, "INFO"));
    const bool wifi = allowed && command[strspn(command, " \t")] == '{';
    if (!allowed || !(wifi ? save(prefs, command) : deviceCommand(command))) {
      Serial.println("ATOMCAST ERROR");
    } else if (wifi) {
      Serial.println("ATOMCAST SAVED");
      Serial.flush();
      delay(350);
      ESP.restart();
    }
  }
  memset(line, 0, sizeof line);
  used = 0;
  overflow = false;
}
