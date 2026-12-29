#pragma once

#include <ReceiverList.h>

bool validTvId(const std::string &id);
bool sendDeviceInfo(const esp32cast::ReceiverList &tv, const std::string &selected);
