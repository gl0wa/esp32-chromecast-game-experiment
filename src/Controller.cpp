#include "Controller.h"

#include <Arduino.h>

#include <atomic>

static std::atomic<int> score{0};
static std::atomic<int> view{-1};
static std::atomic<uint32_t> viewTime{0};

int gameView() {
  return millis() - viewTime.load() < 3000 ? view.load() : -1;
}

static uint32_t lastReport = 0;
int stars() { return score.load(); }
bool castLive() { return lastReport && millis() - lastReport < 3000; }

int encodePad(char *out, size_t size, const Pad &p) {
  return snprintf(out, size, "[%d,%d,%d,%d,%u,%d,%d]", p.lx, p.ly, p.rx, p.ry, p.buttons,
                  p.batteryMv, p.connected);
}

void feedback(const char *text, bool cast) {
  if (!strncmp(text, "score:", 6)) {
    score = constrain(atoi(text + 6), 0, 999999);
  } else if (!strncmp(text, "view:", 5)) {
    char *end;
    long id = strtol(text + 5, &end, 10);
    if (end != text + 5 && !*end && id >= 0 && id < 12) {
      view = id;
      viewTime = millis();
    }
  } else if (!strncmp(text, "stats:", 6)) {
    unsigned ms, packets, frames, gap;
    int rtt;
    if (sscanf(text + 6, "%u,%u,%u,%u,%d", &ms, &packets, &frames, &gap, &rtt) != 5) return;
    if (cast) lastReport = millis();
    Serial.printf(
        "TV %s t=%u ms=%u packets=%u frames=%u gap=%u rtt=%d score=%d heap=%u largest=%u\n",
        cast ? "V2" : "WS", millis(), ms, packets, frames, gap, rtt, stars(), ESP.getFreeHeap(),
        ESP.getMaxAllocHeap());
  }
}
