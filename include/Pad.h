#pragma once

#include <stdint.h>

struct Pad {
  int16_t lx, ly, rx, ry;  // -1000..1000, positive right/down
  uint8_t buttons;         // pressed bits: L stick, R stick, L shoulder, R shoulder
  int batteryMv;
  bool connected;
};

void padBegin();
Pad padRead();
void padCalibrate();
