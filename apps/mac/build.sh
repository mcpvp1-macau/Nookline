#!/bin/sh
set -eu
umask 022
mac_source=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
target="$(uname -m)-apple-macos14.0"
stage=$(mktemp -d "${TMPDIR:-/tmp}/nookline-mac.XXXXXXXX")
trap 'python3 -c "from pathlib import Path; import shutil,sys; p=Path(sys.argv[1]); shutil.rmtree(p) if p.name.startswith(\"nookline-mac.\") else None" "$stage"' EXIT

app="$stage/Nookline.app"
plugin="$app/Contents/PlugIns/NooklineClimate.appex"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources" "$plugin/Contents/MacOS"
cp "$mac_source/Configuration/App-Info.plist" "$app/Contents/Info.plist"
cp "$mac_source/Configuration/Widget-Info.plist" "$plugin/Contents/Info.plist"
printf 'APPL????' > "$app/Contents/PkgInfo"

sdk=$(xcrun --sdk macosx --show-sdk-path)
sdk_version=$(xcrun --sdk macosx --show-sdk-version)
plutil -insert DTPlatformName -string macosx "$plugin/Contents/Info.plist"
plutil -insert DTPlatformVersion -string "$sdk_version" "$plugin/Contents/Info.plist"
plutil -insert DTSDKName -string "macosx$sdk_version" "$plugin/Contents/Info.plist"
xcrun swiftc -target "$target" -sdk "$sdk" -O -parse-as-library -module-name Nookline \
    "$mac_source"/Shared/*.swift "$mac_source"/App/*.swift -o "$app/Contents/MacOS/Nookline"
xcrun swiftc -target "$target" -sdk "$sdk" -O -parse-as-library -application-extension -module-name NooklineClimate \
    -Xlinker -e -Xlinker _NSExtensionMain \
    "$mac_source"/Shared/*.swift "$mac_source"/Widget/*.swift -o "$plugin/Contents/MacOS/NooklineClimate"

iconset="$stage/Nookline.iconset"
mkdir "$iconset"
xcrun swiftc -target "$target" -sdk "$sdk" -parse-as-library \
    "$mac_source"/Shared/*.swift "$mac_source/App/NooklineMark.swift" "$mac_source/Tools/Icons.swift" -o "$stage/icons"
"$stage/icons" "$iconset"
iconutil -c icns "$iconset" -o "$app/Contents/Resources/Nookline.icns"

identity="${NOOKLINE_SIGN_IDENTITY:--}"
entitlements="$mac_source/Configuration/Local.entitlements"
codesign --sign "$identity" --entitlements "$entitlements" "$plugin"
codesign --sign "$identity" --entitlements "$entitlements" "$app"
codesign --verify --deep --strict "$app"

destination="${1:-$mac_source/build}/Nookline.app"
mkdir -p "$(dirname -- "$destination")"
if [ -e "$destination" ]; then
    actual=$(plutil -extract CFBundleIdentifier raw "$destination/Contents/Info.plist")
    [ "$actual" = "local.nookline.app" ] || exit 1
    mv "$destination" "$stage/previous.app"
    if ! ditto "$app" "$destination"; then
        printf '%s\n' "The previous application is at $stage/previous.app." >&2
        trap - EXIT
        exit 1
    fi
else
    ditto "$app" "$destination"
fi
codesign --verify --deep --strict "$destination"
printf '%s\n' "$destination"
