// Only for the test on the pretend iPhone (.github/workflows/build.yml). Never part of the app.
// Songs with the screen off: the big pieces of sound that a locked iPhone asks for, and the app in the background.
import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:videosaver/core/account_api.dart';
import 'package:videosaver/core/lang.dart';
import 'package:videosaver/core/theme.dart';
import 'package:videosaver/music/ios_sound.dart';
import 'package:videosaver/music/music.dart';
import 'package:videosaver/music/music_api.dart';
import 'package:videosaver/music/music_page.dart';
import 'package:videosaver/music/taste.dart';

void main() {
  final old = Platform.environment['ZOLD'] == '1';
  final log = File('${Directory.systemTemp.path}/${old ? 'lock-old' : 'lock-new'}.txt')..writeAsStringSync('begin\n');
  final since = Stopwatch()..start();
  void say(Object t) => log.writeAsStringSync('${since.elapsed.inSeconds}s $t\n', mode: FileMode.append, flush: true);
  runZonedGuarded(() => _run(say, old), (e, s) => say('ERROR $e\n${'$s'.split('\n').take(6).join('\n')}'), zoneSpecification: ZoneSpecification(print: (a, b, c, t) => say(t)));
}

Future<void> _run(void Function(Object) say, bool old) async {
  WidgetsFlutterBinding.ensureInitialized();
  await Lang.I.init();
  await ThemeCtl.I.init();
  await AccountApi.I.init();
  final nav = GlobalKey<NavigatorState>();
  runApp(MaterialApp(navigatorKey: nav, debugShowCheckedModeBanner: false, theme: appTheme(), home: const MusicPageHome()));
  await Future<void>.delayed(const Duration(seconds: 5));
  await Music.I.start();
  final m = Music.I;
  const ch = MethodChannel('zane/music');
  Future<Map?> probe([Map<String, Object> a = const {}]) => ch.invokeMapMethod<String, Object?>('probe', a);
  var last = -1;
  Future<void> wait(int n) async {
    for (var i = 0; i < n; i++) {
      await Future<void>.delayed(const Duration(seconds: 2));
      final s = await ch.invokeMapMethod<String, Object?>('state'), p = await probe();
      final pos = (s!['pos'] as num).toInt();
      say('${pos == last ? 'STILL ' : ''}at ${s['at']} play ${s['play']} load ${s['load']} pos $pos | piece ${p!['piece']} runs ${p['runs']} back ${p['back']} saved ${p['saved']}');
      last = pos;
    }
  }

  Song song(String i) => Song(id: i, title: 'Song $i', artist: 'Test', thumb: '');
  final three = [song('testsong001'), song('testsong002'), song('testsong003')];
  await probe({'old': old});
  say('== plays');
  await m.play(three);
  await wait(3);
  say(await probe() ?? '');
  say('== big pieces, as with the screen off');
  await probe({'big': 0.093});
  await wait(4);
  await m.toggle();
  await Future<void>.delayed(const Duration(seconds: 1));
  await m.toggle();
  await wait(4);
  say(await probe() ?? '');
  say('== big pieces, 1.22 times faster');
  m.setSound((s) => s.use('Nightcore'));
  await wait(5);
  say('== big pieces, 8D');
  m.setSound((s) => s.use('8D'));
  await wait(3);
  m.setSound((s) => (s..use('Flat')..on = false).mix = 'off');
  if (old) return say('done');

  final frag = File('${Directory.systemTemp.path}/frag.m4a').readAsBytesSync();
  IosSound.fake = (id, to, head) async {
    if (!id.startsWith('testslow')) return false;
    final cut = frag.length ~/ 2;
    await to.writeAsBytes(frag.sublist(0, cut), flush: true);
    await head(30000);
    await Future<void>.delayed(const Duration(seconds: 6));
    await to.writeAsBytes(frag.sublist(cut), mode: FileMode.append, flush: true);
    return true;
  };
  say('== BACK: another app is in front, one song after the other');
  await m.play([song('testsong001'), song('testslow001'), song('testsong002'), song('testsong003')]);
  await m.seek(35000);
  await wait(55);
  say('== a voice message is heard: the song stops');
  await const MethodChannel('vidro/native').invokeMethod('speaker');
  await wait(2);
  await m.toggle();
  await wait(3);
  say('== FRONT');
  await wait(3);
  try {
    final l = [for (final q in const ['sinhala songs', 'yohani', 'wayo', 'sanuka']) ...(await MusicApi.songs(q)).take(4)];
    for (final (i, s) in l.indexed) {
      if (i.isEven) m.like(s);
      Taste.I.add(s, 200000, fresh: true);
    }
    m.recent = [...l.reversed, ...m.recent];
    m.lists.addAll([MyList('Road trip', l.take(6).toList()), MyList('Night', l.skip(8).toList())]);
  } catch (e) {
    say('tour $e');
  }
  for (var t = 0; t < 5; t++) {
    nav.currentState!.pushAndRemoveUntil(MaterialPageRoute<void>(builder: (_) => MusicPageHome(tab: t)), (_) => false);
    await Future<void>.delayed(const Duration(seconds: 12));
    say('TOUR $t');
    await Future<void>.delayed(const Duration(seconds: 8));
  }
  unawaited(openPlayer(nav.currentState!.context));
  await Future<void>.delayed(const Duration(seconds: 4));
  say('TOUR 5');
  await Future<void>.delayed(const Duration(seconds: 8));
  say('done');
}
