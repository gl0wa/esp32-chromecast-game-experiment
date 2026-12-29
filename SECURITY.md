# Security and privacy

Use AtomCast on a trusted LAN. The installer uses a local Web Serial
connection. Treat any site or app with serial access as trusted. Flashing
replaces firmware and can clear settings. The board saves Wi-Fi credentials
and the receiver ID in unencrypted NVS. Erase the entire flash before
transferring a device to someone else. The installer does not securely
erase other partitions.

The default development sender explicitly opts into unauthenticated TLS
because Cast receivers rotate their self-signed certificates. See
[certificate pinning](docs/cast.md#security-and-scope) for private builds.
The HTTP assets, diagnostics and optional WebSocket are accessible to
other LAN clients. Never expose them to the internet.

Keep local headers, device backups, generated firmware and serial traces
out of commits. Report sensitive problems privately using GitHub security
reporting if available. Otherwise ask for a private channel in an issue
without posting sensitive information.
