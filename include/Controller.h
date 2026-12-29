#pragma once
#include <stddef.h>

#include "Pad.h"

constexpr const char *controllerNamespace = "urn:x-cast:org.atomcast.controller";
using ControllerFrame = char[128];
size_t encodeController(ControllerFrame &out, const Pad &pad, const Pad &pad2, bool websocket);
void feedback(const char *text, bool cast);
int stars();
bool castLive();
int gameView();
