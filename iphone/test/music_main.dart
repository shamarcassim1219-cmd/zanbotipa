// Only for the test on the pretend iPhone (.github/workflows/build.yml). Never part of the app.
import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:videosaver/core/lang.dart';
import 'package:videosaver/core/theme.dart';
import 'package:videosaver/music/ios_sound.dart';
import 'package:videosaver/music/music.dart';
import 'package:videosaver/music/music_api.dart';
import 'package:videosaver/music/music_page.dart';

void main() {
  final log = File('${Directory.systemTemp.path}/musictest.txt')..writeAsStringSync('begin\n');
  final since = Stopwatch()..start();
  void say(Object t) => log.writeAsStringSync('${since.elapsed.inSeconds}s $t\n', mode: FileMode.append, flush: true);
  runZonedGuarded(() => _run(say), (e, s) => say('ERROR $e\n${'$s'.split('\n').take(6).join('\n')}'), zoneSpecification: ZoneSpecification(print: (a, b, c, t) => say(t)));
}

Future<void> _run(void Function(Object) say) async {
  WidgetsFlutterBinding.ensureInitialized();
  await Lang.I.init();
  await ThemeCtl.I.init();
  final nav = GlobalKey<NavigatorState>();
  runApp(MaterialApp(navigatorKey: nav, theme: appTheme(), home: const MusicPageHome()));
  await Future<void>.delayed(const Duration(seconds: 5));
  await Music.I.start();
  final m = Music.I;
  void now() => say('at ${m.at} play ${m.playing} load ${m.loading} pos ${m.pos.value} dur ${m.dur} list ${m.queue.length} note ${m.note}');
  Future<void> wait(int n) async {
    for (var i = 0; i < n; i++) {
      await Future<void>.delayed(const Duration(seconds: 2));
      now();
    }
  }

  Song song(String i) => Song(id: i, title: 'Song $i', artist: 'Test', thumb: '');
  say('== two songs that are in the phone already');
  await m.play([song('testsong001'), song('testsong002'), song('testsong003')]);
  await wait(4);
  if (nav.currentState != null) openPlayer(nav.currentState!.context);
  say('== seek to 30 s');
  await m.seek(30000);
  await wait(3);
  say('== pause');
  await m.toggle();
  await wait(2);
  say('== play');
  await m.toggle();
  await wait(2);
  say('== 8D');
  m.setSound((s) => s.use('8D'));
  await wait(2);
  say('== Nightcore: faster');
  m.setSound((s) => s.use('Nightcore'));
  await wait(3);
  say('== mixed into the next one');
  m.setSound((s) => (s..use('Bass')..mix = 'cross').secs = 6);
  await m.seek(m.dur - 9000);
  await wait(6);
  say('== the end, then the next by itself');
  m.setSound((s) => (s..use('Flat')..on = false).mix = 'off');
  await m.seek(m.dur - 4000);
  await wait(5);
  say('kept ${await m.cacheSize()}');
  // a song that comes slowly: its beginning plays, the rest comes 6 s later
  final frag = File('${Directory.systemTemp.path}/frag.m4a').readAsBytesSync();
  final calls = <String, int>{};
  IosSound.fake = (id, to, head) async {
    final n = calls[id] = (calls[id] ?? 0) + 1;
    if (id == 'testvpn0001') throw const SongRefused('Sign in to confirm you are not a bot');
    if (id == 'testnet0001') { // the line is gone two times, then it is back
      if (n < 3) throw const SocketException('no line');
      await to.writeAsBytes(frag, flush: true);
      return true;
    }
    if (id == 'testslow004') { // the line breaks in the middle of the song
      if (n == 1) {
        await to.writeAsBytes(frag.sublist(0, frag.length ~/ 2), flush: true);
        await head(30000);
        await Future<void>.delayed(const Duration(seconds: 3));
        throw const SocketException('cut off');
      }
      await to.writeAsBytes(frag, flush: true);
      return true;
    }
    if (!id.startsWith('testslow')) return false;
    final cut = frag.length * 5 ~/ 10;
    await to.writeAsBytes(frag.sublist(0, cut), flush: true);
    await head(30000);
    await Future<void>.delayed(Duration(seconds: id.endsWith('1') ? 6 : 14));
    if (id.endsWith('3')) throw StateError('the rest does not come');
    await to.writeAsBytes(frag.sublist(cut), mode: FileMode.append, flush: true);
    return true;
  };
  say('== slow song: starts early, goes on past the middle by itself');
  await m.play([song('testslow001'), song('testsong001')]);
  await wait(11);
  say('== slow song: seek to a place that is not here yet');
  await m.play([song('testslow002'), song('testsong001')]);
  await wait(2);
  await m.seek(24000);
  await wait(8);
  say('== slow song: the rest never comes');
  await m.play([song('testslow003'), song('testsong001')]);
  await wait(12);
  say('== no line at first: starts by itself');
  await m.play([song('testnet0001'), song('testsong001')]);
  await wait(7);
  say('== the line breaks in the middle: goes on past 15 s without a stop');
  await m.play([song('testslow004'), song('testsong001')]);
  await wait(11);
  say('== a VPN server that is refused');
  await m.play([song('testvpn0001'), song('testsong001')]);
  await wait(3);
  say('== the net');
  try {
    final l = await MusicApi.songs('bathiya santhush');
    say('search ${l.length} ${l.firstOrNull?.title}');
  } catch (e) {
    say('search failed $e');
  }
  for (final id in ['dQw4w9WgXcQ', 'jNQXAC9IVRw', 'kJQP7kiw5Fk']) {
    say('== $id');
    await m.play([song(id)]);
    await wait(8);
  }
  say('done');
}
