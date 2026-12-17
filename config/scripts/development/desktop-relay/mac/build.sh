#!/bin/bash
# Run from the repository root. Build to a new directory, leaving existing apps alone.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
output="$1/Orca2.app"
mkdir -p "$1"
mkdir "$output"
mkdir -p "$output/Contents/MacOS" "$output/Contents/Resources"
cp "$here/Info.plist" "$output/Contents/Info.plist"
node "$here/../build.cjs" "$output/Contents/Resources/index.html"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/Orca2.iconset"
xcrun swift "$here/icon.swift" "$tmp/Orca2.iconset"
iconutil -c icns "$tmp/Orca2.iconset" -o "$output/Contents/Resources/Orca2.icns"
digest="$(openssl dgst -sha256 -binary "$output/Contents/Resources/index.html" | openssl base64 -A)"
printf 'let pageDigest = "%s"\n' "$digest" > "$tmp/PageDigest.swift"
xcrun swiftc -target "$(uname -m)-apple-macos14.0" -O "$here/main.swift" "$here/PairingKeychain.swift" "$tmp/PageDigest.swift" -o "$output/Contents/MacOS/Orca2"
plutil -lint "$output/Contents/Info.plist"
codesign --force --sign - --timestamp=none "$output"
codesign --verify --deep --strict --verbose=2 "$output"
