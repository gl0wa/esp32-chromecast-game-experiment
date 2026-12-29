# Hardware test log, 2026-12-29

USB-powered AtomS3 on a home LAN. No desktop launcher ran. The Mac built,
flashed, read USB serial and separately tested the HTTP and controller
endpoints. Discovery and the preliminary certificate check were also
performed on macOS. Launch requests came from the ESP32.

| Test | Observation |
| --- | --- |
| Identity | esptool reported ESP32-S3 rev 0.2 with 8 MiB embedded quad flash. Runtime reported 0 PSRAM and 128-pixel display width. |
| JoyStick | Four register blocks at 0x59 responded. At rest the WebSocket reported four zeros and no button presses. The base revision has not been visually confirmed. Battery readings of 181–184 mV are implausible for a charged cell. |
| Wi-Fi and mDNS | Custom build joined in 1.913 s. Eight services and three target entries including the fallback. |
| Cast | TCP plus TLS took 641 ms on the custom build. The Streamer answered GET_STATUS and PING. Shield advertised port 8009 and accepted a desktop TLS handshake only. |
| Baseline | Display click sent LAUNCH for CC1AD845. Matching RECEIVER_STATUS with app, session and transport arrived after 3.735 s. Repeated status and PONG received. |
| Asset and input test | Node fetched all three assets byte-for-byte, received pad packets and checked echo and score feedback. 250 packets at 53.8 Hz steady state, 34.0 Hz when the sample overlapped discovery and TLS. |
| Memory | During the steady desktop sample with Cast connected, free heap 185,832 B, minimum 176,376 B, largest allocation 167,924 B. The custom build used 64,384 B static RAM and 1,155,365 B of a 3,342,336 B app partition. |
| Desktop | Chrome simulation exercised gameplay, score, diagnostics and reconnect before the kite addition. Framing fixture and JS syntax checks passed. |

## Registration diagnostics

The first boot probe and physical display click both sent the configured
custom LAUNCH directly from the Atom. The Streamer replied LAUNCH_ERROR
with reason NOT_FOUND to both. No receiver HTML was requested during
either attempt. A separate GET_APP_AVAILABILITY from the Atom on the same
TLS channel returned APP_AVAILABLE for the default app and APP_UNAVAILABLE
for the custom ID. That result precedes any HTTP, WebSocket, CAF or game
execution. It does not distinguish an unregistered device, propagation
delay, incorrect app ID or receiver-specific restrictions.

The updated firmware's desktop check passed again at 54.8 Hz over
250 packets with 190,976 B free, 174,576 B minimum and 176,116 B largest
allocation. The peer address in all three GET logs matched the Mac.
The sender was simultaneously servicing Cast heartbeats.

After the console showed Ready for Testing, the Streamer was power-cycled.
The Atom timed out, retried TLS, reconnected in 637 ms on the successful
attempt, then received APP_AVAILABLE for **both** IDs. No firmware or
registration ID change occurred between the last unavailable response
and this available response. The restart resolved the visibility issue
on this device. The board remained up throughout.

## Physical custom launch confirmed

Following a further transient timeout, the Atom reconnected and saw a
different active Cast app. Two display clicks confirmed replacement.
The Atom sent request 134 for the custom receiver. The Streamer's LAN
address appeared in the HTTP logs for receiver.html, style.css and game.js,
followed by the WebSocket handshake. RECEIVER_STATUS 134 returned the
configured app ID, nonempty session and transport IDs in **2,218 ms**.
The Atom joined the app transport. The TV subsequently returned changing
scores including 16, 30 and 38. The first 10-second sample showed 54.8
controller frames sent per second. There was no intermediate launcher,
host or input relay. USB power and monitoring were still connected.

## Stop, relaunch and USB-powered endurance

A display click sent STOP 151 with the owned session ID. Status 151
reported no app. The Atom recovered from the subsequent CLOSE and a
single click launched request 155. A fresh session and transport were
confirmed in **1,636 ms**. All three TV asset requests repeated.

The same second session was present over 15 minutes later. At board
uptime 2,235,702 ms the game reported 207 stars, the WebSocket was open,
free heap was 188,648 B, minimum 165,820 B and largest block 176,116 B.
The loop stack low-water mark was 3,060 B. This verifies session endurance
on USB, not continuous human input or battery life.

There were **15 WebSocket reconnects** during the second session while
the Mac requested /debug roughly every ten seconds. One sampled interval
fell to 30.32 frames/s. After stopping periodic HTTP polling, no further
handshake appeared for 378.523 seconds. The counter advanced from 36,714
to 57,448, averaging **54.8 sends/s** over that interval. The correlation
does not establish causality. Avoid polling /debug while playing. To
isolate the cause, compare repeated runs with and without polling and
instrument send timeouts and socket close codes. These are server sends,
not TV FPS or end-to-end input latency.

## Standalone acceptance

Keep the Atom charged and remove USB. Shut down the Mac and all diagnostic
clients. Power on, select the Streamer, click the display and check that
the TV loads Playroom. Select Little Airplane and return to the menu
by holding the left stick. Try each of the other five games. Move both sticks, press both shoulders,
toggle diagnostics and verify matching scores. Play at least 15 minutes.
Stop using the display, verify the TV exits and repeat the launch and stop
cycle three times. Record elapsed time, resets, dropouts, controller rate
and battery voltage if valid. Repeat separately on Shield.

Battery-only operation, computer-off boot, a 15-minute battery play session,
repeated battery-powered cycles and Shield gameplay are unverified.

## Controller transport comparison

On 2026-12-29 the USB-powered Atom launched a fresh custom receiver on
the Living Room Google TV Streamer in 1.813 s. The Streamer fetched the
three game assets from the Atom. A serial test selected Cast V2, then WS,
then Cast V2 in a single session. No WebSocket opened in the first phase.
In WS mode only the mode selection and normal session management continued
over Cast. The display, controller polling and game remained enabled.

| Mode | Reported time | Input Hz | FPS | Echo median / p95 ms | Max packet gap ms | Median free heap B |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| V2 first | 47 s | 54.78 | 59.98 | 20 / 35 | 102 | 189904 |
| WS | 46 s | 54.85 | 60.00 | 54.5 / 83 | 139 | 187744 |
| V2 second | 48 s | 54.81 | 60.00 | 19.5 / 23 | 81 | 189998 |

The receiver counted input and animation callbacks and sent one report
and echo probe per second over the active transport. Each phase excludes
its first report. No remaining report had a missing echo. Counts reflect
reported intervals only. This is a short test on one LAN. The score stayed
at zero, so active play and changing scores over V2 remain unverified.
Echo RTT includes both directions and application scheduling. It cannot
establish one-way or motion-to-photon latency. No rigorous long-term
reliability comparison or public HTTPS hosting test was performed.

After the measurement we fixed stale WebSocket status on the Atom. A
follow-up flash rejoined only the exact existing test session via a
temporary session match. Another V2 → WS → V2 switch confirmed that
/debug showed ws=0 when V2 reports resumed. The checked-in build retains
normal session ownership rules. See the README for reproduction.

## Receiver selection

The discovery-only build booted with no TV IP in its configuration.
The Atom returned eight mDNS services and listed three video-capable
devices. The highlighted Google TV Streamer answered GET_STATUS and
reported the custom receiver available. The host test also exercised
duplicate removal, filtering, empty results, wraparound, stick centering
and reselection by ID after an address change.

Physical joystick input moved the selection between all three displays.
Both other displays returned APP_UNAVAILABLE for the custom ID. After
selecting the Streamer again, launch request 30 was followed by V2
telemetry at approximately 55 Hz and 60 FPS. The reported score rose
from zero to seven, confirming live score feedback over Cast V2.

## Playroom six-game build

The public build flashed to the AtomS3 and rejoined Wi-Fi using its saved
settings. PlatformIO reported 1,256,553 of 3,342,336 bytes in the application
partition and 66,128 bytes of static RAM. The nine embedded web files total
85,889 bytes. The browser installer image includes additional boot data.

The host test fetched all nine files byte-for-byte, checked ping echo and
score feedback, and received 250 WebSocket samples at 54.9 Hz. The Atom
reported 187,864 bytes free heap and a 172,020-byte largest allocation during
that check. Desktop Chrome then loaded the menu from the board and opened
all six games. After closing Chrome, the minimum free heap for this boot was
151,468 bytes. These measurements cover the desktop WebSocket path only.

The automated receiver test drives simulated Cast messages through the
menu and all six games, including a complete flight route and score
restoration. It does not measure TV rendering speed or battery life.

### TV menu and handheld UI

The user confirmed that the six-game build opened on the Living Room TV,
the left stick moved the highlight, clicking opened a game, and holding
the stick returned to the menu.

The subsequent display build was flashed over USB with saved configuration
intact. The Atom detected the joystick, found three displays among eight
services and completed TCP + TLS in 605 ms. At 10 seconds it reported
179,896 bytes free heap, 168,752 minimum and 163,828 largest allocation.
All nine files served by the board matched the checkout. The battery
registers reported implausible values around 183 mV, so the UI hides the
voltage. The sample screens in the README use desktop M5GFX rendering
and synthetic values. Physical readability still needs a visual check.
