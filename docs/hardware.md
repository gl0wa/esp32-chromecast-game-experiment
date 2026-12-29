# AtomS3 and original Atom JoyStick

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
