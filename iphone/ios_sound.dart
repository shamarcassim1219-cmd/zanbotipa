import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:youtube_explode_dart/youtube_explode_dart.dart';

/// Only in the iPhone app: finds the sound of a song and puts it in the app's cache, where ZaneMusic.swift plays it.
/// On Android MusicStreams.kt does this.
class IosSound {
  static const _ch = MethodChannel('zane/music/find');
  static bool _on = false;

  static void start() {
    if (_on) return;
    _on = true;
    _ch.setMethodCallHandler((c) async {
      final a = c.arguments as Map;
      if (c.method != 'find') throw MissingPluginException();
      try {
        await _get('${a['id']}', File('${a['path']}'), a['low'] == true).timeout(const Duration(seconds: 75));
        return true;
      } on SocketException {
        throw PlatformException(code: 'net');
      } on TimeoutException {
        throw PlatformException(code: 'net');
      } catch (e) {
        if ('$e'.contains('SocketException') || '$e'.contains('Failed host lookup')) throw PlatformException(code: 'net');
        // ignore: avoid_print
        assert(() { print('ZaneMusic find $e'); return true; }());
        throw PlatformException(code: 'song');
      }
    });
  }

  static Future<void> _get(String id, File to, bool low) async {
    final yt = YoutubeExplode();
    try {
      Object? last;
      for (final c in [YoutubeApiClient.androidSdkless, YoutubeApiClient.ios, YoutubeApiClient.androidVr]) {
        try {
          final m = await yt.videos.streamsClient.getManifest(id, ytClients: [c], requireWatchPage: false);
          // the iPhone plays AAC (mp4), not the other kind
          final l = m.audioOnly.where((s) => s.container.name == 'mp4' && s.tag != 139).toList()..sort((a, b) => a.bitrate.compareTo(b.bitrate));
          if (l.isEmpty) continue;
          final f = to.openWrite();
          try {
            await f.addStream(yt.videos.streamsClient.get(low ? l.first : l.last));
          } finally {
            await f.close();
          }
          if (await to.length() < 20000) throw const FileSystemException('empty');
          return;
        } on SocketException {
          rethrow;
        } catch (e) {
          last = e;
        }
      }
      throw last ?? StateError('no sound');
    } finally {
      yt.close();
    }
  }
}
