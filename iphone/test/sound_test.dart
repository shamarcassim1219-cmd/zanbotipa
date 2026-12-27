// On GitHub's Mac: asks YouTube for one real song, once as usual and once as if the file stopped in the middle (as with many VPNs).
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:videosaver/music/ios_sound.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('a song goes on another way', () async {
    HttpOverrides.global = null;
    IosSound.start();
    final m = TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger, c = const StandardMethodCodec();
    final heads = <String>[];
    m.setMockMethodCallHandler(const MethodChannel('zane/music/find'), (x) async { heads.add('${x.arguments}'); return null; });
    Future<Object?> find(String path) async {
      Object? out;
      await m.handlePlatformMessage('zane/music/find', c.encodeMethodCall(MethodCall('find', {'id': 'dQw4w9WgXcQ', 'path': path, 'low': false})), (d) {
        try { out = c.decodeEnvelope(d!); } catch (e) { out = e; }
      });
      return out;
    }
    // ignore: avoid_print
    void say(String t) => print('SOUNDTEST $t');
    for (final (name, cut) in const [('usual', false), ('cut', true), ('again', true)]) {
      IosSound.testCut = cut;
      heads.clear();
      final f = File('/tmp/song_$name${cut ? '.aac' : '.m4a'}'), w = Stopwatch()..start();
      final r = await find(f.path);
      say('$name: $r, ${f.existsSync() ? f.lengthSync() : 0} bytes, ${w.elapsedMilliseconds} ms, heads $heads');
    }
    expect(IosSound.soundOf('#EXTM3U\n#EXT-X-MEDIA:URI="https://a/1",TYPE=AUDIO,GROUP-ID="233",NAME="x",DEFAULT=YES\n#EXT-X-MEDIA:URI="https://a/2",TYPE=AUDIO,GROUP-ID="234",NAME="x",DEFAULT=YES'), 'https://a/2');
  }, timeout: const Timeout(Duration(minutes: 5)));
}
