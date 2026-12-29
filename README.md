# AtomCast

[**Install AtomCast from your browser**](https://gl0wa.github.io/esp32-chromecast-game-experiment/) · [ESP32 Cast sender library](https://github.com/gl0wa/esp32-cast)

AtomCast turns an ESP32-S3 into a game console for a Cast TV. The board
launches a Web Receiver, serves eight games from flash and exchanges input
and scores with the TV over Cast V2. The TV renders the games with Canvas 2D.
GitHub Pages hosts the installer. Once configured, you can close the browser
and play without a computer. Google Cast still needs internet access.

## Choose a board and controller

Match the installer choice to your hardware. All four images require 8 MB
of flash. The last two run without a display or joystick base. Bluetooth
Low Energy (BLE) support is experimental.

| Installer choice | Hardware | Player 1 | Player 2 | PlatformIO |
| --- | --- | --- | --- | --- |
| Wired solo | AtomS3 with display + original Atom JoyStick | JoyStick | — | `public` |
| BLE co-op | AtomS3 with display + original Atom JoyStick | JoyStick | Optional BLE gamepad in Reef Rescue | `ble` |
| AtomS3 Lite / AtomS3 headless | AtomS3 Lite or AtomS3 without the base | BLE gamepad | — | `headless` |
| DevKit headless | Espressif ESP32-S3-DevKitC-1 N8, native USB | BLE gamepad | — | `devkit` |

The original **Atom JoyStick** is a carrier that needs an AtomS3 module
for AtomCast. The original **Atom Lite** uses an ESP32 and cannot run
these ESP32-S3 images.
On the DevKit, use the port marked **USB**, leaving the UART port free.

Earlier physical tests covered the display AtomS3 with JoyStick, a Google TV
Streamer and a Stadia controller as Player 2. Both headless builds and OTA
still need [hardware acceptance tests](docs/hardware.md#hardware-acceptance).
See [bench results](docs/results.md), [Cast implementation notes](docs/cast.md)
and [JoyStick wiring](docs/hardware.md#atoms3-and-original-atom-joystick).

## Install from Chrome or Edge

1. **Flash once.** Back up the board, close serial monitors and connect a USB
   data cable. In the [Web Serial installer](https://gl0wa.github.io/esp32-chromecast-game-experiment/),
   choose the matching image and select **Install AtomCast**. Pick the same
   board's port for each USB action. Installation replaces firmware and may
   erase settings. Keep power connected until it finishes.
2. **Get the board's IP.** Save your 2.4 GHz Wi-Fi details over USB, leaving
   the Cast app ID blank for the media receiver diagnostic. After reboot,
   select **Check address**. Use a trusted LAN shared with the TV, with
   client isolation off.
3. **Enable games.** [Register the receiver and TV](#register-atomcast) using
   the board's IP. Enter the Wi-Fi details again with the new eight-digit
   hexadecimal Cast app ID and save. No second flash is needed.
4. **Choose the TV.** After reboot, open **USB tools** and select **Scan
   for TVs**. Choose a TV by name and click **Save TV**. The board remembers
   its Cast ID across IP changes. A headless board with no saved preference
   can launch on the only TV it finds. If several appear or a saved TV is
   missing, choose a target over USB while idle.
5. **Connect a gamepad.** For BLE, [open pairing and check status](#bluetooth-gamepads)
   over USB. A gamepad is required for headless play.
6. **Optional.** [Enable wireless updates](#update-over-wi-fi) while connected.

The board saves the Wi-Fi settings, app ID, TV preference and Bluetooth
bond locally. Wi-Fi and OTA passwords are [unencrypted](SECURITY.md).
Publishing the installer does not publish a receiver in Google's Cast directory.
This independent experiment is unaffiliated with Google or M5Stack.

## Register AtomCast

1. Reserve the board's DHCP lease. Verify that `http://ATOM_IP/health`
   and `http://ATOM_IP/receiver.html` work from the same LAN. Close the
   browser tab before playing on TV. Only one controller client is served.
2. In the [Cast SDK Developer Console](https://cast.google.com/publish)
   add a **new Custom Receiver** and set its URL to
   `http://ATOM_IP/receiver.html?cast=1` using the numeric address.
   Keep the app unpublished. Google allows HTTP and NAT addresses for
   development. Published receivers require HTTPS. The query forces CAF
   initialization even if the device has an unfamiliar user agent.
3. Register the target under Cast devices using its Cast serial number.
   For Android TV use the software Cast serial, which can differ from the
   chassis serial. Follow [Google's registration guide](https://developers.google.com/cast/docs/registration)
   for test device and usage-statistics settings. Wait 15 minutes, check
   for **Ready for Testing**, then power-cycle the receiver.
4. Save the eight hex digits of the new Application ID in the installer
   or use `CUSTOM_APP_ID` for a private build. A display build shows **Games**.
   Keep internet available for Google Cast and CAF. The app URL is tied
   to the board's address and must change if that address changes.

## Launch on a TV

The board scans for video-capable Cast receivers on the LAN at startup.
Discovery works independently of app registration. Each TV needs its own
test registration for an unpublished receiver. **L3** and **R3** mean
pressing the left and right sticks.

**Headless.** Wake the paired controller and press **A** or **L3** to
launch on the selected TV. If another app is running, press again within
six seconds only if you intend to replace it. **B** stops your Cast session.
**R3** rescans while idle. On a headless AtomS3 or AtomS3 Lite, a short
press of the module button also launches, confirms or stops a session.

**With a display and JoyStick.** The address at the bottom of the display
belongs to the Atom itself.

- Move the left stick up/down or left/right and return it to center between steps.
- Press the left stick (L3) or display to launch on the highlighted device.
  If **Replace?** appears, press again within six seconds only if you want
  to interrupt the current app. The Atom remembers the selected Cast ID
  across restarts even if the device changes IP.
- Press the right stick (R3) from the menu to rescan. An empty list retries
  automatically every ten seconds. Check that multicast DNS works between
  the TV and Atom and that both are on the same LAN.
- During play, press the display to stop your session and return to the menu.
  Existing sessions after a reboot require confirmation before replacement.

## Atom display

![TV picker, game selection and scores rendered using M5GFX with sample data](docs/atom-display.png)

The Atom mirrors the TV's highlighted game, then shows its star count
during play. The colored strip shows the next action. The top bar
shows Wi-Fi signal and, when the reading is plausible, battery voltage.

## Play

![AtomCast Playroom with eight illustrated game choices](docs/playroom.png)

In the Cast receiver, use the TV remote’s **D-pad** to highlight a game
and **OK** to open it. During play, **OK** or **Back** returns to the
Playroom. Some TVs capture Back before the receiver sees it. The gamepad or
Atom JoyStick still controls the games.

Keep the sticks centered during startup. Launch AtomCast once, then tilt
the left stick to highlight a picture on the TV. Center it between moves.
**Press L3 (or A on a headless gamepad) to play. Hold that button for one
second to return to the menu.** All games share the same
receiver URL and app ID, so an existing registration still works.

Each game can be played with the left stick alone. There are no lives to
lose or countdowns. The menu pauses each game and keeps its score until
the receiver closes. The display builds show the current game's stars.

| Game | Left stick | Right stick | Left / right shoulder |
| --- | --- | --- | --- |
| Little Airplane | Follow star trails, chain balloon pops, fly through hoops and deliver mail | Catch with a kite | Confetti magnet / boost |
| Reef Rescue | Free sea creatures, collect drifting pearls and bring friends home | Aim the bubble wand | Boost / sonar |
| Magic Garden | Hover over plants to water, pollinate and harvest | Aim ahead of the bee | Rain / sunshine |
| Tiny Builders | Stop above a block, then its outline. Build a castle, train and robot | Fine crane adjustments | Magnet / guided placement |
| Moon Buggy | Drive over hills and bounce off geysers to reach the rocket | Steer a collection drone | Jump / boost |
| Cake Shop | Match sponge, icing and toppings, then blow out birthday candles | Spin the cake | Pick / hint |
| Sky Valley 3D | Guide a glider through rainbow gates and collect stars | Peek around | Magnet / boost |
| Marble Run | Roll down toy tracks and steer toward ramps, bumpers and stars | Paint the marble and attract stars | Hop / boost |

Click the right stick for diagnostics. RTT measures echo time on the active
transport and packet age is time since receipt. Neither measures motion-to-photon delay.

For keyboard play, open [receiver.html](web/receiver.html) locally in a
browser. Use arrows or WASD, Enter to play, U/J/K/L for the right stick
(up/left/down/right), C and Space for the shoulders, I for diagnostics
and Escape for the menu. Click a game picture to start or its score to return.

## Bluetooth gamepads

Pair one BLE controller. On headless builds it controls the menus and
all eight games. With BLE co-op, the JoyStick controls the menus and the
gamepad joins Reef Rescue as P2.

1. Put one gamepad in pairing mode. Under **USB tools**, click **Open
   pairing for 30 seconds**. On the AtomS3 or AtomS3 Lite, you can also
   hold the front button (the display on AtomS3) for two seconds. Use USB
   on the DevKit.
2. Move a stick or press the D-pad. Click **Read device** to refresh the
   gamepad connection status. The co-op build also shows **P2** on the
   Atom display.
3. Wake the saved controller to reconnect later. For Stadia, press the
   Stadia button and move a stick. Turn off the old pad before pairing
   a replacement.

| Controller | Requirements | Pairing mode |
| --- | --- | --- |
| Google Stadia | Google's Bluetooth mode firmware | Hold **Y + Stadia** until the light flashes orange |
| Xbox Wireless | Model 1914, Xbox One S model 1708, or Elite Series 2 model 1797 with BLE firmware v5 or later | Hold the **Pair** button until the Xbox logo flashes rapidly |
| Generic BLE HID gamepad or joystick | Bluetooth HID Game Pad or Joystick mode with a standard input report | Select the controller's BLE gamepad mode and follow its pairing instructions |

The generic profile uses X/Y or a D-pad for movement and supports right
sticks declared as Rx/Ry or Z/Rz. It assumes buttons 1/2 are A/B, 5/6 are
the shoulders and 11/12 are stick clicks. Stadia and Xbox profiles use
their own numbering. Compatibility varies with the controller and firmware.
Xbox and generic gamepads still need physical testing.
PS3 DualShock 3, PS4 DualShock 4, and other Bluetooth Classic-only pads
cannot pair with these builds. [Controller protocol reference](https://bluepad32.readthedocs.io/en/latest/supported_gamepads/)

**Reef Rescue co-op.** Player 2 can join an active rescue. Both submarines
use the left stick to swim, the right stick to aim a bubble wand, and the
shoulder buttons for boost and sonar. Either player can rescue animals,
collect pearls and reach the home shell. If Player 2 leaves, their rescued
animals follow Player 1. Both Cast V2 and WebSocket support co-op.

With the TV session closed and the second controller connected, use
`node tests/host.mjs ATOM_IP --two-player` to check both input streams.
Run the host-side HID mapping checks with
`c++ -std=c++11 -Iinclude tests/hid-pad.cpp src/HidPad.cpp -o /tmp/atomcast-hid-test && /tmp/atomcast-hid-test`.

## Update over Wi-Fi

Older builds require one USB install to add ArduinoOTA. In **USB tools**,
expand **Set up over-the-air updates**. Click **Generate key**, copy the
32-character hexadecimal password to a password manager, then select
**Save key over USB**. Repeat to replace a lost key. Use a [trusted LAN](SECURITY.md)
and stop your Cast session before updating. ArduinoOTA pauses during play.

From the project directory, use PlatformIO Core to build the **same profile**
as the installed firmware. This example targets the AtomS3 Lite. Replace
`ATOM_IP` with its address.

```sh
pio run -e headless
python3 scripts/upload_ota.py ATOM_IP .pio/build/headless/firmware.bin
```

Enter the password at the uploader's prompt. PlatformIO's OTA debug output
can log passwords passed as upload flags. Keep power on until reboot.
If a firewall blocks the upload, check UDP port 3232 on the board and
the return TCP connection to the uploader on your computer.

To use a Pages build, substitute the downloaded application path in the
upload command and append `--sha256 HEX` with the digest from the checksum
file. The uploader uses PlatformIO's ESP32 tools and rejects merged USB images.

| Profile | OTA application | Checksum |
| --- | --- | --- |
| `public` | [firmware-ota.bin](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-ota.bin) | [SHA-256](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-ota.sha256) |
| `ble` | [firmware-ble-ota.bin](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-ble-ota.bin) | [SHA-256](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-ble-ota.sha256) |
| `headless` | [firmware-headless-ota.bin](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-headless-ota.bin) | [SHA-256](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-headless-ota.sha256) |
| `devkit` | [firmware-devkit-ota.bin](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-devkit-ota.bin) | [SHA-256](https://gl0wa.github.io/esp32-chromecast-game-experiment/firmware-devkit-ota.sha256) |

## Build from source

Install PlatformIO Core (tested with 6.2.0 on macOS). For the first USB
install, substitute the environment from the table and your serial device.
Then use the installer for setup starting at step 2.

```sh
pio device list
pio run -e headless -t upload --upload-port /dev/cu.usbmodem101
pio device monitor -p /dev/cu.usbmodem101 -b 115200
```

Close the monitor before using Web Serial. For a private display build
(`pio run -e atom`), copy `include/local.example.h` to `include/local.h`,
restrict permissions with `chmod 600 include/local.h` and set `WIFI_NAME`,
`WIFI_PASSWORD` and `CUSTOM_APP_ID`. These defaults are compiled into
the binary. USB settings take precedence. Keep the header, binaries,
serial captures and flash backups out of commits.

## Compare controller transports

Cast V2 uses the existing TLS connection and the app transport ID. The
receiver listens on `urn:x-cast:org.atomcast.controller`. There is no
WebSocket in the default TV mode. The game files still come from the Atom.
Press L3 and R3 together to toggle between V2 and WS. The TV diagnostics
and Atom display show the transport. Desktop mode uses WebSocket.
Serial commands `v` and `w` select the respective modes.

For a timed test, launch the game, close other serial monitors and use
Python with pyserial installed. The script selects V2, WS, then V2. It
does not launch the game or relay input. Avoid polling /debug during a run.

```sh
python3 tests/transports.py --port /dev/cu.usbmodem101 | tee /tmp/atomcast-run.log
python3 tests/transports.py --log /tmp/atomcast-run.log
```

See [the Streamer measurements](docs/results.md#controller-transport-comparison).
The TV reports counts and maximum packet gap every second. Round trips
are TV-initiated echo probes over the selected transport. Negative RTT
indicates no completed probe. The summary skips each phase's first report.

## Checks

```sh
node tests/receiver.mjs
node --check web/game.js
# Node 22+, while no TV or browser is using the controller
node tests/host.mjs ATOM_IP
```

The host test fetches the actual embedded assets, compares them with the
working tree, reads 250 updates, checks ping echo and writes then resets
a test score. GET /debug exposes uptime, heap, asset requests, controller
frames and score. Do not expose the HTTP or WebSocket service to the internet.

## Build the installer

Use a clean checkout without a local settings header. All four installer
builds ignore local defaults. Packaging also rejects `include/local.h`.
The [Pages workflow](.github/workflows/pages.yml) runs tests on pull requests
and deploys only from main. Use Node 24, PlatformIO 6.2.0 and Python 3.12.

```sh
npm ci --prefix installer
npm run build --prefix installer
pio run -e public -e ble -e headless -e devkit
python3 scripts/package.py
ATOMCAST_TEST_PACKAGES=1 npm test --prefix installer
```

The site in `installer/dist` includes a merged USB image at offset zero,
an OTA application and SHA-256 checksums for each profile.
The protocol tests and discovery fixtures live in [esp32-cast](https://github.com/gl0wa/esp32-cast).
Original code and artwork are [MIT licensed](LICENSE). Third-party libraries
retain their own licenses.
