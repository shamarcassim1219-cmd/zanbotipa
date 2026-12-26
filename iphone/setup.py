"""Puts our own iPhone parts into the project that `flutter create --platforms ios` has just made.

The Swift code goes into AppDelegate.swift itself, so the Xcode project file needs no change.
"""
import json
import os
import pathlib
import plistlib
import re
import shutil

root = pathlib.Path(__file__).resolve().parent.parent
runner = root / "ios" / "Runner"
ours = "\n".join((root / "iphone" / f).read_text() for f in ("ZaneNative.swift", "VideoClip.swift", "AacFile.swift", "ZaneMusic.swift"))
if os.environ.get("ZTEST"):  # only for the test on the pretend iPhone
    ours = ours.replace("#if DEBUG", "#if true")

# --- AppDelegate: register our channels next to the plugins ---
f = runner / "AppDelegate.swift"
s = f.read_text()
s, n = re.subn(
    r"^([ \t]*)GeneratedPluginRegistrant\.register\(with:\s*([^)\n]+)\)",
    lambda m: f'{m[0]}\n{m[1]}if let zane = {m[2]}.registrar(forPlugin: "ZaneNative") {{ ZaneNative.register(with: zane); ZaneMusic.register(with: zane) }}',
    s, count=1, flags=re.M)
if n != 1:
    raise SystemExit("AppDelegate.swift has changed: no GeneratedPluginRegistrant line found\n" + s)
# the background task must be known to iOS before the app has finished starting
s, n = re.subn(
    r"^([ \t]*)(return super\.application\(\s*application,\s*didFinishLaunchingWithOptions:)",
    lambda m: f"{m[1]}ZaneNotices.start()\n{m[1]}{m[2]}", s, count=1, flags=re.M)
if n != 1:
    raise SystemExit("AppDelegate.swift has changed: no didFinishLaunching line found\n" + s)
imports = list(dict.fromkeys(re.findall(r"^import \w+$", ours, re.M)))
body = re.sub(r"^import \w+\n", "", ours, flags=re.M)
have = set(re.findall(r"^import \w+$", s, re.M))
f.write_text("".join(i + "\n" for i in imports if i not in have) + s + "\n" + body)
print(s)

# --- Info.plist ---
f = runner / "Info.plist"
p = plistlib.loads(f.read_bytes())
p.update({
    "CFBundleDisplayName": "Zanora",
    "CFBundleName": "Zanora",
    "NSPhotoLibraryUsageDescription": "To choose photos and videos to send or to use in the tools.",
    "NSPhotoLibraryAddUsageDescription": "To save your downloads to Photos.",
    "NSCameraUsageDescription": "To take a photo or video to send.",
    "NSMicrophoneUsageDescription": "To record voice messages.",
    "NSLocationWhenInUseUsageDescription": "To share your location in a chat.",
    "NSContactsUsageDescription": "To choose a contact to share in a chat.",
    "UIFileSharingEnabled": True,
    "LSSupportsOpeningDocumentsInPlace": True,
    "ITSAppUsesNonExemptEncryption": False,
    "LSApplicationQueriesSchemes": ["https", "whatsapp", "tg", "tel", "altstore", "sidestore"],
    "UIBackgroundModes": ["fetch", "audio"],
    "BGTaskSchedulerPermittedIdentifiers": ["online.zanebot.notices"],
    "UISupportedInterfaceOrientations": ["UIInterfaceOrientationPortrait", "UIInterfaceOrientationLandscapeLeft", "UIInterfaceOrientationLandscapeRight"],
})
f.write_bytes(plistlib.dumps(p))

# --- icon: one 1024 px picture, Xcode makes the other sizes ---
icons = runner / "Assets.xcassets" / "AppIcon.appiconset"
for old in icons.iterdir():
    old.unlink()
shutil.copy(root / "iphone" / "icon.png", icons / "icon.png")
(icons / "Contents.json").write_text(json.dumps({
    "images": [{"filename": "icon.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
    "info": {"author": "xcode", "version": 1}}))
print("iPhone project ready")
