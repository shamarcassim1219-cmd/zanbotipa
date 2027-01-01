#!/bin/bash
# Do notifications of messages come on an iPhone? The app asks a pretend server on this machine; what stands in the notification
# centre afterwards is written down. Only for this check: quiet permission and plain http.
set -uo pipefail
F=ios/Runner/ZaneNative.swift; [ -f $F ] || F=$(grep -rl "final class ZaneNotices" ios | head -1)
python3 - "$F" <<'P'
import sys
f=sys.argv[1]; s=open(f).read()
def r(a,b):
    global s
    assert a in s,a; s=s.replace(a,b)
r('"https://bot.zanebot.online"','"http://127.0.0.1:8099"')
r('  static func start() {\n','''  static func start() {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge, .provisional]) { ok, _ in print("ZT allowed \\(ok)") }
    Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { _ in
      UNUserNotificationCenter.current().getDeliveredNotifications { l in
        let text = l.map { n in let c = n.request.content; return "\\(c.title) | \\(c.body.replacingOccurrences(of: "\\n", with: " / ")) | \\(c.categoryIdentifier) | \\(c.attachments.count) photo | \\(c.userInfo["open"] ?? "")" }.sorted().joined(separator: "\\n")
        try? text.write(to: FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("zt.txt"), atomically: true, encoding: .utf8)
      }
    }
''')
open(f,'w').write(s)
P
/usr/libexec/PlistBuddy -c 'Add :NSAppTransportSecurity dict' -c 'Add :NSAppTransportSecurity:NSAllowsArbitraryLoads bool true' ios/Runner/Info.plist
rm -rf build/ios/iphonesimulator/Runner.app
for go in 1 2 3; do # Xcode sometimes does not answer in time ("No Xcode build settings have been found")
  flutter build ios --simulator --debug 2>&1 | tail -3
  [ -d build/ios/iphonesimulator/Runner.app ] && break; sleep 15
done
python3 iphone/test/wa_server.py & W=$!
xcrun simctl terminate "$1" "$2"; xcrun simctl install "$1" build/ios/iphonesimulator/Runner.app
K=$(printf 'a%.0s' $(seq 48))
xcrun simctl launch "$1" "$2" -zane.notices.ready YES -zane.wa "{n=94711234567;key=$K;device=\"phone-1\";}"
# a busy Mac needs more than a minute for the first picture of the app: wait until it has asked, then a little for the photos
for i in $(seq 1 60); do grep -q "wapush/face" /tmp/wa_asked.txt 2>/dev/null && break; sleep 3; done
sleep 25; D=$(xcrun simctl get_app_container "$1" "$2" data)/Documents/zt.txt
{ echo "== open"; cat "$D"; echo; echo "== asked"; cat /tmp/wa_asked.txt; } > /tmp/shot/wa.txt
: > /tmp/wa_asked.txt; xcrun simctl launch "$1" com.apple.Preferences; sleep 25
{ echo "== in the background"; cat "$D"; echo; echo "== asked"; cat /tmp/wa_asked.txt; } >> /tmp/shot/wa.txt
kill $W; cat /tmp/shot/wa.txt; grep -q "Nimali" /tmp/shot/wa.txt && echo WA-OK >> /tmp/shot/wa.txt
