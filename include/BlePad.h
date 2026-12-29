#pragma once

#include "Pad.h"

void blePadBegin();
bool blePadPair();
bool blePadPairing();
Pad blePadRead();
const char *blePadStatus();
