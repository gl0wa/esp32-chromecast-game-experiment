#pragma once
#include <Arduino.h>
#include <Preferences.h>

#if !defined(ATOMCAST_PUBLIC) && __has_include("local.h")
#include "local.h"
#endif

struct Settings {
  char ssid[33];
  char password[64];
  char appId[9];
};
extern Settings settings;
void loadSettings(Preferences &prefs);
void setupByte(Preferences &prefs, char c, bool (*deviceCommand)(const char *));
bool customConfigured();
