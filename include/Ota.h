#pragma once

class Preferences;

void otaLoad(Preferences &prefs);
bool otaConfigured();
bool otaProvision(Preferences &prefs, const char *password);

// Call on every loop, including while disconnected or busy, to close the listener.
void otaPoll(bool wifiConnected, bool idle);
