#include "Pad.h"

#include <M5Unified.h>

namespace {
#ifndef ATOMCAST_DEADZONE
#define ATOMCAST_DEADZONE 160
#endif
constexpr int deadzone = ATOMCAST_DEADZONE;
static_assert(deadzone >= 0 && deadzone < 1024, "Invalid stick dead zone");
int center[4] = {2048, 2048, 2048, 2048};

bool readBlock(uint8_t reg, uint8_t (&bytes)[4]) {
  return M5.In_I2C.readRegister(0x59, reg, bytes, sizeof(bytes), 400000);
}

int littleEndian(const uint8_t* bytes) { return bytes[0] | (bytes[1] << 8); }

bool readAxes(int (&raw)[4]) {
  uint8_t left[4], right[4];
  if (!readBlock(0x00, left) || !readBlock(0x20, right)) return false;
  raw[0] = littleEndian(left);
  raw[1] = littleEndian(left + 2);
  raw[2] = littleEndian(right);
  raw[3] = littleEndian(right + 2);
  for (int value : raw) {
    if (value > 4095) return false;
  }
  return true;
}

int16_t axis(int raw, int zero) {
  const int delta = raw - zero;
  if (delta > deadzone) return (delta - deadzone) * 1000 / (4095 - zero - deadzone);
  if (delta < -deadzone) return (delta + deadzone) * 1000 / (zero - deadzone);
  return 0;
}
}  // namespace

void padBegin() {
  // M5.begin() already started the AtomS3 internal bus.
  padCalibrate();
}

void padCalibrate() {
  int raw[4];
  if (!readAxes(raw)) return;
  for (int value : raw) {
    if (value < 1536 || value > 2560) return;
  }
  for (int i = 0; i < 4; ++i) center[i] = raw[i];
}

Pad padRead() {
  int raw[4];
  uint8_t keys[4], volts[4];
  if (!readAxes(raw) || !readBlock(0x70, keys) || !readBlock(0x60, volts)) return {};

  Pad pad{};
  pad.lx = axis(raw[0], center[0]);
  pad.ly = axis(raw[1], center[1]);
  pad.rx = axis(raw[2], center[2]);
  pad.ry = axis(raw[3], center[3]);
  // Active-low, shoulders first in the STM32 register map.
  constexpr uint8_t bits[] = {2, 3, 0, 1};
  for (int i = 0; i < 4; ++i) {
    if (keys[i] > 1) return {};
    if (!keys[i]) pad.buttons |= 1u << bits[i];
  }
  const int a = littleEndian(volts);
  const int b = littleEndian(volts + 2);
  pad.batteryMv = a > b ? a : b;
  pad.connected = true;
  return pad;
}
