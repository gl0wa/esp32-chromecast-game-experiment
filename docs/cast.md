# Cast sender notes

## Minimum path

1. Scan for _googlecast._tcp.local over mDNS. Keep IPv4 devices on port
   8009 with the video-output bit set in the ca TXT field. Deduplicate by
   address or Cast ID and show the friendly name from fn. The Google TV
   Streamer and Shield advertised _googlecast._tcp.local on TCP 8009.
   Both returned self-signed leaf certificates valid for two days.
2. Arduino-ESP32 WiFiClientSecure wraps the ESP-IDF mbedTLS stack.
   Send a big-endian uint32 byte count followed by a proto2 CastMessage.
   Use protocol version 0, sender-0, receiver-0, a namespace, payload type
   0 and UTF-8 JSON. The bounded decoder accepts string messages with
   varint and length-delimited fields. The input limit is 12 KiB.
3. CONNECT on tp.connection, GET_STATUS then LAUNCH with an appId
   and increasing requestId on receiver. Match RECEIVER_STATUS to the
   request and require appId, sessionId and transportId. CONNECT to the
   returned transport ID. Address STOP by the owned session ID. No media
   commands, DIAL, Cast game SDK or desktop sender are required.
4. Send PING every five seconds, answer PING, read PONG, refresh status
   every ten seconds and reconnect on close or silence. Rejoin an owned
   session if its identifiers still match. No automatic relaunch.
5. The receiver loads CAF from Google and disables its idle timeout.
   Same-origin HTTP and ws:// avoid HTTPS mixed content on the LAN.
   A public HTTPS page cannot safely assume access to that socket.
   Local network permissions, OS sleep and sender-disconnect behavior
   vary by receiver. CAF idle settings do not override platform shutdown.

## Security and scope

This is an experimental sender with no official ESP32 Cast SDK. TLS
encrypts the Cast channel. The default development mode, like PyChromecast,
does not authenticate the ephemeral self-signed peer. For an independently
verified certificate define CAST_SHA256 in local.h as 64 hex digits
without separators. The check runs before CONNECT and fails closed on
rotation or a different device. This is a single-certificate option, not
Google device attestation. No Cast device-auth challenge is implemented.
A device requiring additional authentication is unsupported. The ESP32
does not bypass app registration or test-device checks.

The game endpoint uses unauthenticated HTTP on a trusted LAN. A local
client can observe inputs, change the displayed score or occupy the socket.
There is no network launch or stop endpoint. The game stream holds one
latest snapshot and at most one queued HTTP worker. TCP can still buffer
bytes. Wi-Fi setup, discovery and TLS reconnect can stall the main loop.
Only the first reported application is tracked.

## Inspected references

- [node-castv2](https://github.com/thibauts/node-castv2/tree/41d589a/lib) defines framing and CastMessage. [castv2-client](https://github.com/thibauts/node-castv2-client/tree/a083b71/lib) separates platform and application connections.
- [PyChromecast](https://github.com/home-assistant-libs/pychromecast/tree/af9cc74/pychromecast) covers TLS, heartbeat, launch errors and status callbacks.
- [Sming GoogleCast](https://github.com/slaff/Sming-GoogleCast/tree/2b448d6/src) includes an embedded LAUNCH implementation. [ArduCastControl](https://github.com/andrasbiro/ArduCastControl/tree/6457de8) uses ArduinoJson and nanopb on ESP8266 for media control. Neither establishes current TV compatibility on its own.
- [nanopb](https://github.com/nanopb/nanopb/tree/4054ee2) supports callbacks and static bounds. This prototype uses a small tested subset to avoid code generation for six fields. [ESP-IDF HTTP server](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/protocols/esp_http_server.html) provides WebSocket handling in this build.
- [Web Receiver](https://developers.google.com/cast/docs/web_receiver) and [registration](https://developers.google.com/cast/docs/registration) describe the supported receiver workflow.
- [Earlier airplane project](https://github.com/gl0wa/chromecast-airplane-game-experiment/blob/020d19e/src/cast.js) informed the CAF initialization and idle setting. Its app ID, deployment, pairing service and phone controls are independent of AtomCast.

## Optional unattended bench launch

The normal build waits for a display or left-stick click. For an explicitly requested
bench experiment, define ATOMCAST_ONCE to a new nonzero uint32 value in
the ignored local header. After the first status response it consumes
that number in NVS and attempts one launch only for a valid custom ID on
the selected display with no reported app or session. Define
ATOMCAST_BENCH_ID as its exact mDNS id TXT string too. Without both
defines the diagnostic is disabled. Remove both defines for regular builds. Erasing NVS also erases this guard. A boot
launch does not prove a physical button press.

## Why a LAN media player can skip registration

[VLC's Cast header](https://github.com/videolan/vlc/blob/master/modules/stream_out/chromecast/chromecast.h#L70)
selects CC1AD845. Its [communication code](https://github.com/videolan/vlc/blob/master/modules/stream_out/chromecast/chromecast_communication.cpp#L250)
launches that receiver and sends a media LOAD with an HTTP contentId.
The TV already knows how to play the stream. A media URL cannot choose
the executable receiver page. For a Canvas game the Cast application ID
selects a registered HTML URL. The Atom can host that URL privately during
development. This is separate from TV discovery, TLS and sender identity.

## Cast V2 controller channel

The TV registers the JSON namespace `urn:x-cast:org.atomcast.controller`
before CAF starts. Once joined, the Atom sends `{"pad":[lx,ly,rx,ry,buttons,mV,connected]}`
to the session transport approximately every 18 ms. The receiver replies
to the event sender ID with a msg string carrying score, stats or a ping.
The Atom validates the incoming transport ID and echoes pings. A
`{"ws":true}` control message selects the original LAN socket. The first
subsequent Cast pad frame closes that socket. The default TV path needs
no controller URL, which allows a future static HTTPS receiver experiment.
Registration and the receiver hosting location are unchanged in this test.
