import Foundation

/// YouTube gives a song as pieces of an MP4 file that the iPhone's sound engine cannot open. The sound inside is ordinary AAC:
/// here it is taken out of the pieces and written as a .caf file, which has the size of every packet in it: so the iPhone knows exactly how
/// long the song is. (Of a plain .aac file it only guesses that, and a song could end in the middle.) Nothing is decoded: it takes a moment only.
enum AacFile {
  enum Bad: Error { case notSound }

  /// Returns the number of AAC packets written. Throws when the file is something else.
  @discardableResult
  static func make(from: URL, to: URL) throws -> Int {
    let d = try Data(contentsOf: from, options: .mappedIfSafe)
    return try d.withUnsafeBytes { (p: UnsafeRawBufferPointer) -> Int in try pack(p, to) }
  }

  private static func u32(_ p: UnsafeRawBufferPointer, _ i: Int) -> Int {
    guard i >= 0, i + 4 <= p.count else { return 0 }
    return Int(p[i]) << 24 | Int(p[i + 1]) << 16 | Int(p[i + 2]) << 8 | Int(p[i + 3])
  }

  /// The boxes between two places: name, where its content starts, where it ends, where the box itself starts.
  private static func boxes(_ p: UnsafeRawBufferPointer, _ from: Int, _ to: Int) -> [(String, Int, Int, Int)] {
    var out: [(String, Int, Int, Int)] = [], i = from
    while i + 8 <= min(to, p.count) {
      var n = u32(p, i), head = 8
      if n == 1 { n = u32(p, i + 8) << 32 | u32(p, i + 12); head = 16 }
      if n == 0 { n = to - i }
      if n < head || i + n > p.count { break }
      out.append((String(bytes: p[(i + 4)..<(i + 8)], encoding: .isoLatin1) ?? "", i + head, i + n, i))
      i += n
    }
    return out
  }

  private static func find(_ p: UnsafeRawBufferPointer, _ path: [String], _ from: Int, _ to: Int) -> (Int, Int)? {
    var a = from, b = to
    for name in path {
      guard let x = boxes(p, a, b).first(where: { $0.0 == name }) else { return nil }
      a = x.1; b = x.2
    }
    return (a, b)
  }

  private static let rates: [Double] = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350]

  /// The other way YouTube gives a song: the AAC packets one behind the other, each with a short head of its own (ADTS).
  private static func plain(_ p: UnsafeRawBufferPointer, _ to: URL) throws -> Int {
    var i = 0, count = 0, kind = 2, rate = 15, chans = 0, sound = Data(capacity: p.count), sizes = Data()
    while i + 10 <= p.count {
      if p[i] == 0x49, p[i + 1] == 0x44, p[i + 2] == 0x33 { // "ID3": the time of a part, not sound
        i += 10 + (Int(p[i + 6] & 0x7F) << 21 | Int(p[i + 7] & 0x7F) << 14 | Int(p[i + 8] & 0x7F) << 7 | Int(p[i + 9] & 0x7F))
        continue
      }
      guard p[i] == 0xFF, p[i + 1] & 0xF6 == 0xF0 else { throw Bad.notSound }
      let head = p[i + 1] & 1 == 1 ? 7 : 9, n = (Int(p[i + 3]) & 3) << 11 | Int(p[i + 4]) << 3 | Int(p[i + 5]) >> 5
      guard n > head else { throw Bad.notSound }
      if i + n > p.count { break } // the last one is not all here yet
      if count == 0 { kind = Int(p[i + 2] >> 6) + 1; rate = Int(p[i + 2] >> 2) & 15; chans = Int(p[i + 2] & 1) << 2 | Int(p[i + 3] >> 6) }
      let size = n - head
      if size > 127 { sizes.append(UInt8(size >> 7 | 0x80)) }
      sizes.append(UInt8(size & 0x7F))
      sound.append(contentsOf: p[(i + head)..<(i + n)])
      count += 1
      i += n
    }
    guard count > 20, kind == 2, rate < 13, (1...2).contains(chans) else { throw Bad.notSound }
    // what the engine wants to know about the sound, as it stands in an MP4 file
    let about: [UInt8] = [3, 25, 0, 0, 0, 4, 17, 0x40, 0x15, 0, 0, 0, 0, 1, 0xF4, 0, 0, 1, 0xF4, 0, 5, 2, UInt8(kind << 3 | rate >> 1), UInt8((rate & 1) << 7 | chans << 3), 6, 1, 2]
    return try save(sound, sizes, count, kind, false, rate, chans, Data(about), to)
  }

  private static func pack(_ p: UnsafeRawBufferPointer, _ to: URL) throws -> Int {
    if p.count > 10, (p[0] == 0x49 && p[1] == 0x44 && p[2] == 0x33) || (p[0] == 0xFF && p[1] & 0xF6 == 0xF0) { return try plain(p, to) }
    let top = boxes(p, 0, p.count)
    guard let moov = top.first(where: { $0.0 == "moov" }), let stsd = find(p, ["trak", "mdia", "minf", "stbl", "stsd"], moov.1, moov.2) else { throw Bad.notSound }
    // stsd: 8 bytes, then the entry: 8 bytes of box, 28 bytes about the sound, then the boxes in it
    let entry = stsd.0 + 8
    guard entry + 36 < stsd.1, String(bytes: p[(entry + 4)..<(entry + 8)], encoding: .isoLatin1) == "mp4a", let esds = boxes(p, entry + 36, stsd.1).first(where: { $0.0 == "esds" }) else { throw Bad.notSound }
    // the two bytes that say which kind of AAC: they come after the mark 05
    var i = esds.1 + 4, conf = -1
    func size() -> Int {
      var n = 0
      for _ in 0..<4 { let b = Int(p[i]); i += 1; n = n << 7 | (b & 0x7F); if b & 0x80 == 0 { break } }
      return n
    }
    while i + 2 < esds.2 {
      let tag = p[i]; i += 1
      let n = size()
      if tag == 3 { i += 3 } else if tag == 4 { i += 13 } else if tag == 5 { conf = i; break } else { i += n }
    }
    guard conf > 0, conf + 2 <= esds.2 else { throw Bad.notSound }
    let kind = Int(p[conf]) >> 3
    var rate = (Int(p[conf]) & 7) << 1 | Int(p[conf + 1]) >> 7, chans = Int(p[conf + 1]) >> 3 & 15
    let fine = kind == 5 || kind == 29 // these kinds play twice as many frames, at twice the rate
    if fine { guard conf + 3 <= esds.2 else { throw Bad.notSound }; rate = (Int(p[conf + 1]) & 7) << 1 | Int(p[conf + 2]) >> 7 }
    guard fine || kind == 2, rate < 13, (1...2).contains(chans) else { throw Bad.notSound }

    var usual = 0 // the size of a packet when a piece does not say it
    if let mvex = find(p, ["mvex", "trex"], moov.1, moov.2) { usual = u32(p, mvex.0 + 16) }
    var sound = Data(capacity: p.count), sizes = Data(), count = 0
    func packet(_ at: Int, _ n: Int) {
      guard n > 0, n < 1 << 14, at >= 0, at + n <= p.count else { return }
      if n > 127 { sizes.append(UInt8(n >> 7 | 0x80)) }
      sizes.append(UInt8(n & 0x7F))
      sound.append(contentsOf: p[at..<(at + n)])
      count += 1
    }

    let pieces = top.filter { $0.0 == "moof" }
    for m in pieces {
      for t in boxes(p, m.1, m.2) where t.0 == "traf" {
        let inside = boxes(p, t.1, t.2)
        var each = usual, base = m.3
        if let h = inside.first(where: { $0.0 == "tfhd" }) {
          let f = u32(p, h.1) & 0xFFFFFF
          var k = h.1 + 8
          if f & 1 != 0 { base = u32(p, k) << 32 | u32(p, k + 4); k += 8 }
          if f & 2 != 0 { k += 4 }
          if f & 8 != 0 { k += 4 }
          if f & 0x10 != 0 { each = u32(p, k) }
        }
        var at = m.2 + 8 // without a mark the sound starts right after this box
        for r in inside where r.0 == "trun" {
          let f = u32(p, r.1) & 0xFFFFFF, n = u32(p, r.1 + 4)
          var k = r.1 + 8
          if f & 1 != 0 { at = base + Int(Int32(bitPattern: UInt32(truncatingIfNeeded: u32(p, k)))); k += 4 }
          if f & 4 != 0 { k += 4 }
          for _ in 0..<min(n, 1_000_000) {
            if f & 0x100 != 0 { k += 4 }
            var s = each
            if f & 0x200 != 0 { s = u32(p, k); k += 4 }
            if f & 0x400 != 0 { k += 4 }
            if f & 0x800 != 0 { k += 4 }
            packet(at, s)
            at += s
          }
        }
      }
    }
    guard count > 20 else { throw Bad.notSound } // not made of pieces: the engine opens the file itself
    return try save(sound, sizes, count, kind, fine, rate, chans, Data(p[(esds.1 + 4)..<esds.2]), to)
  }

  private static func save(_ sound: Data, _ sizes: Data, _ count: Int, _ kind: Int, _ fine: Bool, _ rate: Int, _ chans: Int, _ about: Data, _ to: URL) throws -> Int {
    let frames = fine ? 2048 : 1024
    var out = Data(capacity: sound.count + sizes.count + 256)
    func num<T: FixedWidthInteger>(_ x: T) { withUnsafeBytes(of: x.bigEndian) { out.append(contentsOf: $0) } }
    func box(_ name: String, _ n: Int) { out.append(contentsOf: name.utf8); num(Int64(n)) }
    out.append(contentsOf: "caff".utf8); num(UInt16(1)); num(UInt16(0))
    box("desc", 32)
    num(rates[rate].bitPattern)
    out.append(contentsOf: (kind == 29 ? "aacp" : fine ? "aach" : "aac ").utf8)
    num(UInt32(0)); num(UInt32(0)); num(UInt32(frames)); num(UInt32(kind == 29 ? 2 : chans)); num(UInt32(0))
    box("kuki", about.count)
    out.append(about)
    box("pakt", 24 + sizes.count)
    num(Int64(count)); num(Int64(count * frames)); num(Int32(0)); num(Int32(0))
    out.append(sizes)
    box("data", 4 + sound.count)
    num(UInt32(0))
    out.append(sound)
    try out.write(to: to, options: .atomic)
    return count
  }
}
