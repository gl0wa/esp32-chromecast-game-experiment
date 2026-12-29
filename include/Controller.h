#pragma once
#include <stddef.h>

#include "Pad.h"

constexpr const char *controllerNamespace = "urn:x-cast:org.atomcast.controller";
int encodePad(char *out, size_t size, const Pad &p);
void feedback(const char *text, bool cast);
int stars();
bool castLive();
int gameView();
