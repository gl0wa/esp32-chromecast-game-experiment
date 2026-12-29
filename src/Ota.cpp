#include "Ota.h"

#include <ArduinoOTA.h>
#include <Preferences.h>
#include <memory>

namespace {
constexpr char key[] = "otaPass";
std::unique_ptr<ArduinoOTAClass> server;
bool listening = false;

bool valid(const char *password) {
  return password && strlen(password) == 32 && strspn(password, "0123456789abcdefABCDEF") == 32;
}

void reportError(ota_error_t error) {
  switch (error) {
    case OTA_AUTH_ERROR: Serial.println("OTA authentication failed"); break;
    case OTA_BEGIN_ERROR: Serial.println("OTA could not start update"); break;
    case OTA_CONNECT_ERROR: Serial.println("OTA could not connect to uploader"); break;
    case OTA_RECEIVE_ERROR: Serial.println("OTA transfer interrupted"); break;
    case OTA_END_ERROR: Serial.println("OTA could not finalize image"); break;
  }
}

std::unique_ptr<ArduinoOTAClass> makeServer(const char *password) {
  if (!valid(password)) return nullptr;
  // ArduinoOTA retains the first password even after end(). Replace it on rotation.
  std::unique_ptr<ArduinoOTAClass> next(new (std::nothrow) ArduinoOTAClass);
  // setPassword allocates a String without reporting errors. Avoid setting it
  // under memory pressure when even WiFiUDP's 1460-byte buffer wouldn't fit.
  if (!next || ESP.getMaxAllocHeap() < 1460) {
    Serial.println("OTA setup failed: out of memory");
    return nullptr;
  }
  next->setPassword(password);
  next->setMdnsEnabled(false);  // Cast discovery owns MDNS.begin() and MDNS.end().
  next->setPort(3232);
  next->onStart([] { Serial.println("OTA update started"); });
  next->onEnd([] { Serial.println("OTA complete, restarting"); });
  next->onError(reportError);
  return next;
}
}  // namespace

void otaLoad(Preferences &prefs) {
  otaPoll(false, false);
  char password[33]{};
  if (prefs.isKey(key) && prefs.getString(key, password, sizeof password) == sizeof password)
    server = makeServer(password);
  else
    server.reset();
}

bool otaConfigured() { return server != nullptr; }

bool otaProvision(Preferences &prefs, const char *password) {
  auto next = makeServer(password);
  if (!next || prefs.putString(key, password) != 32) return false;
  otaPoll(false, false);
  server = std::move(next);
  return true;
}

void otaPoll(bool wifiConnected, bool idle) {
  if (!server) return;
  if (!wifiConnected || !idle) {
    if (listening) server->end();
    listening = false;
    return;
  }
  if (!listening) {
    server->begin();
    listening = true;
  }
  server->handle();
}
