# Orca2 Desktop

Orca2 Desktop builds the full Orca desktop client with an additional Relay client integrated into Agent Session History and the chat /resume picker. The client only accepts mobile invites with an official Relay endpoint. It does not start a listener. On the host, select Relay only in Mobile settings and keep Orca running.

1. On the controlling computer, open Agent Session History → Host → Pair computer. Enter the host's mobile invitation locally. Settings → Servers → Remote devices manages pairing and disconnection. Keep the invitation private.
2. Leave Remember device enabled to save the exchanged credential on this computer. Electron encrypts it with system storage. The connection is restored when the panel opens. Disconnect preserves the pairing. Forget removes the local credential. Revoke the device on the host to cancel its access.
3. Use the same host menu to select the paired computer or an authorized SSH runtime. Opening a session displays the conversation in the main workspace. Codex history supports search and transcript browsing. Use a workspace for live chats and terminals. Sending a terminal line also presses Enter. A historical entry without a live session is read-only.

Each direction has a separate grant. The desktop panel remembers one host per local installation. Changing its grant, expiring a credential or deleting the local profile may require pairing again. On macOS, choose Reuse Orca2 pairing in the pairing form to import the standalone client's saved grant through Keychain. macOS may ask for permission. No invitation or raw credential is shown.

The Orca2 Desktop workflow on feat/desktop-relay builds Apple silicon DMG and Windows x64 NSIS installers. Download the Actions artifact and verify the included SHA-256 checksum. These are personal builds without Apple notarization or Windows publisher signing. Install updates manually. This workflow never publishes a release.

For a local build, use the pinned Node and pnpm versions on the target OS. Install root and mobile dependencies with frozen lockfiles, run pnpm build:release, prepare the Electron native runtime and use desktop-builder.cjs as shown in the workflow. The mac subdirectory builds the optional standalone macOS companion.
