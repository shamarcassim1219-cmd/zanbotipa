import AVFoundation
import Foundation
import ImageIO
// Runs the app's own cutter on the Mac that builds it: the same system code as on an iPhone.
func info(_ p: String) -> String {
  let a = AVURLAsset(url: URL(fileURLWithPath: p)), v = a.tracks(withMediaType: .video).first
  let s = v.map { $0.naturalSize.applying($0.preferredTransform) } ?? .zero
  let n = (try? FileManager.default.attributesOfItem(atPath: p)[.size] as? Int) ?? 0
  return "\(Int(abs(s.width)))x\(Int(abs(s.height))) \(String(format: "%.2f", CMTimeGetSeconds(a.duration)))s sound:\(a.tracks(withMediaType: .audio).count) \(n) bytes"
}
let src = CommandLine.arguments[1]
print("CLIP source", info(src))
do {  // a photo of two halves, red over blue, must come back so
  let w = 64, h = 32
  var px = Data()
  for y in 0..<h { for _ in 0..<w { px.append(contentsOf: y < h / 2 ? [230, 40, 30, 255] : [20, 60, 220, 255]) } }
  if let j = VideoClip.jpeg(rgba: px, width: w, height: h, quality: 0.88), let s = CGImageSourceCreateWithData(j as CFData, nil), let i = CGImageSourceCreateImageAtIndex(s, 0, nil) {
    var back = [UInt8](repeating: 0, count: w * h * 4)
    let c = CGContext(data: &back, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.draw(i, in: CGRect(x: 0, y: 0, width: w, height: h))
    print("PHOTO \(i.width)x\(i.height) \(j.count) bytes, top", back[(4 * w + 8) * 4..<(4 * w + 8) * 4 + 3], "bottom", back[(28 * w + 8) * 4..<(28 * w + 8) * 4 + 3])
  } else { print("PHOTO FAILED") }
  print("PHOTO too few pixels gives nil:", VideoClip.jpeg(rgba: Data(count: 10), width: 9, height: 9, quality: 0.8) == nil)
}
let t = Date()
VideoClip.start(src, startMs: 2000, endMs: 7500) { p in
  print("CLIP 2-7.5s", p.map(info) ?? "FAILED", String(format: "in %.1fs", Date().timeIntervalSince(t)))
  VideoClip.start(src, startMs: 0, endMs: 0) { print("CLIP stopped one gives nil:", $0 == nil) }
  VideoClip.start(src, startMs: 1000, endMs: 3000) { p in
    print("CLIP second", p.map(info) ?? "FAILED")
    VideoClip.start("/etc/hosts", startMs: 0, endMs: 1000) { p in
      print("CLIP not a video gives nil:", p == nil)
      VideoClip.frames(src, 8) { l in
        print("CLIP pictures", l.count, l.map(\.count))
        exit(0)
      }
    }
  }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 90) { print("CLIP too slow"); exit(1) }
RunLoop.main.run()
