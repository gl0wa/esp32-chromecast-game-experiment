#include "Screen.h"

#include <M5Unified.h>

#include "Config.h"
#ifdef ATOMCAST_BLE
#include "BlePad.h"
#endif
#include "Controller.h"
#include "Host.h"

namespace {
// One 8 KiB indexed framebuffer, with colours shared by all screens.
M5Canvas lcd(&M5.Display);
constexpr int navy = 0, panel = 1, cloud = 2, muted = 3, mint = 4, sky = 5, gold = 6, coral = 7,
              lilac = 8, pink = 9, green = 10, blue = 11;
constexpr uint32_t colors[] = {0x101C36, 0x233B60, 0xFFFAED, 0xB0C7E0, 0x5DE5CA, 0x78D8FF,
                               0xFFD355, 0xFF765F, 0xBBA4FF, 0xFF9CB7, 0xAFE476, 0x4371AD};

bool initScreen() {
  lcd.setPsram(false);
  lcd.setColorDepth(4);
  if (!lcd.createSprite(128, 128) || !lcd.createPalette(colors, 12)) return false;
  lcd.setTextDatum(middle_center);
  lcd.setTextWrap(false);
  return true;
}

// Fit by pixel width, keeping both ends of a TV name (often numbered).
void label(const char* text, int x, int y, int color, int width = 122, bool large = false) {
  lcd.setTextColor(color);
  if (large)
    lcd.setFont(&fonts::Font2);
  else
    lcd.setFont(&fonts::Font0);
  if (lcd.textWidth(text) > width) lcd.setFont(&fonts::Font0);
  if (lcd.textWidth(text) <= width) {
    lcd.drawString(text, x, y);
    return;
  }
  String shortened(text);
  int split = shortened.length() / 2;
  while (split > 0 && (shortened[split] & 0xc0) == 0x80) --split;
  int end = split;
  while (lcd.textWidth(shortened.c_str()) > width - 12) {
    if (split > 0) {
      do {
        --split;
      } while (split > 0 && (shortened[split] & 0xc0) == 0x80);
    }
    if (end < (int)shortened.length()) {
      do {
        ++end;
      } while (end < (int)shortened.length() && (shortened[end] & 0xc0) == 0x80);
    }
    shortened.remove(split, end - split);
    end = split;
  }
  shortened = shortened.substring(0, split) + ".." + shortened.substring(split);
  lcd.drawString(shortened.c_str(), x, y);
}

void television(int x, int y, int c) {
  lcd.drawRoundRect(x, y, 16, 11, 2, c);
  lcd.fillRect(x + 6, y + 11, 4, 2, c);
  lcd.drawFastHLine(x + 3, y + 13, 10, c);
}

void header(bool online, const Pad& pad) {
  // Cast waves and wordmark.
  lcd.drawRoundRect(5, 4, 16, 11, 2, mint);
  lcd.fillRect(4, 8, 10, 8, navy);
  lcd.fillCircle(6, 14, 1, mint);
  lcd.drawArc(6, 14, 5, 4, 270, 360, mint);
  lcd.drawArc(6, 14, 8, 7, 270, 360, mint);
  label("ATOMCAST", 50, 10, cloud);
#ifdef ATOMCAST_BLE
  if (blePadRead().connected) {
    lcd.fillRoundRect(3, 3, 20, 14, 3, mint);
    label("P2", 13, 10, navy);
  }
#endif
  if (pad.batteryMv > 2500 && pad.batteryMv < 5000) {
    char v[8];
    snprintf(v, sizeof v, "%d.%02dV", pad.batteryMv / 1000, pad.batteryMv % 1000 / 10);
    label(v, 93, 10, muted);
  }
  int bars = online ? constrain((WiFi.RSSI() + 95) / 10, 1, 4) : 0;
  for (int i = 0; i < 4; i++)
    lcd.fillRect(111 + i * 4, 12 - i * 3, 3, 3 + i * 3, i < bars ? mint : panel);
}

void action(const char* title, int color = mint) {
  lcd.fillRoundRect(4, 91, 120, 21, 6, color);
  label(title, 64, 101, navy, 114, true);
}

void selection(const esp32cast::ReceiverList& tv, const String& state) {
  char pos[10];
  snprintf(pos, sizeof pos, "%d / %d", tv.selected + 1, tv.count);
  label(state == "Replace?" ? "TV IN USE" : "R3: scan", 32, 27, state == "Replace?" ? coral : mint);
  label(pos, 99, 27, muted);
  const int first = std::max(0, std::min(tv.selected - 1, tv.count - 3));
  int y = 36;
  for (int i = first; i < tv.count && i < first + 3; i++) {
    bool active = i == tv.selected;
    int h = active ? 22 : 14;
    const char* name = tv.entries[i].name.c_str();
    if (active) {
      lcd.fillRoundRect(3, y, 122, h, 5, sky);
      if (lcd.textWidth(name, &fonts::Font2) <= 94) {
        television(8, y + 4, navy);
        label(name, 75, y + h / 2, navy, 94, true);
      } else {
        label(name, 64, y + h / 2, navy, 116, true);
      }
    } else {
      lcd.fillCircle(10, y + 7, 2, blue);
      label(name, 70, y + h / 2, muted, 108);
    }
    y += h + 1;
  }
  if (state == "Replace?")
    action("Press to replace", coral);
  else if (state == "Ready" || state == "Select TV")
    action(customConfigured() ? "Press to play" : "Test receiver");
  else if (state == "Launching")
    action("Launching...", gold);
  else if (state == "Connecting" || state == "Get status")
    action("Connecting...", sky);
  else
    action(state.c_str(), gold);
}

void star(int x, int y) {
  const int8_t pts[][2] = {{0, -13}, {4, -5}, {13, -4},  {7, 3},   {8, 12}, {0, 8},
                           {-8, 12}, {-7, 3}, {-13, -4}, {-4, -5}, {0, -13}};
  for (int i = 0; i < 10; i++)
    lcd.fillTriangle(x, y, x + pts[i][0], y + pts[i][1], x + pts[i + 1][0], y + pts[i + 1][1],
                     gold);
  lcd.fillCircle(x - 3, y - 2, 2, cloud);
}

// Small, high-contrast silhouettes match the six pictures on the TV.
void icon(int game) {
  switch (game) {
    case 0:
      lcd.fillTriangle(36, 54, 92, 37, 77, 64, cloud);
      lcd.fillTriangle(50, 69, 55, 56, 92, 37, blue);
      lcd.fillTriangle(55, 56, 77, 64, 92, 37, coral);
      break;
    case 1:
      lcd.fillTriangle(39, 42, 39, 65, 57, 54, gold);
      lcd.fillEllipse(68, 53, 20, 13, coral);
      lcd.fillCircle(76, 51, 5, cloud);
      lcd.fillCircle(77, 51, 2, navy);
      lcd.drawCircle(93, 41, 3, cloud);
      break;
    case 2:
      lcd.fillRect(62, 51, 4, 19, navy);
      lcd.fillEllipse(72, 63, 8, 4, navy);
      for (int i : {-1, 1}) {
        lcd.fillCircle(64 + i * 9, 48, 7, pink);
        lcd.fillCircle(64, 48 + i * 9, 7, pink);
      }
      lcd.fillCircle(64, 48, 7, gold);
      break;
    case 3:
      lcd.fillRoundRect(45, 53, 18, 14, 2, coral);
      lcd.fillRoundRect(65, 53, 18, 14, 2, blue);
      lcd.fillRoundRect(55, 37, 18, 14, 2, mint);
      break;
    case 4:
      lcd.fillCircle(64, 49, 14, navy);
      lcd.fillCircle(64, 49, 10, sky);
      lcd.fillRoundRect(42, 51, 44, 11, 4, gold);
      for (int x : {51, 77}) {
        lcd.fillCircle(x, 62, 7, navy);
        lcd.fillCircle(x, 62, 3, cloud);
      }
      break;
    case 5:
      lcd.fillRoundRect(44, 49, 40, 18, 3, coral);
      lcd.fillRect(44, 56, 40, 4, cloud);
      lcd.fillRoundRect(42, 46, 44, 8, 4, cloud);
      lcd.fillCircle(64, 41, 6, coral);
      lcd.fillEllipse(68, 35, 5, 2, green);
      lcd.fillRoundRect(40, 66, 48, 3, 1, navy);
      for (int x : {48, 56, 64, 72, 80}) lcd.fillCircle(x, 52, 3, cloud);
      break;
    case 6:
      // 3D rainbow ring over sunlit hills with a toy glider.
      lcd.drawEllipse(64, 50, 22, 16, gold);
      lcd.drawEllipse(64, 50, 19, 13, coral);
      lcd.fillEllipse(48, 63, 18, 9, green);
      lcd.fillEllipse(80, 63, 18, 9, mint);
      lcd.fillTriangle(44, 49, 86, 40, 64, 57, cloud);
      lcd.fillTriangle(58, 53, 86, 40, 64, 57, sky);
      break;
    case 7:
      lcd.fillEllipse(64, 64, 31, 7, coral);
      lcd.fillCircle(64, 48, 16, sky);
      lcd.drawCircle(64, 48, 16, navy);
      lcd.drawEllipse(64, 49, 15, 7, mint);
      lcd.fillCircle(59, 42, 4, cloud);
      break;
  }
}

void play(const Pad& pad, const String& state) {
  static const char* names[] = {"Little Airplane", "Reef Rescue", "Magic Garden",
                                "Tiny Builders",   "Moon Buggy",  "Cake Shop",
                                "Sky Valley 3D", "Marble Run"};
  static const int tint[] = {sky, mint, green, gold, lilac, pink, sky, mint};
  int view = gameView();
  constexpr int count = sizeof names / sizeof names[0];
  int game = view % count;
  bool menu = view >= 0 && view < count;
  int accent = view < 0 ? mint : tint[game];
  if (menu) {
    lcd.fillRoundRect(4, 21, 120, 66, 9, accent);
    icon(game);
    label(names[game], 64, 77, navy, 114, true);
  } else {
    label(view < 0 ? (customConfigured() ? "Playroom" : "Cast test") : names[game], 64, 30, accent,
          122, true);
    lcd.fillRoundRect(4, 42, 120, 43, 9, panel);
    star(24, 62);
    char points[10];
    snprintf(points, sizeof points, "%d", stars());
    lcd.setFont(&fonts::Font4);
    if (lcd.textWidth(points) > 80) lcd.setFont(&fonts::Font2);
    lcd.setTextColor(cloud);
    lcd.drawString(points, 80, 63);
  }
  if (state == "Stopping")
    action("Stopping...", gold);
  else if (!pad.connected)
    action("No controller", coral);
  else if (view < 0)
    action(customConfigured() ? "Waiting for TV" : "Connected", sky);
  else if (menu)
    action("L3 to play", cloud);
  else
    action("Hold L3: menu", accent);
  label("Press to stop", 46, 120, muted);
  label(hasController() ? "WS" : castLive() ? "V2" : "--", 111, 120, mint);
}
}  // namespace

void drawScreen(const esp32cast::Sender& cast, const esp32cast::ReceiverList& tv, const Pad& pad,
                bool network) {
  static const bool ready = initScreen();
  if (!ready) {
    M5.Display.setCursor(0, 0);
    M5.Display.print("Display memory low");
    return;
  }
  const auto& state = cast.status();
  lcd.fillScreen(navy);
  header(network, pad);
  if (!network || !tv.count) {
    lcd.fillRoundRect(4, 23, 120, 62, 9, panel);
    television(56, 32, sky);
    label(state == "Wi-Fi..." ? "Connecting" : state.c_str(), 64, 65, cloud, 112, true);
    if (!settings.ssid[0])
      action("USB installer", gold);
    else if (state == "No TVs")
      action("Press to scan", gold);
    else if (!network)
      action(state == "Wi-Fi lost" ? "Retrying..." : "Wi-Fi", sky);
    else
      action("Finding TVs", mint);
  } else if (cast.playing()) {
    play(pad, state);
  } else {
    selection(tv, state);
  }
  if (!cast.playing() && network) label(WiFi.localIP().toString().c_str(), 64, 120, muted);
#ifdef ATOMCAST_BLE
  if (const char* status = blePadStatus()) {
    lcd.fillRect(0, 114, 128, 14, navy);
    label(status, 64, 120, gold);
  }
#endif
  lcd.pushSprite(0, 0);
}
