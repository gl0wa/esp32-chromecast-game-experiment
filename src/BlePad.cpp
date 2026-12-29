#ifdef ATOMCAST_BLE
#include "BlePad.h"

#include <Arduino.h>
#include <NimBLEDevice.h>
#include <Preferences.h>
#include <XboxControllerNotificationParser.h>

#include <atomic>

namespace {
const NimBLEUUID hidService(uint16_t(0x1812)), hidReport(uint16_t(0x2a4d));
constexpr uint32_t pairWindow = 30000;
std::atomic<uint32_t> pairUntil{0};
enum class State { Idle, Pairing, Connecting, Reconnecting, Playing, Failed };
std::atomic<State> state{State::Idle};

portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
Pad latest{};

void store(const Pad &p) {
  portENTER_CRITICAL(&mux);
  latest = p;
  portEXIT_CRITICAL(&mux);
}

class ClientCallbacks : public NimBLEClientCallbacks {
  void onDisconnect(NimBLEClient *, int) override { store({}); }
} callbacks;

int16_t axis(int raw) {
  constexpr int dead = 4096;
  int delta = raw - 32768;
  if (delta > dead) return (delta - dead) * 1000 / (32767 - dead);
  if (delta < -dead) return (delta + dead) * 1000 / (32768 - dead);
  return 0;
}

void report(NimBLERemoteCharacteristic *, uint8_t *bytes, size_t size, bool) {
  XboxControllerNotificationParser xbox;
  if (size != xbox.expectedDataLen || xbox.update(bytes, size)) return;
  Pad p{};
  p.connected = true;
  p.lx = xbox.btnDirLeft ? -1000 : xbox.btnDirRight ? 1000 : axis(xbox.joyLHori);
  p.ly = xbox.btnDirUp ? -1000 : xbox.btnDirDown ? 1000 : axis(xbox.joyLVert);
  p.rx = axis(xbox.joyRHori);
  p.ry = axis(xbox.joyRVert);
  p.buttons = (xbox.btnLS || xbox.btnA) | ((xbox.btnRS || xbox.btnB) << 1) |
              (xbox.btnLB << 2) | (xbox.btnRB << 3);
  store(p);
}

bool pairingOpen() {
  uint32_t end = pairUntil.load();
  if (!end) return false;
  if (int32_t(end - millis()) > 0) return true;
  pairUntil.compare_exchange_strong(end, 0);
  return false;
}

Pad snapshot() {
  portENTER_CRITICAL(&mux);
  Pad p = latest;
  portEXIT_CRITICAL(&mux);
  return p;
}

// Xbox Series X|S gamepad appearance and Microsoft pairing advertisement.
// Only consider controllers that are themselves in pairing mode.
NimBLEAddress findPairingPad() {
  auto scan = NimBLEDevice::getScan();
  scan->setActiveScan(true);
  scan->setMaxResults(24);
  scan->setInterval(100);
  scan->setWindow(40);
  NimBLEAddress found{};
  for (auto device : scan->getResults(1200)) {
    if (device->isConnectable() && device->getAppearance() == 0x03c4 &&
        device->isAdvertisingService(hidService) &&
        device->getManufacturerData() == std::string("\x06\x00\x03\x00\x80", 5)) {
      found = device->getAddress();
      break;
    }
  }
  scan->clearResults();
  return found;
}

bool secure(NimBLEClient &client, const NimBLEAddress &address, bool pairing) {
  // Start security once. secureConnection() would retry with fresh pairing
  // automatically on a missing key, which requires a new local hold here.
  if (pairing ? !pairingOpen() : !NimBLEDevice::isBonded(address)) return false;
  if (!NimBLEDevice::startSecurity(client.getConnHandle())) return false;
  uint32_t started = millis();
  while (client.isConnected() && millis() - started < 8000) {
    auto info = client.getConnInfo();
    if (info.isEncrypted() && info.isBonded() && NimBLEDevice::isBonded(address))
      return info.getIdAddress() == address;
    delay(25);
  }
  return false;
}

bool subscribe(NimBLEClient &client) {
  auto hid = client.getService(hidService);
  if (!hid) return false;
  bool subscribed = false;
  for (auto c : hid->getCharacteristics(true)) {
    if (c->getUUID() != hidReport || !c->canNotify()) continue;
    if (c->canRead()) c->readValue();
    if (c->subscribe(true, report, true)) subscribed = true;
  }
  if (!subscribed) return false;
  uint32_t started = millis();
  while (client.isConnected() && millis() - started < 10000) {
    if (snapshot().connected) return true;
    delay(25);
  }
  return false;
}

// All blocking radio operations run off the game/Cast loop. Keep only the
// validated peer's address here. NimBLE owns the bond and its keys in NVS.
void worker(void *) {
  Preferences saved;
  auto client = NimBLEDevice::createClient();
  if (!client || !saved.begin("atomcast-ble")) {
    state = State::Failed;
    vTaskDelete(nullptr);
    return;
  }
  client->setClientCallbacks(&callbacks, false);
  client->setConnectRetries(0);
  client->setConnectTimeout(2000);
  client->setConnectionParams(8, 16, 0, 150, 160, 48);
  ble_addr_t peer{};
  if (saved.getBytesLength("peer") == sizeof peer) saved.getBytes("peer", &peer, sizeof peer);
  NimBLEAddress known(peer);
  for (;;) {
    const bool pairing = pairingOpen();
    NimBLEAddress address = known;
    if (pairing) {
      state = State::Pairing;
      address = findPairingPad();
      if (address.isNull() || !pairingOpen()) {
        delay(50);
        continue;
      }
      if (NimBLEDevice::isBonded(address) && !NimBLEDevice::deleteBond(address)) continue;
      state = State::Connecting;
    } else if (known.isNull() || !NimBLEDevice::isBonded(known)) {
      state = State::Idle;
      delay(100);
      continue;
    } else {
      state = State::Reconnecting;
    }

    // Xbox has no keyboard or PIN. Use Just Works with Secure Connections
    // enabled. Only offer to create a bond during local pairing.
    NimBLEDevice::setSecurityAuth(pairing, false, true);
    if (client->connect(address) && secure(*client, address, pairing) && subscribe(*client)) {
      if (pairing && known != address) {
        if (saved.putBytes("peer", address.getBase(), sizeof peer) == sizeof peer) {
          if (!known.isNull()) NimBLEDevice::deleteBond(known);
          known = address;
        }
      }
      state = State::Playing;
      pairUntil = 0;
      Serial.println("BLE P2 connected");
      while (client->isConnected()) delay(100);
      Serial.println("BLE P2 disconnected");
    }
    if (client->isConnected()) client->disconnect();
    store({});
    state = pairingOpen() ? State::Pairing : State::Reconnecting;
    for (int i = 0; i < 40 && !pairingOpen(); ++i) delay(100);
  }
}
}  // namespace

void blePadBegin() {
  if (!NimBLEDevice::init("AtomCast")) {
    state = State::Failed;
    return;
  }
  if (xTaskCreate(worker, "ble-pad", 6144, nullptr, 1, nullptr) != pdPASS) state = State::Failed;
}

void blePadPair() {
  if (state == State::Idle || state == State::Reconnecting) pairUntil = millis() + pairWindow;
}

Pad blePadRead() { return state == State::Playing ? snapshot() : Pad{}; }

const char *blePadStatus() {
  switch (state.load()) {
    case State::Pairing: return "P2: Pair Xbox now";
    case State::Connecting: return "P2: Move Xbox stick";
    case State::Failed: return "BLE unavailable";
    case State::Playing: return nullptr;
    default: break;
  }
  // Alternate with the IP/stop hint.
  if (pairingOpen()) return "P2: Pair Xbox now";
  if (millis() % 6000 >= 2500) return nullptr;
  return state == State::Reconnecting ? "P2: Reconnecting" : "Hold 2s: Pair Xbox";
}
#endif
