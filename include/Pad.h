#pragma once

#include <stdint.h>

struct Pad {
  int16_t lx, ly, rx, ry;  // -1000..1000, positive right/down
  uint8_t buttons;         // pressed bits: L stick, R stick, L shoulder, R shoulder
  int batteryMv;
  bool connected;
  bool stop;  // Local Cast action only. Never included in the controller frame.

  void setGamepadButtons(bool a, bool b, bool l3, bool r3, bool lb, bool rb) {
#ifdef ATOMCAST_HEADLESS
    // Keep diagnostics on R3. B stops the Cast session without toggling them.
    stop = b;
#else
    r3 |= b;
#endif
    buttons = (a || l3) | (r3 << 1) | (lb << 2) | (rb << 3);
  }
};

void padBegin();
Pad padRead();
void padCalibrate();
