# Hardware

See the [board and controller table](../README.md#choose-a-board-and-controller)
for the four installer options. Both headless builds use a BLE gamepad as
Player 1 and skip the display and I²C joystick driver. The DevKit target is
the Espressif ESP32-S3-DevKitC-1 N8 with 8 MB QIO flash and no PSRAM.
Use its native USB connector for both flashing and setup.

## Hardware acceptance

Earlier [bench results](results.md) cover the display AtomS3 and Google TV
Streamer. A Stadia pad also worked as P2 on that AtomS3. Repeat the checks
below on the AtomS3 Lite, an AtomS3 without its base and the DevKit N8.
Record the board revision, firmware profile, controller and TV model for each run.

1. Follow [USB setup](../README.md#install-from-chrome-or-edge) through Cast
   registration. Check the profile and IP with **Read device**, then open
   `http://ATOM_IP/health` from the LAN. Open BLE pairing over USB, move a
   stick on the gamepad and refresh its connection status.
2. With no saved TV, scan for several TVs and verify that **A** cannot
   launch until you select one. Save a TV by name and restart. With that TV
   offline, verify that **A** cannot launch on a different TV. Bring it
   back and rescan with **R3**. On a fresh board, also test launch with a
   single discoverable TV and no saved preference.
3. Close the installer, power the board from a USB charger and wake the pad.
   Confirm it reconnects without another pairing window.
4. Press **A** to launch on the saved TV. Test **A** to select a game,
   both sticks and shoulders, **R3** for diagnostics, a one-second **A**
   hold for the menu and **B** to stop. Start another Cast app for testing
   and check that replacement needs a second press.
5. Play for 15 minutes. Switch the pad off and back on. Check for stuck
   inputs, resets and dropouts, then stop and relaunch three times.
6. On each profile, [configure OTA](../README.md#update-over-wi-fi).
   Verify that an incorrect password fails and that an active game blocks
   an update. Stop Cast, upload a known newer build of the same profile,
   then verify the new build, saved TV, controller and launch after reboot.
   Keep passwords and serial captures out of test reports.

For display builds, repeat the launch and stop checks with the display
button and steer with the JoyStick. On `ble`, confirm that P2 can join
and leave Reef Rescue while the JoyStick retains menu control.
See also the [battery-only checks](results.md#standalone-acceptance).

## AtomS3 and original Atom JoyStick

Seat the display-equipped AtomS3 in the base. Call `padBegin()` after
`M5.begin()` with both sticks released. M5Unified owns the internal I²C bus
(GPIO 38 SDA, GPIO 39 SCL). The driver uses 400 kHz and the default 7-bit
address `0x59`. No additional library or Wire setup is needed.

Each `padRead()` reads four separate four-byte blocks. Words are little-endian.

| Start | Contents |
| --- | --- |
| 0x00 | Left X and Y, 12-bit ADC words |
| 0x20 | Right X and Y, 12-bit ADC words |
| 0x60 | Two battery readings in mV. The higher reading is reported so either slot can be used. |
| 0x70 | Active-low bytes for left/right shoulders then left/right stick clicks |

The button mask uses pressed = 1, with stick clicks in bits 0/1 and shoulders
in bits 2/3, left first. The AtomS3 display button is separate.

Startup and `padCalibrate()` capture the current centers in RAM if all four
readings are within 512 counts of 2048. A failed calibration preserves the
previous centers (initially 2048). Each axis has a ±160-count dead zone and
scales independently to ±1000 at the ADC limits. A failed read returns a
disconnected, zeroed pad. The next poll retries automatically.

For a bench check, verify zero at rest, positive X to the right and positive Y
down on each stick, then check each button alone for masks 1, 2, 4 and 8.

## M5Stack references

- [AtomS3 bus configuration](https://github.com/m5stack/M5Unified/blob/0.2.7/src/M5Unified.cpp) and [JoyStick wiring example](https://github.com/m5stack/Atom-JoyStick/blob/HEAD/examples/GetValue/GetValue.ino)
- [STM32 register handler](https://github.com/m5stack/Atom-JoyStick-Internal-FW/blob/HEAD/code/Fly_Remoter/Core/Src/main.c)
- [StampFly controller mapping](https://github.com/m5stack/Atom-JoyStick/blob/HEAD/examples/StampFlyController/lib/ATOMS3Joy/atoms3joy.h) and [active-low reads](https://github.com/m5stack/Atom-JoyStick/blob/HEAD/examples/StampFlyController/lib/ATOMS3Joy/atoms3joy.cpp). Uses the enabled `NEW_ATOM_JOY` mapping for the two-slot base.

Override the dead zone in ADC counts with `-DATOMCAST_DEADZONE=160`
in PlatformIO build_flags. The firmware suppresses readings below 2.5 V
on the display. The raw diagnostic value remains available over serial.
