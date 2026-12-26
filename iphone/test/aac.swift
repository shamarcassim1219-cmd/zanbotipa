import AVFoundation
import Foundation
// Takes the sound out of a file made of pieces, like YouTube's, and opens it with the same engine as on an iPhone.
let from = URL(fileURLWithPath: CommandLine.arguments[1]), to = URL(fileURLWithPath: "/tmp/test.caf")
do {
  let n = try AacFile.make(from: from, to: to)
  let f = try AVAudioFile(forReading: to)
  let r = f.processingFormat.sampleRate
  print("AAC packets \(n) rate \(r) channels \(f.processingFormat.channelCount) seconds \(Double(f.length) / r)")
  f.framePosition = AVAudioFramePosition(20 * r)
  let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: 44100)!
  try f.read(into: b)
  var top: Float = 0, turns = 0
  for i in 1..<Int(b.frameLength) { let a = b.floatChannelData![0][i - 1], c = b.floatChannelData![0][i]; top = max(top, abs(c)); if a <= 0, c > 0 { turns += 1 } }
  print("AAC at 20 s: \(b.frameLength) frames, loudest \(top), \(turns) Hz (440 is right)")
} catch { print("AAC FAILED \(error)") }

// Loud and silent parts one after the other: how long does the engine think it is? 3rd: the true length.
if CommandLine.arguments.count > 4 {
  let real = Double(CommandLine.arguments[4])!
  do {
    let to = URL(fileURLWithPath: "/tmp/uneven.caf")
    try AacFile.make(from: URL(fileURLWithPath: CommandLine.arguments[2]), to: to)
    let f = try AVAudioFile(forReading: to), r = f.processingFormat.sampleRate
    print("UNEVEN caf seconds \(Double(f.length) / r), true \(real)")
    var at = 0.0
    let b = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: 44100)!
    while f.framePosition < f.length { try f.read(into: b); if b.frameLength == 0 { break }; at += Double(b.frameLength) / r }
    print("UNEVEN caf read \(at)")
    let g = try AVAudioFile(forReading: URL(fileURLWithPath: CommandLine.arguments[3]))
    print("UNEVEN aac (the old way) seconds \(Double(g.length) / g.processingFormat.sampleRate)")
  } catch { print("UNEVEN FAILED \(error)") }
}
