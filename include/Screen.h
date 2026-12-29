#pragma once

#include <ESP32Cast.h>

#include "Pad.h"

void drawScreen(const esp32cast::Sender& cast, const esp32cast::ReceiverList& tv, const Pad& pad,
                bool network);
