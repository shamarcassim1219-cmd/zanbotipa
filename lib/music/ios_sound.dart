import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:youtube_explode_dart/youtube_explode_dart.dart';

/// YouTube does not give songs to this internet address (a VPN server that very many people use).
class SongRefused implements Exception {
  final String why;
  const SongRefused(this.why);
  @override
  String toString() => 'refused: $why';
}

/// Only in the iPhone app: finds the sound of a song and puts it in the app's cache, where ZaneMusic.swift plays it.
/// On Android MusicStreams.kt (NewPipeExtractor) does this; YouTube is asked in the same way here.
class IosSound {
  static const _ch = MethodChannel('zane/music/find');
  static bool _on = false;

  /// Only for the test: gives the song instead of YouTube.
  @visibleForTesting
  static Future<bool> Function(String id, File to, Future<void> Function(int ms) head)? fake;

  static void start() {
    if (_on) return;
    _on = true;
    _ch.setMethodCallHandler((c) async {
      final a = c.arguments as Map;
      if (c.method != 'find') throw MissingPluginException();
      final id = '${a['id']}', to = File('${a['path']}');
      Future<void> head(int ms) => _ch.invokeMethod<void>('head', {'id': id, 'ms': ms}).catchError((_) {});
      try {
        if (fake != null && await fake!(id, to, head)) return true;
        await _get(id, to, a['low'] == true, head);
        return true;
      } catch (e) {
        _say('$id: $e');
        throw PlatformException(code: e is SongRefused ? 'vpn' : _isNet(e) ? 'net' : 'song', message: '$e');
      }
    });
  }

  static void _say(String t) {
    // ignore: avoid_print
    assert(() { print('ZaneMusic find $t'); return true; }());
  }

  static bool _isNet(Object e) => e is SocketException || e is TimeoutException || e is HandshakeException || '$e'.contains('Failed host lookup');

  // ---- YouTube, asked like its own app for Apple Vision: the one that gives whole songs without a login ----
  static const _version = '1.04', _model = 'RealityDevice17,1', _os = '26.6.0.23O770';
  static const _ua = 'com.google.visionos.youtube/$_version($_model; U; CPU visionOS 26_6_0 like Mac OS X; GB)';
  static final _http = HttpClient()
    ..connectionTimeout = const Duration(seconds: 15)
    ..idleTimeout = const Duration(seconds: 20)
    ..userAgent = null;
  static String _visitor = '';
  static DateTime _visitorAt = DateTime(2000);

  static Future<Map> _post(String url, Map<String, Object?> more) async {
    final q = await _http.postUrl(Uri.parse(url)).timeout(const Duration(seconds: 20));
    q.headers
      ..set('User-Agent', _ua)
      ..set('X-Goog-Api-Format-Version', '2')
      ..contentType = ContentType.json;
    q.add(utf8.encode(jsonEncode({
      'context': {
        'client': {
          'clientName': 'VISIONOS', 'clientVersion': _version, 'clientScreen': 'WATCH', 'platform': 'MOBILE',
          if (_visitor.isNotEmpty) 'visitorData': _visitor,
          'deviceMake': 'Apple', 'deviceModel': _model, 'osName': 'visionOS', 'osVersion': _os, 'hl': 'en-GB', 'gl': 'LK', 'utcOffsetMinutes': 0,
        },
        'request': {'internalExperimentFlags': const <Object>[], 'useSsl': true},
        'user': {'lockedSafetyMode': false},
      },
      ...more,
    })));
    final r = await q.close().timeout(const Duration(seconds: 20));
    final t = await r.transform(utf8.decoder).join().timeout(const Duration(seconds: 20));
    if (r.statusCode == 403 || r.statusCode == 429) throw SongRefused('${r.statusCode}');
    if (r.statusCode != 200) throw HttpException('youtube ${r.statusCode}');
    return jsonDecode(t) as Map;
  }

  static final _rnd = Random();
  static String _word(int n) => List.generate(n, (_) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[_rnd.nextInt(64)]).join();

  /// (address, bytes, milliseconds)
  static Future<(Uri, int, int)> _find(String id, bool low) async {
    if (_visitor.isEmpty || DateTime.now().difference(_visitorAt).inHours >= 4) {
      _visitor = '';
      _visitor = '${((await _post('https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false', const {}))['responseContext'] as Map?)?['visitorData'] ?? ''}';
      _visitorAt = DateTime.now();
    }
    final j = await _post('https://youtubei.googleapis.com/youtubei/v1/player?prettyPrint=false&t=${_word(12)}&id=$id', {'videoId': id, 'cpn': _word(16), 'contentCheckOk': true, 'racyCheckOk': true});
    final st = (j['playabilityStatus'] as Map?) ?? const {};
    if (st['status'] != 'OK') {
      _visitor = ''; // a new one next time
      if (st['status'] == 'LOGIN_REQUIRED' && '${st['reason']}'.contains('bot')) throw SongRefused('${st['reason']}');
      throw StateError('${st['status']} ${st['reason'] ?? ''}');
    }
    if ((j['videoDetails'] as Map?)?['videoId'] != id) throw StateError('another song');
    // the iPhone plays AAC (mp4), not the other kind
    final l = [
      for (final f in ((j['streamingData'] as Map?)?['adaptiveFormats'] as List? ?? const []).cast<Map>())
        if ('${f['mimeType']}'.startsWith('audio/mp4') && '${f['mimeType']}'.contains('mp4a') && f['url'] != null && f['isDrc'] != true && (f['audioTrack'] as Map?)?['audioIsDefault'] != false) f,
    ]..sort((a, b) => ((a['bitrate'] as num?) ?? 0).compareTo((b['bitrate'] as num?) ?? 0));
    if (l.isEmpty) throw StateError('no sound');
    final f = low ? l.first : l.last;
    return (Uri.parse('${f['url']}'), int.tryParse('${f['contentLength']}') ?? 0, int.tryParse('${f['approxDurationMs']}') ?? 0);
  }

  static Future<Uint8List> _piece(Uri u, int from, int to) async {
    for (var go = 0;; go++) {
      try {
        final q = await _http.getUrl(u).timeout(const Duration(seconds: 20));
        q.headers
          ..set('User-Agent', _ua)
          ..set('Accept-Encoding', 'identity')
          ..set('Range', 'bytes=$from-$to');
        final r = await q.close().timeout(const Duration(seconds: 20));
        if (r.statusCode != 206 && !(r.statusCode == 200 && from == 0)) {
          unawaited(r.drain<void>().catchError((_) {}));
          throw HttpException('sound ${r.statusCode}');
        }
        final b = BytesBuilder(copy: false);
        await for (final x in r.timeout(const Duration(seconds: 20))) {
          b.add(x);
        }
        if (b.length < to - from + 1) throw const SocketException('cut off');
        return b.takeBytes();
      } catch (e) {
        if (go >= 4 || (e is HttpException && e.message.startsWith('sound 4'))) rethrow;
        await Future<void>.delayed(Duration(milliseconds: 500 * (go + 1)));
      }
    }
  }

  static const _first = 400 << 10, _next = 900 << 10; // small pieces: one long one is slowed down by YouTube

  static Future<void> _get(String id, File to, bool low, Future<void> Function(int ms) head) async {
    Object? why;
    var at = 0, whole = 0; // after a fault it goes on where it was
    for (var go = 0; go < 4; go++) {
      final was = at;
      try {
        final (u, size, ms) = await _find(id, low);
        if (size < 20000) throw StateError('no size');
        if (size != whole) at = 0;
        whole = size;
        final f = await to.open(mode: at == 0 ? FileMode.write : FileMode.append);
        try {
          Future<Uint8List> ask(int from) => _piece(u, from, min(size, from + (from == 0 ? _first : _next)) - 1);
          if (at > 0) await f.setPosition(at);
          var now = ask(at);
          while (at < size) {
            final b = await now;
            final next = at + b.length;
            if (next < size) {
              now = ask(next)..ignore(); // the one after is on its way while this one is written
            }
            await f.writeFrom(b);
            await f.flush();
            if (at == 0 && next < size) unawaited(head(ms));
            at = next;
          }
        } finally {
          await f.close();
        }
        return;
      } catch (e) {
        why = e;
        if (at > was) go = 0; // it came further: that counts as a new start
        _say('$id try ${go + 1}: $e');
        if (e is SocketException && '$e'.contains('Failed host lookup')) break; // no internet
        if (e is SongRefused && go > 0) break; // asked again once, as somebody new
        if (e is StateError) break; // this song is not given this way: asking again does not help
      }
    }
    if (why != null && _isNet(why)) throw why;
    try {
      await _other(id, to, low).timeout(const Duration(seconds: 30));
    } catch (e) {
      throw why ?? e;
    }
  }

  /// The second way, when the first one is refused.
  static Future<void> _other(String id, File to, bool low) async {
    final yt = YoutubeExplode();
    try {
      final m = await yt.videos.streamsClient.getManifest(id, ytClients: [YoutubeApiClient.androidSdkless], requireWatchPage: false);
      final l = m.audioOnly.where((s) => s.container.name == 'mp4' && s.tag != 139).toList()..sort((a, b) => a.bitrate.compareTo(b.bitrate));
      if (l.isEmpty) throw StateError('no sound');
      final f = to.openWrite();
      try {
        await f.addStream(yt.videos.streamsClient.get(low ? l.first : l.last));
      } finally {
        await f.close();
      }
      if (await to.length() < 20000) throw const FileSystemException('empty');
    } finally {
      yt.close();
    }
  }
}
