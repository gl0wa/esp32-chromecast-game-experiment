#include "DeviceInfo.h"

#include <ArduinoJson.h>
#include <WiFi.h>

#ifdef ATOMCAST_BLE
#include "BlePad.h"
#endif
#include "Ota.h"

namespace {
#if defined(ATOMCAST_DEVKIT)
constexpr auto profile = "devkit";
#elif defined(ATOMCAST_HEADLESS)
constexpr auto profile = "headless";
#elif defined(ATOMCAST_BLE)
constexpr auto profile = "atoms3-ble";
#else
constexpr auto profile = "atoms3";
#endif

// Each of the 20 discovery slots gets at most 164 bytes of JSON string
// contents. Never shorten an ID. Leave room for escaped quotes and slashes.
std::string displayName(const esp32cast::Receiver &entry) {
  size_t end = std::min(entry.name.size(), (164 - entry.id.size()) / 2);
  while (end && end < entry.name.size() && (entry.name[end] & 0xc0) == 0x80) --end;
  std::string name = entry.name.substr(0, end);
  for (auto &c : name)
    if (uint8_t(c) < 32) c = ' ';
  return name;
}
}  // namespace

// Match the installer's line-safe ID alphabet. An ID is never an IP fallback.
bool validTvId(const std::string &id) {
  return !id.empty() && id.size() <= 128 &&
         id.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._:-") ==
             std::string::npos;
}

bool sendDeviceInfo(const esp32cast::ReceiverList &tv, const std::string &selected) {
  DynamicJsonDocument doc(JSON_OBJECT_SIZE(7) + 16 + JSON_ARRAY_SIZE(tv.count) +
                          tv.count * (JSON_OBJECT_SIZE(2) + 83));
  doc["profile"] = profile;
  doc["ip"] = WiFi.localIP().toString();
#ifdef ATOMCAST_BLE
  doc["paired"] = blePadRead().connected;
  doc["pairing"] = blePadPairing();
#else
  doc["paired"] = false;
  doc["pairing"] = false;
#endif
  doc["ota"] = otaConfigured();
  doc["selected"] = validTvId(selected) ? selected.c_str() : "";
  auto list = doc.createNestedArray("tvs");
  for (int i = 0; i < tv.count; ++i) {
    const auto &entry = tv.entries[i];
    if (!validTvId(entry.id)) continue;
    auto item = list.createNestedObject();
    item["id"] = entry.id.c_str();
    item["name"] = displayName(entry);
  }

  // One USB write keeps BLE and HTTP logs out of the middle of the reply.
  String line = "ATOMCAST INFO ";
  const size_t size = line.length() + measureJson(doc) + 1;
  if (doc.overflowed() || size > 4096 || !line.reserve(size)) return false;
  serializeJson(doc, line);
  line += '\n';
  if (line.length() != size) return false;
  Serial.print(line);
  return true;
}
