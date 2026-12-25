import AVFoundation
import Foundation
// Takes the sound out of a file made of pieces, like YouTube's, and opens it with the same engine as on an iPhone.
let from = URL(fileURLWithPath: CommandLine.arguments[1]), to = URL(fileURLWithPath: "/tmp/test.aac")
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
