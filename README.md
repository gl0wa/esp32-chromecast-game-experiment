# AtomCast

[**Install AtomCast from your browser**](https://gl0wa.github.io/esp32-chromecast-game-experiment/) · [ESP32 Cast sender library](https://github.com/gl0wa/esp32-cast)

A button on an M5Stack AtomS3 launches a Cast Web Receiver over the LAN.
The Atom serves eight games from flash. The TV renders them with Canvas 2D. Controller input and
score feedback use Cast V2 custom messages by default, with a WebSocket
mode for comparison and desktop testing. There is no desktop launch service.

**Verified on Google TV Streamer** — physical launch of the registered custom receiver,
TV asset downloads from the Atom and bidirectional gameplay traffic. Battery-only testing remains open.

See [bench results and remaining acceptance checks](docs/results.md),
[Cast implementation notes](docs/cast.md) and [controller wiring](docs/hardware.md).

## Install from Chrome or Edge

1. Use desktop Chrome or Edge and connect the display-equipped **AtomS3**
   (ESP32-S3, 8 MiB) with a USB data cable. Back up any existing firmware.
2. Open the [Web Serial installer](https://gl0wa.github.io/esp32-chromecast-game-experiment/)
   and select **Install AtomCast**. This replaces the current firmware and
   may clear settings. Keep the device connected until installation finishes.
3. Save your 2.4 GHz Wi-Fi settings over USB. Leave the app ID blank for
   Google's media receiver diagnostic. Check the Atom's address after restart.
4. [Register your own Cast receiver and test device](#register-atomcast)
   to play the game. Return to the installer and save Wi-Fi with the new app ID.
   You only need to flash once.

GitHub Pages hosts the installer. Your Atom hosts the game. A public GitHub
repository does not publish an application in Google's Cast directory.
The installer uses Web Serial for setup, and the game runs without the browser.
Wi-Fi settings are stored unencrypted on the Atom. Read [security notes](SECURITY.md)
before installing. This independent experiment is unaffiliated with Google or M5Stack.

## Build from source

Install PlatformIO Core (tested with 6.2.0 on macOS), connect the AtomS3
by USB and seat it on the original Atom JoyStick. Back up any existing
firmware first if you need to restore it. The upload replaces the installed app.

```sh
cp -n include/local.example.h include/local.h
chmod 600 include/local.h
pio device list
```

For a private build, edit the ignored header locally. USB settings take precedence over compiled defaults. Set WIFI_NAME and WIFI_PASSWORD to a
2.4 GHz network. No TV address is required. Leave CUSTOM_APP_ID
empty for the Default Media Receiver diagnostic. Never commit the header,
firmware binaries, serial captures or flash backups. Wi-Fi credentials are
compiled into the firmware. Use a trusted private network without client isolation.

```sh
pio run
pio run -t upload --upload-port /dev/cu.usbmodem101
pio device monitor -p /dev/cu.usbmodem101 -b 115200
```

Substitute your actual serial device.

## Choose a display

The Atom scans for video-capable Cast receivers on the LAN at startup.
The address along the bottom belongs to the Atom itself.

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

Discovery lists available displays independently of app registration.
Each device needs its own test registration for an unpublished receiver.

## Atom display

![TV picker, game selection and scores rendered using M5GFX with sample data](docs/atom-display.png)

The Atom shows the highlighted game on the TV, then switches to its star
count when you start playing. The colored strip shows the next action.
L3 and R3 mean pressing the left or right stick. Pressing the display
during a session stops Cast. The top bar shows Wi-Fi signal and battery
voltage when the joystick reports a plausible reading.

## Register AtomCast

1. Reserve the Atom's DHCP lease. Verify that http://ATOM_IP/health
   and http://ATOM_IP/receiver.html work from the same LAN. Close the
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
   for the test device and usage-statistics settings. Wait 15 minutes, check for **Ready for Testing**, then power-cycle
   the receiver as directed by Google.
4. Save the eight hex digits of the new Application ID in the installer
   or use CUSTOM_APP_ID for a private build. Verify **Games** on the Atom before pressing.
   Keep internet available for Google Cast and CAF. The app URL is tied
   to the Atom's address and must change if that address changes.

## Play

![AtomCast Playroom with eight illustrated game choices](docs/playroom.png)

Keep the sticks centered during startup. Launch AtomCast once, then tilt
the left stick to highlight a picture on the TV. Center it between moves.
**Click the left stick to play. Hold it for one second to return.** The
display button stops the whole Cast session. All games share the same
receiver URL and app ID, so an existing registration still works.

Each game can be played with the left stick alone. There are no lives to
lose or countdowns. The menu pauses each game and keeps its score until
the receiver closes. The Atom shows the current game's stars.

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

## Bluetooth co-op experiment

The AtomS3 can pair one Bluetooth LE controller as Player 2.

| Controller | Requirements | Pairing mode |
| --- | --- | --- |
| Google Stadia | Google's Bluetooth mode firmware | Hold **Y + Stadia** until the light flashes orange |
| Xbox Wireless | Model 1914, Xbox One S model 1708, or Elite Series 2 model 1797 with BLE firmware v5 or later | Hold the **Pair** button until the Xbox logo flashes rapidly |
| Generic BLE HID gamepad or joystick | Bluetooth HID Game Pad or Joystick mode with a standard input report | Select the controller's BLE gamepad mode and follow its pairing instructions |

The generic profile uses X/Y or a D-pad for movement and supports right
sticks declared as Rx/Ry or Z/Rz. It assumes buttons 5/6 are the shoulders
and 11/12 are stick clicks. The Stadia and Xbox profiles use their own
button numbering. Compatibility varies with the controller and firmware.
PS3 DualShock 3, PS4 DualShock 4, and other Bluetooth Classic-only pads
cannot pair directly with the AtomS3. [Controller protocol reference](https://bluepad32.readthedocs.io/en/latest/supported_gamepads/)

Build the experiment with `pio run -e ble`. To install it over USB, add
`-t upload --upload-port PORT` and substitute your Atom's serial port.
The build uses existing USB provisioning for Wi-Fi and the Cast app ID.

1. Hold the Atom display button for two seconds to open a 30-second pairing window.
2. Put the controller in pairing mode using the steps above. Keep other
   gamepads out of pairing mode.
3. Move a stick or press the D-pad when the Atom prompts you. Look for **P2** on its screen.
4. Open **Reef Rescue**. Player 2 can join an active rescue.

Wake the saved controller to reconnect. Turn it off before pairing a
replacement.

Both submarines use the left stick to swim, the right stick to aim a
bubble wand, and the shoulder buttons for boost and sonar. Either player
can rescue animals, collect pearls, and reach the home shell. The Atom
JoyStick controls the menus. The second player can leave a rescue in
progress and their rescued animals will follow Player 1. The receiver
supports both Cast V2 and WebSocket input. Bluetooth pairing and radio
performance still need a test on the physical Atom and controller.
With the TV session closed and the second controller connected, use
`node tests/host.mjs ATOM_IP --two-player` to check both input streams.
Run the host-side HID mapping checks with
`c++ -std=c++11 -Iinclude tests/hid-pad.cpp src/HidPad.cpp -o /tmp/atomcast-hid-test && /tmp/atomcast-hid-test`.

## Compare controller transports

Cast V2 uses the existing TLS connection and the app transport ID. The
receiver listens on `urn:x-cast:org.atomcast.controller`. There is no
WebSocket in the default TV mode. The game files still come from the Atom.
Press both joystick switches together to toggle between V2 and WS. The
Atom and TV diagnostics show the transport. Desktop mode uses WebSocket.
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

Use a clean checkout without a local settings header. The public environment
ignores local defaults. The packaging step additionally rejects local.h.
The [Pages workflow](.github/workflows/pages.yml) runs tests on pull requests
and deploys only from main. Use Node 24, PlatformIO 6.2.0 and Python 3.12.

```sh
npm ci --prefix installer
npm test --prefix installer
npm run build --prefix installer
pio run -e public
python3 scripts/package.py
```

The generated site in installer/dist includes a merged image at offset zero
and its SHA-256 checksum. The game and publisher credentials are independent.
The protocol tests and discovery fixtures live in [esp32-cast](https://github.com/gl0wa/esp32-cast).
Original code and artwork are [MIT licensed](LICENSE). Third-party libraries
retain their own licenses.
