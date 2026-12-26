import AVFoundation
import Flutter
import MediaPlayer
import Network
import UIKit

/// The music of the iPhone: the same channels as MusicService.kt on Android, so the pages are the same. The address of a song is
/// looked up in Dart (ios_sound.dart), the whole song is kept in the app's cache, and the phone's own sound engine plays it: that is
/// how it goes on with the screen off, and how the sounds (bass, 8D, speed) and the mixing of two songs work.
final class ZaneMusic: NSObject, FlutterStreamHandler {
  private static var shared: ZaneMusic?

  static func register(with registrar: FlutterPluginRegistrar) {
    let me = ZaneMusic(FlutterMethodChannel(name: "zane/music/find", binaryMessenger: registrar.messenger()))
    shared = me
    FlutterMethodChannel(name: "zane/music", binaryMessenger: registrar.messenger()).setMethodCallHandler { me.call($0, $1) }
    FlutterEventChannel(name: "zane/music/events", binaryMessenger: registrar.messenger()).setStreamHandler(me)
  }

  /// Something else in the app is heard now.
  static func quiet() {
    guard let me = shared, me.want else { return }
    me.hold()
    me.send()
  }

  /// One of the two players: while one song ends the other one already starts.
  private final class Deck {
    let node = AVAudioPlayerNode(), pace = AVAudioUnitTimePitch(), cut = AVAudioUnitEQ(numberOfBands: 1), out = AVAudioMixerNode()
    var file: AVAudioFile?
    var id = ""
    var turn = 0            // goes up with every start: the end of an older start is not listened to
    var from: Double = 0    // seconds: where this start began
    var held: Double = 0    // seconds: the place while it does not play
    var whole: Double = 0   // more than 0: only the beginning of the song is here, and this is how long all of it is
    var broken = false      // the rest does not come
    // Without special sounds the phone's own player plays the file (a queue: the next song waits in it already). iOS keeps that one
    // going by itself with the screen off, also when it lets the app do nothing for a while.
    var plain = false
    var line: AVQueuePlayer?
    var items: [(item: AVPlayerItem, song: String, part: Bool)] = [] // in the order they are played
    var here: Double { file.map { Double($0.length) / $0.processingFormat.sampleRate } ?? 0 }
    var length: Double { whole > 0 ? max(whole, here) : here }
    var now: Double {
      if plain {
        if let c = line?.currentItem, let i = items.firstIndex(where: { $0.item === c }), items[i].song == id, c.status == .readyToPlay, line?.rate ?? 0 > 0 {
          let t = c.currentTime().seconds
          if t.isFinite, t > 0.05 || from < 0.05 { held = min(max(0, t), max(length, 0.1)) }
        }
        return held
      }
      if node.isPlaying, let t = node.lastRenderTime, t.isSampleTimeValid, let p = node.playerTime(forNodeTime: t) {
        held = min(max(0, from + Double(max(0, p.sampleTime)) / p.sampleRate), max(length, 0.1))
      }
      return held
    }
  }

  private let find: FlutterMethodChannel
  private var engine = AVAudioEngine()
  private var decks = [Deck(), Deck()]
  private var bus = AVAudioMixerNode(), eq = AVAudioUnitEQ(numberOfBands: 6), hall = AVAudioUnitReverb(), round = AVAudioMixerNode()
  private var built = false
  private var d = 0                          // the deck of the song that plays
  private var songs: [[String: Any]] = []
  private var at = 0, loop = 0
  private var want = false, loading = false, ended = false
  private var mixing = false, mixFrom = 0.0, mixFor = 0.0
  private var fx: [String: Any] = [:]
  private var angle = 0.0
  private var sink: FlutterEventSink?
  private var timer: Timer?, beats = 0
  private var again = 0                      // how often a song was asked for again after the line broke
  private var redo: DispatchWorkItem?
  private var asked: [String: [(URL?, String) -> Void]] = [:]
  private var heads: [String: Double] = [:]  // songs whose beginning is here already, and how long they are
  private var cover: (String, MPMediaItemArtwork)?
  private let work = DispatchQueue(label: "zane.music")
  private let net = NWPathMonitor()
  private var paid = false                   // mobile data
  private lazy var folder: URL = {
    let u = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("zane-music", isDirectory: true)
    try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
    for f in (try? FileManager.default.contentsOfDirectory(at: u, includingPropertiesForKeys: nil)) ?? [] where f.lastPathComponent.contains(".part") || f.pathExtension == "aac" { try? FileManager.default.removeItem(at: f) }
    // some ways to sign the app lock its files as soon as the phone is locked: then a song could not be read any further with the screen off
    Self.open(u)
    for f in (try? FileManager.default.contentsOfDirectory(at: u, includingPropertiesForKeys: nil)) ?? [] { Self.open(f) }
    return u
  }()
  private static func open(_ u: URL) { try? FileManager.default.setAttributes([.protectionKey: FileProtectionType.none], ofItemAtPath: u.path) }

  init(_ find: FlutterMethodChannel) {
    self.find = find
    super.init()
    find.setMethodCallHandler { [weak self] c, result in
      if c.method == "head", let self, let a = c.arguments as? [String: Any], let song = a["id"] as? String, self.asked[song] != nil {
        self.heads[song] = max(1, ((a["ms"] as? NSNumber)?.doubleValue ?? 0) / 1000)
        self.early()
      }
      result(nil)
    }
    net.pathUpdateHandler = { [weak self] p in DispatchQueue.main.async { self?.paid = p.isExpensive } }
    net.start(queue: DispatchQueue(label: "zane.music.net"))
    let c = NotificationCenter.default
    c.addObserver(self, selector: #selector(interrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
    c.addObserver(self, selector: #selector(route(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
    c.addObserver(self, selector: #selector(changed(_:)), name: .AVAudioEngineConfigurationChange, object: nil)
    c.addObserver(self, selector: #selector(reset), name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
    c.addObserver(self, selector: #selector(itemEnd(_:)), name: .AVPlayerItemDidPlayToEndTime, object: nil)
    c.addObserver(self, selector: #selector(itemEnd(_:)), name: .AVPlayerItemFailedToPlayToEndTime, object: nil)
    buttons()
  }

  // MARK: - from the pages

  func onListen(withArguments arguments: Any?, eventSink events: @escaping FlutterEventSink) -> FlutterError? {
    sink = events
    send()
    return nil
  }

  func onCancel(withArguments arguments: Any?) -> FlutterError? {
    sink = nil
    return nil
  }

  private func call(_ c: FlutterMethodCall, _ result: @escaping FlutterResult) {
    let a = c.arguments as? [String: Any] ?? [:]
    let list = a["songs"] as? [[String: Any]] ?? []
    func int(_ k: String, _ or: Int) -> Int { (a[k] as? NSNumber)?.intValue ?? or }
    switch c.method {
    case "set":
      songs = list
      loop = loop == 2 ? 2 : loop
      open(min(max(0, int("at", 0)), max(0, list.count - 1)), at: Double(int("pos", 0)) / 1000, play: a["play"] as? Bool ?? true)
    case "play":
      if ended { open(0, at: 0, play: true) } else if decks[d].file == nil || decks[d].id != id { open(at, at: decks[d].id == id ? decks[d].held : 0, play: true) } else { want = true; go() }
    case "pause": hold()
    case "seek": seek(Double(int("ms", 0)) / 1000)
    case "jump": open(min(max(0, int("at", 0)), max(0, songs.count - 1)), at: 0, play: true)
    case "add":
      let i = min(max(0, int("at", songs.count)), songs.count)
      songs.insert(contentsOf: list, at: i)
      unqueue()
      ahead()
    case "tail":
      songs = Array(songs.prefix(at + 1)) + list
      unqueue()
      ahead()
    case "remove":
      let i = int("at", -1)
      if i > at, i < songs.count { songs.remove(at: i) }
      unqueue()
      ahead()
    case "repeat":
      loop = int("mode", 0)
      unqueue()
      ahead()
    case "sound":
      fx = a
      sound()
    case "stop":
      hold()
      songs = []
    case "state":
      var s = state()
      s["songs"] = songs
      return result(s)
    case "notes": return result(notes)
    #if DEBUG
    case "probe": return result(probe(a))
    #endif
    case "localAsk": return result(false)
    case "local": return result([])
    case "cacheSize":
      work.async { let n = self.kept().reduce(0) { $0 + $1.2 }; DispatchQueue.main.async { result(n) } }
      return
    case "cacheClear":
      let now = id
      work.async { for (u, _, _) in self.kept() where !u.lastPathComponent.hasPrefix(now.isEmpty ? "-" : now) { try? FileManager.default.removeItem(at: u) }; DispatchQueue.main.async { result(true) } }
      return
    default: return result(FlutterMethodNotImplemented)
    }
    result(true)
    send()
  }

  private var id: String { at < songs.count ? songs[at]["id"] as? String ?? "" : "" }

  private func state() -> [String: Any] {
    let k = decks[d], here = k.id == id
    let ms = (at < songs.count ? (songs[at]["ms"] as? NSNumber)?.intValue : 0) ?? 0
    return ["at": at, "id": id, "count": songs.count, "play": want && !ended, "load": want && loading, "end": ended,
            "pos": here && !loading ? Int(k.now * 1000) : 0, "dur": here && k.file != nil ? Int(k.length * 1000) : ms, "repeat": loop]
  }

  private func send(_ more: [String: Any] = [:]) {
    sink?(state().merging(more) { $1 })
    lockScreen()
  }

  // MARK: - playing

  private func open(_ i: Int, at sec: Double, play: Bool) {
    guard i < songs.count else { return }
    stopMix()
    redo?.cancel()
    if i != at || songs[i]["id"] as? String != decks[d].id { again = 0 }
    at = i
    want = play
    ended = false
    loading = true
    decks[d].turn += 1
    decks[d].node.stop()
    clear(decks[d])
    decks[d].file = nil
    decks[d].whole = 0
    decks[d].broken = false
    decks[d].held = sec
    let song = id
    decks[d].id = song
    note("open \(i + 1)/\(songs.count) \(song)\(play ? "" : " (paused)")\(sec > 0 ? " at \(Int(sec))s" : "")")
    awake(play)
    if play { _ = start() } // the sound stays open while the song comes, so that the phone does not put the app to sleep
    beat()
    fetch(song)
    early()
  }

  private func fetch(_ song: String) {
    file(song) { [weak self] url, why in
      guard let self else { return }
      let k = self.decks[self.d]
      guard self.id == song, k.id == song, self.loading || k.whole > 0 else { return }
      guard let url, let f = try? AVAudioFile(forReading: url), f.length > 0 else {
        if let url { try? FileManager.default.removeItem(at: url) }
        if self.loading, k.whole == 0 { return self.fail(url == nil ? why : "song") }
        // its beginning plays: the rest is asked for again until it comes, what is here plays on meanwhile
        guard self.again < (why == "net" ? 8 : 4) else {
          k.broken = true
          if self.loading { self.fail("song") } // it waits at the end of what is here
          return
        }
        self.again += 1
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { if self.id == song, k.id == song, k.whole > 0 { self.fetch(song) } }
        return
      }
      self.again = 0
      if self.loading {
        self.loading = false
        self.put(f, song, k, k.held)
        if self.want { self.go() }
      } else { self.rest(f, k) }
      self.ahead()
      self.send()
    }
  }

  private func fail(_ why: String) {
    note("FAIL \(why), try \(again)")
    // the VPN changes its server or the signal is gone for a moment: the song goes on by itself when the line is back
    if why == "net", want, again < 8 {
      again += 1
      let song = id, sec = decks[d].held
      let w = DispatchWorkItem { [weak self] in
        guard let self, self.id == song, !self.want else { return }
        self.open(self.at, at: sec, play: true)
      }
      redo?.cancel()
      redo = w
      DispatchQueue.main.asyncAfter(deadline: .now() + min(15, 2 * Double(again)), execute: w)
    }
    loading = false
    want = false
    awake(true) // time to put the next song there, also with the screen off
    send(["err": why])
  }

  /// The beginning of the song is enough to start: the rest is put behind it when it comes.
  private func early() {
    let song = id
    guard loading, let long = heads[song], decks[d].id == song, decks[d].file == nil else { return }
    let part = folder.appendingPathComponent(song + ".part"), aac = folder.appendingPathComponent(song + ".part.caf")
    work.async {
      let made = (try? AacFile.make(from: part, to: aac)) != nil
      if made { Self.open(aac) }
      let f = made ? try? AVAudioFile(forReading: aac) : nil
      DispatchQueue.main.async {
        let k = self.decks[self.d]
        guard let f, self.id == song, k.id == song, self.loading, k.file == nil else { return }
        let has = Double(f.length) / f.processingFormat.sampleRate
        guard has > 4, k.held < has - 3 else { return } // it starts at a later place: that waits for all of it
        self.loading = false
        self.put(f, song, k, k.held)
        k.whole = max(long, has)
        if self.want { self.go() }
        self.send()
      }
    }
  }

  /// All of the song is here now, while its beginning plays.
  private func rest(_ f: AVAudioFile, _ k: Deck) {
    guard let old = k.file else { return }
    let from = old.length
    if k.plain, f.length > from, let l = k.line {
      // it waits behind the beginning, and starts where that one ends
      let item = AVPlayerItem(url: f.url)
      item.seek(to: CMTime(value: from, timescale: CMTimeScale(f.processingFormat.sampleRate)), toleranceBefore: .zero, toleranceAfter: .zero, completionHandler: nil)
      if l.currentItem != nil, l.canInsert(item, after: nil) {
        l.insert(item, after: nil)
        k.items.append((item, k.id, false))
        k.file = f
        k.whole = 0
        note("rest is here")
        return
      }
    }
    guard !k.plain, f.length > from, f.processingFormat == old.processingFormat else {
      let sec = k.now
      put(f, k.id, k, sec)
      if want { go() }
      return
    }
    k.turn += 1 // the end of the beginning is not the end of the song
    listen(k, f, from)
    k.file = f
    k.whole = 0
  }

  private func put(_ f: AVAudioFile, _ song: String, _ k: Deck, _ sec: Double) {
    build()
    k.turn += 1
    k.node.stop()
    clear(k)
    k.plain = simple
    k.file = f
    k.whole = 0
    k.broken = false
    k.id = song
    if k.plain { return place(k, sec) }
    engine.disconnectNodeOutput(k.node)
    engine.disconnectNodeOutput(k.pace)
    engine.connect(k.node, to: k.pace, format: f.processingFormat)
    engine.connect(k.pace, to: k.cut, format: f.processingFormat)
    engine.disconnectNodeOutput(k.cut)
    engine.connect(k.cut, to: k.out, format: f.processingFormat)
    place(k, sec)
  }

  /// From this second on, to the end.
  private func place(_ k: Deck, _ sec: Double) {
    guard let f = k.file else { return }
    k.turn += 1
    k.node.stop()
    let rate = f.processingFormat.sampleRate, first = AVAudioFramePosition(max(0, min(sec, k.here - 0.2)) * rate)
    k.from = Double(first) / rate
    k.held = k.from
    if k.plain { return line(k, f) }
    listen(k, f, first)
  }

  // MARK: - the phone's own player

  /// No bass, 8D, speed, or two songs together: then nothing of our own has to stand between the file and the loudspeaker.
  private var simple: Bool { !(fx["on"] as? Bool ?? false) && ["off", "fade"].contains(fx["mix"] as? String ?? "off") }

  private func clear(_ k: Deck) {
    k.line?.pause()
    k.line?.removeAllItems()
    k.items = []
  }

  private func line(_ k: Deck, _ f: AVAudioFile) {
    clear(k)
    if k.line == nil {
      let l = AVQueuePlayer()
      l.automaticallyWaitsToMinimizeStalling = false // the file is on the phone
      l.allowsExternalPlayback = false
      k.line = l
    }
    k.line!.volume = 1
    let item = AVPlayerItem(url: f.url)
    if k.from > 0 { item.seek(to: CMTime(seconds: k.from, preferredTimescale: 44100), toleranceBefore: .zero, toleranceAfter: .zero, completionHandler: nil) }
    k.line!.insert(item, after: nil)
    k.items = [(item, k.id, f.url.lastPathComponent.contains(".part"))]
  }

  /// The next song waits in the player behind this one: it starts also when iOS does not let the app do anything at that moment.
  private func queue(_ song: String, _ url: URL) {
    let k = decks[d]
    guard k.plain, k.whole == 0, !loading, loop != 2, let l = k.line, l.currentItem != nil, k.items.last?.song == id, song != id, nextId == song else { return }
    let item = AVPlayerItem(url: url)
    guard l.canInsert(item, after: nil) else { return }
    l.insert(item, after: nil)
    k.items.append((item, song, false))
    note("next waits: \(song)")
  }

  private var nextId: String { let i = at + 1 < songs.count ? at + 1 : (loop == 1 ? 0 : -1); return i < 0 ? "" : songs[i]["id"] as? String ?? "" }

  /// The list has changed: the song that waits may be another one now.
  private func unqueue() {
    let k = decks[d]
    guard k.plain, let last = k.items.last, last.song != k.id else { return }
    k.line?.remove(last.item)
    k.items.removeLast()
  }

  @objc private func itemEnd(_ n: Notification) {
    let item = n.object as? AVPlayerItem, bad = n.name == .AVPlayerItemFailedToPlayToEndTime
    DispatchQueue.main.async {
      let k = self.decks[self.d]
      guard k.plain, let i = k.items.firstIndex(where: { $0.item === item }) else { return }
      if bad {
        let why = (n.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? NSError)?.code ?? 0
        self.note("item broke \(why) at \(Int(k.held))s of \(Int(k.here))s")
        self.clear(k)
        return self.over()
      }
      k.items.removeFirst(i + 1)
      guard let next = k.items.first else {
        k.held = k.here
        self.note("end")
        return self.over()
      }
      if next.song == k.id { k.from = max(k.held, 1); return } // the beginning is over, the rest of the same song goes on
      guard next.song == self.nextId, self.want, let f = try? AVAudioFile(forReading: (next.item.asset as! AVURLAsset).url) else {
        k.held = k.here
        self.clear(k)
        return self.over()
      }
      // the player went on by itself
      self.at = self.at + 1 < self.songs.count ? self.at + 1 : 0
      self.again = 0
      self.cut = -1
      k.turn += 1
      k.id = next.song
      k.file = f
      k.whole = 0
      k.broken = false
      k.from = 0
      k.held = 0
      self.note("next plays \(self.at + 1)/\(self.songs.count) \(next.song)")
      if k.line?.rate == 0 { k.line?.play() }
      self.ahead()
      self.send()
    }
  }

  /// What happened lately: read from the settings of the music when something is wrong.
  private var notes: [String] = []
  private func note(_ t: String) {
    let f = DateFormatter()
    f.dateFormat = "HH:mm:ss"
    let s = UIApplication.shared.applicationState == .active ? "" : " [bg]"
    notes.append(f.string(from: Date()) + s + " " + t)
    if notes.count > 150 { notes.removeFirst(notes.count - 150) }
  }

  /// Plays the file from this frame to its end, after what the player has already, and says when that is over.
  private func listen(_ k: Deck, _ f: AVAudioFile, _ first: AVAudioFramePosition) {
    let turn = k.turn
    k.node.scheduleSegment(f, startingFrame: first, frameCount: AVAudioFrameCount(max(1, f.length - first)), at: nil, completionCallbackType: .dataPlayedBack) { [weak self, weak k] _ in
      DispatchQueue.main.async {
        guard let self, let k, k.turn == turn else { return }
        if k === self.decks[self.d] { self.over() }
      }
    }
  }

  private func go() {
    guard want, !loading, decks[d].file != nil else { return }
    if decks[d].plain {
      session()
      if decks[d].items.isEmpty { place(decks[d], decks[d].held) }
      decks[d].line?.play()
      if built, engine.isRunning { // it only kept the sound open while the song came
        let turn = decks[d].turn
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { if self.decks[self.d].plain, self.decks[self.d].turn == turn, !self.loading { self.engine.pause() } }
      }
    } else {
      guard start() else { return note("engine does not start") }
      decks[d].node.play()
    }
    stuck = 0
    awake(false)
    beat()
    send()
  }

  /// While a song is on its way there may be no sound for a moment: without this iOS puts the app to sleep then when the screen is off.
  private func awake(_ on: Bool) {
    let app = UIApplication.shared
    if on, nap == .invalid {
      nap = app.beginBackgroundTask { [weak self] in self?.awake(false) }
    } else if !on, nap != .invalid {
      app.endBackgroundTask(nap)
      nap = .invalid
    }
  }
  private var nap: UIBackgroundTaskIdentifier = .invalid

  private func hold() {
    redo?.cancel()
    want = false
    stopMix()
    let k = decks[d]
    _ = k.now
    k.line?.pause()
    if built { k.node.pause(); engine.pause() }
    awake(false)
    beat()
  }

  private func seek(_ sec: Double) {
    stopMix()
    ended = false
    let k = decks[d]
    guard k.file != nil, k.id == id else { return k.held = sec }
    if k.whole > 0, sec > k.here - 1 { return short(k, sec) }
    loading = false
    place(k, sec)
    if want { go() }
  }

  /// This place is not here yet: it waits for the rest of the song.
  private func short(_ k: Deck, _ sec: Double) {
    k.turn += 1
    k.node.stop()
    clear(k)
    if want { _ = start() }
    k.held = sec
    if k.broken { return fail("song") }
    loading = true
    send()
  }

  private var cut = -1.0

  /// The song is over.
  private func over() {
    if mixing { return }
    // iOS stops the engine by itself sometimes (other earphones, a call): that also ends what was waiting to be played, but not the song
    let k = decks[d]
    _ = k.now
    let rest = k.here - k.held
    if k.file != nil, rest > 1.5, abs(k.held - cut) > 0.3 {
      note("stopped \(Int(rest))s too early, goes on")
      cut = k.held
      place(k, k.held)
      if want { go() }
      return
    }
    cut = -1
    if decks[d].whole > 0 { return short(decks[d], decks[d].here) }
    if loop == 2 { place(decks[d], 0); return go() }
    if at + 1 < songs.count { return open(at + 1, at: 0, play: want) }
    if loop == 1, !songs.isEmpty { return open(0, at: 0, play: want) }
    note("list is over")
    ended = true
    want = false
    engine.pause()
    beat()
    send()
  }

  /// The next song is fetched while this one plays: then there is no gap, also with the screen off.
  private func ahead() {
    guard !loading, !songs.isEmpty else { return }
    let i = at + 1 < songs.count ? at + 1 : (loop == 1 ? 0 : -1)
    guard i >= 0, let next = songs[i]["id"] as? String, next != id else { return }
    file(next) { [weak self] u, _ in if let u { self?.queue(next, u) } }
  }

  // MARK: - two songs together

  private func stopMix() {
    let o = decks[1 - d]
    o.turn += 1
    if built { o.node.stop() }
    clear(o)
    o.file = nil
    o.cut.bands[0].bypass = true
    o.out.outputVolume = 1
    decks[d].out.outputVolume = 1
    decks[d].cut.bands[0].bypass = true
    mixing = false
  }

  private func mixStep() {
    let kind = fx["mix"] as? String ?? "off"
    if mixing {
      let x = min(1, (CACurrentMediaTime() - mixFrom) / mixFor)
      decks[d].out.outputVolume = Float(sin(x * .pi / 2)) // both together stay equally loud
      decks[1 - d].out.outputVolume = Float(cos(x * .pi / 2))
      if kind == "auto", x > 0.35 { decks[1 - d].cut.bands[0].bypass = false } // the song that goes loses its bass
      if x >= 1 { stopMix() }
      return
    }
    guard kind != "off", want, !loading, decks[d].whole == 0, let f = decks[d].file, f.length > 0 else { return }
    let k = decks[d], long = k.length
    func loud(_ v: Float) { if k.plain { k.line?.volume = v } else { k.out.outputVolume = v } }
    if long < 40 { return loud(1) }
    let left = (long - k.now) / Double(k.pace.rate)
    if kind == "fade" { return loud(Float(min(1, max(0.04, min(left, k.now) / 3)))) }
    guard loop != 2, at + 1 < songs.count, let next = songs[at + 1]["id"] as? String else { return }
    let set = Double((fx["secs"] as? NSNumber)?.intValue ?? 6), secs = kind == "auto" ? max(8, set) : set
    guard left <= secs, left > 1, let u = have(next), let g = try? AVAudioFile(forReading: u), g.length > 0 else { return }
    // the song that ends stays in its player, the next one starts in the other
    d = 1 - d
    at += 1
    mixing = true
    mixFrom = CACurrentMediaTime()
    mixFor = max(1.5, min(secs, left))
    decks[d].out.outputVolume = 0
    put(g, next, decks[d], 0)
    decks[d].node.play()
    ahead()
    send()
  }

  // MARK: - the engine

  private func build() {
    if built { return }
    built = true
    let f = AVAudioFormat(standardFormatWithSampleRate: 44100, channels: 2)!
    var all: [AVAudioNode] = [bus, eq, hall, round]
    for n in all { engine.attach(n) }
    for k in decks {
      for n in [k.node, k.pace, k.cut, k.out] as [AVAudioNode] { engine.attach(n); all.append(n) }
      k.cut.bands[0].filterType = .highPass
      k.cut.bands[0].frequency = 260
      k.cut.bands[0].bypass = true
      engine.connect(k.node, to: k.pace, format: f)
      engine.connect(k.pace, to: k.cut, format: f)
      engine.connect(k.cut, to: k.out, format: f)
      engine.connect(k.out, to: bus, fromBus: 0, toBus: bus.nextAvailableInputBus, format: f)
    }
    engine.connect(bus, to: eq, format: f)
    engine.connect(eq, to: hall, format: f)
    engine.connect(hall, to: round, format: f)
    engine.connect(round, to: engine.mainMixerNode, format: f)
    // With the screen off iOS asks for much bigger pieces of sound at once (4096 instead of about 1000, and up to twice that when a
    // song is played faster). A part that is not ready for them stops: the song was over as soon as the phone was locked.
    #if DEBUG
    parts = all
    before = all.map { "\(type(of: $0)) \($0.auAudioUnit.maximumFramesToRender)" }
    #endif
    if !old { for n in all + [engine.mainMixerNode, engine.outputNode] { n.auAudioUnit.maximumFramesToRender = 16384 } }
    hall.loadFactoryPreset(.largeHall)
    hall.wetDryMix = 0
    for (i, hz) in [60, 230, 910, 3600, 14000].enumerated() {
      eq.bands[i].filterType = .parametric
      eq.bands[i].frequency = Float(hz)
      eq.bands[i].bandwidth = 1.5
    }
    eq.bands[5].filterType = .lowShelf
    eq.bands[5].frequency = 110
    sound()
  }

  private func session() {
    let s = AVAudioSession.sharedInstance()
    if s.category != .playback || !s.categoryOptions.isEmpty { try? s.setCategory(.playback, mode: .default, options: []) }
    do { try s.setActive(true) } catch { note("sound is not given: \((error as NSError).code)") }
  }

  private func start() -> Bool {
    build()
    if engine.isRunning { return true }
    let s = AVAudioSession.sharedInstance()
    if s.category != .playback || !s.categoryOptions.isEmpty { try? s.setCategory(.playback, mode: .default, options: []) }
    if !old { try? s.setPreferredIOBufferDuration(big ?? 0.04) } // said by us, iOS keeps it when the screen goes off
    try? s.setActive(true)
    do {
      try engine.start()
      return true
    } catch { return false }
  }
  private var old = false, big: Double?      // only for the test
  #if DEBUG
  private var parts: [AVAudioNode] = [], before: [String] = []
  /// The test looks inside, and asks for the big pieces that a locked phone asks for.
  private func probe(_ a: [String: Any]) -> [String: Any] {
    let s = AVAudioSession.sharedInstance()
    if let o = a["old"] as? Bool { old = o }
    if a["cut"] as? Bool == true { engine.stop() } // as iOS does
    if let b = (a["big"] as? NSNumber)?.doubleValue {
      big = b
      try? s.setPreferredIOBufferDuration(b)
    }
    return ["piece": Int(s.ioBufferDuration * s.sampleRate), "rate": s.sampleRate, "runs": engine.isRunning, "back": UIApplication.shared.applicationState == .background,
            "first": before.joined(separator: ", "), "max": parts.map { "\($0.auAudioUnit.maximumFramesToRender)" }.joined(separator: " "), "saved": saved]
  }
  #endif

  private func sound() {
    guard built else { return }
    func f(_ k: String, _ or: Float) -> Float { (fx[k] as? NSNumber)?.floatValue ?? or }
    let on = fx["on"] as? Bool ?? false, l = fx["eq"] as? [NSNumber] ?? []
    var top: Float = 0
    for i in 0..<5 {
      let g = on && i < l.count ? min(12, max(-12, l[i].floatValue)) : 0
      eq.bands[i].gain = g
      eq.bands[i].bypass = abs(g) < 0.1
      top = max(top, g)
    }
    let bass = on ? min(12, max(0, f("bass", 0))) : 0
    eq.bands[5].gain = bass
    eq.bands[5].bypass = bass < 0.1
    eq.globalGain = -max(top, bass * 0.7) * 0.6 // louder bands must not make the whole song break up
    hall.wetDryMix = on ? min(1, max(0, f("reverb", 0))) * 55 : 0
    for k in decks {
      k.pace.rate = on ? min(2, max(0.5, f("speed", 1))) : 1
      k.pace.pitch = on ? 1200 * log2(min(2, max(0.5, f("pitch", 1)))) : 0
      k.pace.bypass = k.pace.rate == 1 && k.pace.pitch == 0
    }
    if !(on && fx["orbit"] as? Bool ?? false) { round.pan = 0; round.outputVolume = 1 }
    if (fx["mix"] as? String ?? "off") == "off", !mixing { decks[d].out.outputVolume = 1; decks[d].line?.volume = 1 }
    // the special sounds were switched on or off: the same song goes on in the other player
    let k = decks[d]
    if k.plain != simple, !mixing, !loading, let f = k.file, k.id == id {
      let sec = k.now, whole = k.whole
      note(simple ? "own sounds off" : "own sounds on")
      put(f, k.id, k, sec)
      k.whole = whole
      if want { go() }
      ahead()
    }
    beat()
  }

  /// The clock: tells the pages the time once a second, and moves the sound round the head and from one song to the next.
  private func beat() {
    if !want { timer?.invalidate(); timer = nil; return }
    if timer != nil { return }
    let t = Timer(timeInterval: 0.04, repeats: true) { [weak self] _ in self?.tick() }
    RunLoop.main.add(t, forMode: .common)
    timer = t
  }

  private func tick() {
    beats += 1
    _ = decks[d].now
    if fx["on"] as? Bool ?? false, fx["orbit"] as? Bool ?? false {
      angle += 2 * .pi * ((fx["rpm"] as? NSNumber)?.doubleValue ?? 8) / 60 * 0.04
      if angle > 2 * .pi { angle -= 2 * .pi }
      round.pan = Float(sin(angle) * 0.92)
      round.outputVolume = Float(0.9 + 0.1 * cos(angle)) // a little weaker behind the head
    }
    mixStep()
    if beats % 25 == 0 {
      sink?(state())
      if decks[d].plain {
        // iOS paused it without saying so
        if want, !loading, !ended, let l = decks[d].line, l.currentItem != nil, l.rate == 0 { note("was paused, goes on"); session(); l.play() }
      } else if want, !loading, !ended, built, !engine.isRunning, start() { place(decks[d], decks[d].held); decks[d].node.play() }
      watch()
    }
  }

  /// The clock of the song must move. When it stands still for three seconds the sound is started again from the same place.
  private func watch() {
    if old { return }
    let k = decks[d]
    guard want, !loading, !ended, !mixing, k.file != nil, k.now < k.here - 1.5 else { stuck = 0; seen = -1; return }
    let x = k.now
    stuck = abs(x - seen) < 0.05 ? stuck + 1 : 0
    seen = x
    guard stuck >= 3 else { return }
    stuck = 0
    saved += 1
    note("stands still at \(Int(x))s, started again")
    if saved % 3 == 0 { return reset() } // that did not help: everything new
    if k.plain { place(k, x); return go() }
    engine.stop()
    if start() { place(k, x); k.node.play() }
  }
  private var stuck = 0, seen = -1.0, saved = 0

  // MARK: - the songs

  private func have(_ song: String) -> URL? {
    guard !song.isEmpty, song.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil else { return nil }
    for e in ["caf", "m4a"] {
      let u = folder.appendingPathComponent(song + "." + e)
      if FileManager.default.fileExists(atPath: u.path) { return u }
    }
    return nil
  }

  private func file(_ song: String, _ then: @escaping (URL?, String) -> Void) {
    guard song.range(of: "^[A-Za-z0-9_-]{11}$", options: .regularExpression) != nil else { return then(nil, "song") }
    if let u = have(song) {
      try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: u.path) // used now: it stays longest
      return DispatchQueue.main.async { then(u, "") }
    }
    asked[song, default: []].append(then)
    if asked[song]!.count > 1 { return }
    let got = folder.appendingPathComponent(song + ".part")
    let low = (fx[paid ? "mobile" : "wifi"] as? String ?? "high") == "low"
    find.invokeMethod("find", arguments: ["id": song, "path": got.path, "low": low]) { [weak self] r in
      guard let self else { return }
      func done(_ u: URL?, _ why: String) {
        self.heads[song] = nil
        for f in self.asked.removeValue(forKey: song) ?? [] { f(u, why) }
        // the song that plays its beginning now still needs that file: it goes with the next one
        let part = song + ".part.caf"
        for f in (try? FileManager.default.contentsOfDirectory(at: self.folder, includingPropertiesForKeys: nil)) ?? [] where f.lastPathComponent.hasSuffix(".part.caf") && (f.lastPathComponent != part || self.decks[self.d].id != song) { try? FileManager.default.removeItem(at: f) }
      }
      guard r as? Bool == true else {
        try? FileManager.default.removeItem(at: got)
        let why = (r as? FlutterError)?.code ?? "song"
        self.note("not found \(song): \(why) \(String(((r as? FlutterError)?.message ?? "").prefix(160)))")
        return done(nil, why == "net" || why == "vpn" ? why : "song")
      }
      self.work.async {
        let aac = self.folder.appendingPathComponent(song + ".caf"), plain = self.folder.appendingPathComponent(song + ".m4a")
        var out: URL?
        if (try? AacFile.make(from: got, to: aac)) != nil {
          out = aac
          try? FileManager.default.removeItem(at: got)
        } else if (try? FileManager.default.moveItem(at: got, to: plain)) != nil {
          out = plain
        }
        if let out { Self.open(out) }
        self.tidy()
        DispatchQueue.main.async { done(out, "song") }
      }
    }
  }

  private func kept() -> [(URL, Date, Int)] {
    let l = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey])) ?? []
    return l.map { u in
      let v = try? u.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])
      return (u, v?.contentModificationDate ?? .distantPast, v?.fileSize ?? 0)
    }
  }

  /// At most 250 MB: the songs that were not heard for the longest time go.
  private func tidy() {
    var all = kept().sorted { $0.1 < $1.1 }, sum = all.reduce(0) { $0 + $1.2 }
    while sum > 250 << 20, all.count > 3 {
      let x = all.removeFirst()
      sum -= x.2
      try? FileManager.default.removeItem(at: x.0)
    }
  }

  // MARK: - the phone

  private func buttons() {
    let c = MPRemoteCommandCenter.shared()
    func on(_ b: MPRemoteCommand, _ f: @escaping (ZaneMusic) -> Void) {
      b.addTarget { [weak self] _ in
        guard let self, !self.songs.isEmpty else { return .noSuchContent }
        f(self)
        self.send()
        return .success
      }
    }
    on(c.playCommand) { $0.press(true) }
    on(c.pauseCommand) { $0.press(false) }
    on(c.togglePlayPauseCommand) { $0.press(!$0.want) }
    on(c.nextTrackCommand) { if $0.at + 1 < $0.songs.count { $0.open($0.at + 1, at: 0, play: true) } else if $0.loop == 1 { $0.open(0, at: 0, play: true) } }
    on(c.previousTrackCommand) { if $0.decks[$0.d].now > 4 || $0.at == 0 { $0.seek(0) } else { $0.open($0.at - 1, at: 0, play: true) } }
    c.changePlaybackPositionCommand.addTarget { [weak self] e in
      guard let self, let e = e as? MPChangePlaybackPositionCommandEvent else { return .commandFailed }
      self.seek(e.positionTime)
      self.send()
      return .success
    }
  }

  private func press(_ on: Bool) {
    if !on { return hold() }
    if ended { return open(0, at: 0, play: true) }
    if decks[d].file == nil { return open(at, at: decks[d].held, play: true) }
    want = true
    go()
  }

  private func lockScreen() {
    guard at < songs.count else { MPNowPlayingInfoCenter.default().nowPlayingInfo = nil; return }
    let s = songs[at], st = state(), song = id
    var i: [String: Any] = [
      MPMediaItemPropertyTitle: s["title"] as? String ?? "", MPMediaItemPropertyArtist: s["artist"] as? String ?? "",
      MPMediaItemPropertyPlaybackDuration: Double(st["dur"] as? Int ?? 0) / 1000, MPNowPlayingInfoPropertyElapsedPlaybackTime: Double(st["pos"] as? Int ?? 0) / 1000,
      MPNowPlayingInfoPropertyPlaybackRate: want && !loading ? Double(decks[d].pace.rate) : 0,
    ]
    if let c = cover, c.0 == song { i[MPMediaItemPropertyArtwork] = c.1 }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = i
    MPNowPlayingInfoCenter.default().playbackState = want ? .playing : .paused
    guard cover?.0 != song, let a = s["art"] as? String, a.hasPrefix("https://"), let u = URL(string: a), wanted != song else { return }
    wanted = song
    URLSession.shared.dataTask(with: u) { [weak self] data, _, _ in
      guard let data, let img = UIImage(data: data) else { return }
      DispatchQueue.main.async {
        guard let self, self.id == song else { return }
        self.cover = (song, MPMediaItemArtwork(boundsSize: img.size) { _ in img })
        self.lockScreen()
      }
    }.resume()
  }
  private var wanted = ""

  private var played = false // before the call came
  @objc private func interrupted(_ n: Notification) {
    let i = n.userInfo ?? [:], kind = AVAudioSession.InterruptionType(rawValue: i[AVAudioSessionInterruptionTypeKey] as? UInt ?? 0)
    if #available(iOS 14.5, *), kind == .began, (i[AVAudioSessionInterruptionReasonKey] as? UInt) == 1 { return } // told later about a sleep that is over: no call came
    DispatchQueue.main.async {
      self.note("interruption \(kind == .began ? "starts" : "is over") \(i[AVAudioSessionInterruptionReasonKey] as? UInt ?? 9)")
      if kind == .began {
        self.played = self.want
        if self.want { self.hold(); self.send() }
      } else if self.played, AVAudioSession.InterruptionOptions(rawValue: i[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0).contains(.shouldResume) {
        self.press(true)
        self.send()
      }
    }
  }

  /// The earphones are pulled out: it stops.
  @objc private func route(_ n: Notification) {
    let why = AVAudioSession.RouteChangeReason(rawValue: n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt ?? 0)
    // the microphone is in use now: the song stops too
    guard why == .oldDeviceUnavailable || (why == .categoryChange && Self.records) else { return }
    DispatchQueue.main.async { if self.want { self.note("other output \(why?.rawValue ?? 0)"); self.hold(); self.send() } }
  }

  private static var records: Bool { [.playAndRecord, .record].contains(AVAudioSession.sharedInstance().category) }

  /// Other earphones or a loudspeaker: the engine has stopped by itself and goes on from the same place.
  @objc private func changed(_ n: Notification) {
    DispatchQueue.main.async {
      guard !self.decks[self.d].plain, (n.object as? AVAudioEngine) === self.engine, self.want, !self.loading, self.decks[self.d].file != nil else { return }
      if Self.records { self.hold(); return self.send() }
      let sec = self.decks[self.d].held
      self.stopMix()
      self.place(self.decks[self.d], sec)
      self.go()
    }
  }

  @objc private func reset() {
    DispatchQueue.main.async {
      let on = self.want, sec = self.decks[self.d].held
      for k in self.decks { self.clear(k) }
      self.engine = AVAudioEngine()
      self.decks = [Deck(), Deck()]
      self.bus = AVAudioMixerNode()
      self.eq = AVAudioUnitEQ(numberOfBands: 6)
      self.hall = AVAudioUnitReverb()
      self.round = AVAudioMixerNode()
      self.built = false
      self.mixing = false
      if !self.songs.isEmpty { self.open(self.at, at: sec, play: on) }
    }
  }
}
