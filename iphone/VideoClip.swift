import AVFoundation
import Foundation
import ImageIO

/// Cuts a part out of a picked video and makes it small on the phone, so that only this part is sent. One at a time: a new one
/// stops the one before it. A nil answer means "could not": the app then sends the video as it is.
final class VideoClip {
  private static var job: AVAssetExportSession?

  static func start(_ path: String, startMs: Int, endMs: Int, done: @escaping (String?) -> Void) {
    cancel()
    let asset = AVURLAsset(url: URL(fileURLWithPath: path))
    guard let session = AVAssetExportSession(asset: asset, presetName: AVAssetExportPresetMediumQuality) else { return done(nil) }
    let target = FileManager.default.temporaryDirectory.appendingPathComponent("zane-clip-" + UUID().uuidString + ".mp4")
    session.outputURL = target
    session.outputFileType = .mp4
    session.shouldOptimizeForNetworkUse = true
    if endMs > startMs {
      let from = CMTime(value: CMTimeValue(max(0, startMs)), timescale: 1000)
      session.timeRange = CMTimeRange(start: from, end: CMTime(value: CMTimeValue(endMs), timescale: 1000))
    }
    job = session
    session.exportAsynchronously {
      DispatchQueue.main.async {
        if job === session { job = nil }
        let ok = session.status == .completed
        if !ok { try? FileManager.default.removeItem(at: target) }
        done(ok ? target.path : nil)
      }
    }
  }

  static func cancel() {
    job?.cancelExport()
    job = nil
  }

  /// 0..100
  static func progress() -> Int { Int((job?.progress ?? 0) * 100) }

  /// Small pictures (JPEG) from all along the video.
  static func frames(_ path: String, _ count: Int, done: @escaping ([Data]) -> Void) {
    DispatchQueue.global(qos: .userInitiated).async {
      let asset = AVURLAsset(url: URL(fileURLWithPath: path))
      let maker = AVAssetImageGenerator(asset: asset)
      maker.appliesPreferredTrackTransform = true
      maker.maximumSize = CGSize(width: 240, height: 120)
      let near = CMTime(value: 2, timescale: 1)
      maker.requestedTimeToleranceBefore = near
      maker.requestedTimeToleranceAfter = near
      let length = CMTimeGetSeconds(asset.duration)
      var list: [Data] = []
      if length.isFinite, length > 0, count > 0 {
        for i in 0..<count {
          let at = CMTime(seconds: length * Double(2 * i + 1) / Double(2 * count), preferredTimescale: 600)
          if let picture = try? maker.copyCGImage(at: at, actualTime: nil), let data = jpeg(picture) { list.append(data) }
        }
      }
      DispatchQueue.main.async { done(list) }
    }
  }

  /// Plain RGBA pixels as a JPEG (the photo editor).
  static func jpeg(rgba: Data, width: Int, height: Int, quality: Double) -> Data? {
    guard width > 0, height > 0, rgba.count >= width * height * 4, let from = CGDataProvider(data: rgba as CFData),
      let image = CGImage(
        width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: width * 4,
        space: CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB(),
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue), provider: from, decode: nil, shouldInterpolate: false,
        intent: .defaultIntent)
    else { return nil }
    return jpeg(image, quality)
  }

  private static func jpeg(_ image: CGImage, _ quality: Double = 0.7) -> Data? {
    let data = NSMutableData()
    guard let to = CGImageDestinationCreateWithData(data, "public.jpeg" as CFString, 1, nil) else { return nil }
    CGImageDestinationAddImage(to, image, [kCGImageDestinationLossyCompressionQuality: quality] as CFDictionary)
    return CGImageDestinationFinalize(to) ? data as Data : nil
  }
}
