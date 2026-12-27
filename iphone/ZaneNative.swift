import AVFoundation
import AVKit
import AuthenticationServices
import BackgroundTasks
import ContactsUI
import CryptoKit
import Flutter
import ImageIO
import Network
import Photos
import QuickLook
import Security
import UIKit
import UserNotifications

/// The iPhone side of the app: the same channels as MainActivity.kt on Android, so the Dart code is shared.
final class ZaneNative: NSObject, FlutterPlugin {
  private static var shared: ZaneNative?
  private let monitor = NWPathMonitor()
  private var online = true
  private var login: ASWebAuthenticationSession?
  private var preview: URL?
  private var contact: FlutterResult?

  static func register(with registrar: FlutterPluginRegistrar) {
    let me = ZaneNative()
    shared = me
    me.monitor.pathUpdateHandler = { path in
      DispatchQueue.main.async { me.online = path.status == .satisfied }
    }
    me.monitor.start(queue: DispatchQueue(label: "zane.network"))
    let routes: [(String, (FlutterMethodCall, @escaping FlutterResult) -> Void)] = [
      ("vidro/native", { me.native($0, $1) }),
      ("zane/media", { me.media($0, $1) }),
      ("ms/update", { me.update($0, $1) }),
    ]
    for (name, handler) in routes {
      FlutterMethodChannel(name: name, binaryMessenger: registrar.messenger()).setMethodCallHandler(handler)
    }
  }

  // MARK: - vidro/native

  /// Sound out of the loudspeaker, also with the silent switch on and after the microphone was used.
  private static func speaker() {
    ZaneMusic.quiet() // a voice message or a video is about to be heard: the song stops, as on Android
    let s = AVAudioSession.sharedInstance()
    if s.category != .playback { try? s.setCategory(.playback, mode: .default, options: []) }
    try? s.setActive(true)
  }

  private func native(_ call: FlutterMethodCall, _ result: @escaping FlutterResult) {
    let args = call.arguments as? [String: Any] ?? [:]
    switch call.method {
    case "deviceId":
      result((try? DeviceKey.publicKey()).map(DeviceKey.deviceId) ?? "")
    case "sign":
      do {
        let text = args["text"] as? String ?? ""
        let sig = try DeviceKey.sign(Data(text.utf8))
        result(["pub": try DeviceKey.publicKey().base64EncodedString(), "sig": sig.base64EncodedString()])
      } catch {
        result(FlutterError(code: "native", message: "\(error)", details: nil))
      }
    case "login":
      startLogin(args["url"] as? String ?? "", result)
    case "file":
      result(fileURL(args["uri"] as? String ?? "").path)
    case "deviceName":
      result(Self.model())
    case "versionCode":
      result(Self.build())
    case "sigHash", "oldKey":
      result("")
    case "oldBot":
      result(["number": "", "token": ""])
    case "integrityFlags":
      result(Self.integrity())
    case "isOnline":
      result(online)
    case "clipVideo":
      VideoClip.start(args["path"] as? String ?? "", startMs: args["start"] as? Int ?? 0, endMs: args["end"] as? Int ?? 0) { result($0) }
    case "jpeg":
      let made = VideoClip.jpeg(
        rgba: (args["rgba"] as? FlutterStandardTypedData)?.data ?? Data(), width: args["w"] as? Int ?? 0, height: args["h"] as? Int ?? 0,
        quality: Double(args["q"] as? Int ?? 88) / 100)
      result(made.map { FlutterStandardTypedData(bytes: $0) })
    case "clipProgress":
      result(VideoClip.progress())
    case "clipCancel":
      VideoClip.cancel()
      result(true)
    case "videoFrames":
      VideoClip.frames(args["path"] as? String ?? "", args["count"] as? Int ?? 8) { result($0.map { FlutterStandardTypedData(bytes: $0) }) }
    case "speaker":
      Self.speaker()
      result(true)
    case "verify":
      result(false)
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  private static func build() -> Int {
    Int(Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "") ?? 0
  }

  private static func model() -> String {
    var info = utsname()
    uname(&info)
    let id = withUnsafeBytes(of: &info.machine) { raw in
      String(decoding: raw.prefix(while: { $0 != 0 }), as: UTF8.self)
    }
    return "Apple \(id) iOS \(UIDevice.current.systemVersion)"
  }

  /// Signs of a changed phone. Only a hint for the server's log, as on Android: it never blocks anyone.
  private static func integrity() -> String {
    var out: [String] = []
    let marks = ["/Applications/Cydia.app", "/Applications/Sileo.app", "/var/jb", "/usr/sbin/sshd", "/Library/MobileSubstrate/MobileSubstrate.dylib"]
    if marks.contains(where: { FileManager.default.fileExists(atPath: $0) }) { out.append("root") }
    var info = kinfo_proc()
    var size = MemoryLayout<kinfo_proc>.stride
    var mib: [Int32] = [CTL_KERN, KERN_PROC, KERN_PROC_PID, getpid()]
    if sysctl(&mib, u_int(mib.count), &info, &size, nil, 0) == 0, info.kp_proc.p_flag & P_TRACED != 0 { out.append("debugger") }
    return out.joined(separator: ",")
  }

  private func startLogin(_ address: String, _ result: @escaping FlutterResult) {
    guard let url = URL(string: address), url.host == "accounts.google.com" else {
      return result(FlutterError(code: "login", message: "bad address", details: nil))
    }
    let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "zanebot") { [weak self] back, error in
      self?.login = nil
      if let back = back { return result(back.absoluteString) }
      if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin { return result("") }
      result(FlutterError(code: "login", message: error?.localizedDescription ?? "no answer", details: nil))
    }
    session.presentationContextProvider = self
    login = session
    if !session.start() {
      login = nil
      result(FlutterError(code: "login", message: "could not open the login window", details: nil))
    }
  }

  // MARK: - ms/update (only the parts an iPhone has)

  private func update(_ call: FlutterMethodCall, _ result: @escaping FlutterResult) {
    switch call.method {
    case "versionCode": result(Self.build())
    case "cacheDir": result(FileManager.default.temporaryDirectory.path)
    case "pendingRoute":
      // the main page is open: from now on this phone may show notices
      ZaneNotices.shared.ready()
      result(ZaneNotices.shared.takeRoute())
    case "pendingShare": result(nil)
    default: result(FlutterMethodNotImplemented)
    }
  }

  // MARK: - zane/media

  private func media(_ call: FlutterMethodCall, _ result: @escaping FlutterResult) {
    let args = call.arguments as? [String: Any] ?? [:]
    let uri = args["uri"] as? String ?? ""
    switch call.method {
    case "save":
      save(args["path"] as? String ?? "", args["name"] as? String ?? "video.mp4", args["mime"] as? String ?? "video/mp4", result)
    case "exists":
      result(uri.hasPrefix("zane://") && FileManager.default.fileExists(atPath: fileURL(uri).path))
    case "thumb": // a small picture of a saved photo or video
      let file = fileURL(uri), video = (args["mime"] as? String ?? "").hasPrefix("video/")
      DispatchQueue.global(qos: .userInitiated).async {
        var made: UIImage?
        if video {
          let g = AVAssetImageGenerator(asset: AVURLAsset(url: file))
          g.appliesPreferredTrackTransform = true
          g.maximumSize = CGSize(width: 512, height: 512)
          if let c = (try? g.copyCGImage(at: CMTime(seconds: 1, preferredTimescale: 600), actualTime: nil)) ?? (try? g.copyCGImage(at: .zero, actualTime: nil)) { made = UIImage(cgImage: c) }
        } else if let src = CGImageSourceCreateWithURL(file as CFURL, nil),
          let c = CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 512] as CFDictionary) { made = UIImage(cgImage: c) }
        let data = made?.jpegData(compressionQuality: 0.8)
        DispatchQueue.main.async { result(data.map { FlutterStandardTypedData(bytes: $0) }) }
      }
    case "open":
      preview = fileURL(uri)
      let page = QLPreviewController()
      page.dataSource = self
      present(page, result)
    case "share":
      share(fileURL(uri), result)
    case "pickContact":
      pickContact(result)
    case "shareText":
      share(args["text"] as? String ?? "", result)
    case "play":
      guard let url = URL(string: uri), url.scheme == "https" else {
        return result(FlutterError(code: "media", message: "bad address", details: nil))
      }
      Self.speaker()
      let page = AVPlayerViewController()
      page.player = AVPlayer(url: url)
      present(page, result)
      page.player?.play()
    case "notifGet":
      result(notices)
    case "notifSet":
      UserDefaults.standard.set(args["on"] as? Bool ?? true, forKey: "zane.notices")
      if notices { ZaneNotices.shared.ready() } else { UNUserNotificationCenter.current().removeAllDeliveredNotifications() }
      result(true)
    case "waSetup":
      ZaneNotices.shared.waSetup(number: args["n"] as? String ?? "", key: args["key"] as? String ?? "", device: args["device"] as? String ?? "")
      result(true)
    case "waHas":
      result(ZaneNotices.shared.waHas(args["n"] as? String ?? ""))
    case "waHere":
      ZaneNotices.shared.waOpen(args["chat"] as? String ?? "")
      result(true)
    case "dlProgress", "dlCancel":
      result(true)
    case "dlDone":
      notice(args["title"] as? String ?? "Download complete", args["text"] as? String ?? "")
      result(true)
    case "dlFailed":
      notice(args["title"] as? String ?? "Download failed", args["text"] as? String ?? "")
      result(true)
    default:
      result(FlutterMethodNotImplemented)
    }
  }

  /// Downloads live in the app's own folder (Files > On My iPhone > Zanebot). Photos and videos are also added to Photos.
  private var folder: URL {
    let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("Downloads", isDirectory: true)
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
  }

  /// "zane://file/<name>": only the name is kept, because iOS moves the app's folder with every update.
  private func fileURL(_ uri: String) -> URL {
    let name = (uri.components(separatedBy: "/").last ?? "").removingPercentEncoding ?? ""
    return folder.appendingPathComponent((name as NSString).lastPathComponent)
  }

  private func save(_ path: String, _ name: String, _ mime: String, _ result: @escaping FlutterResult) {
    let clean = name.replacingOccurrences(of: "/", with: "-")
    let target = folder.appendingPathComponent(clean)
    do {
      try? FileManager.default.removeItem(at: target)
      try FileManager.default.moveItem(at: URL(fileURLWithPath: path), to: target)
    } catch {
      return result(FlutterError(code: "media", message: error.localizedDescription, details: nil))
    }
    let uri = "zane://file/" + (clean.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? "file")
    let kind: PHAssetResourceType? = mime.hasPrefix("video/") ? .video : mime.hasPrefix("image/") ? .photo : nil
    guard let type = kind else { return result(uri) }
    let add: (PHAuthorizationStatus) -> Void = { _ in
      // no permission, or a format Photos does not know: the file is still in the app and in Files
      PHPhotoLibrary.shared().performChanges({
        PHAssetCreationRequest.forAsset().addResource(with: type, fileURL: target, options: nil)
      }, completionHandler: { _, _ in DispatchQueue.main.async { result(uri) } })
    }
    if #available(iOS 14, *) {
      PHPhotoLibrary.requestAuthorization(for: .addOnly, handler: add)
    } else {
      PHPhotoLibrary.requestAuthorization(add)
    }
  }

  private func share(_ item: Any, _ result: @escaping FlutterResult) {
    let page = UIActivityViewController(activityItems: [item], applicationActivities: nil)
    if let view = top()?.view, let pop = page.popoverPresentationController {   // iPad
      pop.sourceView = view
      pop.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 0, height: 0)
      pop.permittedArrowDirections = []
    }
    present(page, result)
  }

  private func window() -> UIWindow? {
    let all = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }
    return all.first(where: { $0.isKeyWindow }) ?? all.first
  }

  private func top() -> UIViewController? {
    var page = window()?.rootViewController
    while let next = page?.presentedViewController { page = next }
    return page
  }

  private func present(_ page: UIViewController, _ result: @escaping FlutterResult) {
    guard let host = top() else { return result(FlutterError(code: "media", message: "no window", details: nil)) }
    host.present(page, animated: true) { result(true) }
  }

  private var notices: Bool { ZaneNotices.on }

  private func notice(_ title: String, _ text: String) {
    guard notices, UIApplication.shared.applicationState != .active else { return }
    ZaneNotices.show(id: UUID().uuidString, title: title, text: text, open: "downloads")
  }
}

extension ZaneNative: ASWebAuthenticationPresentationContextProviding {
  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window() ?? ASPresentationAnchor() }
}

/// Choosing one contact to share in a chat.
extension ZaneNative: CNContactPickerDelegate {
  func pickContact(_ result: @escaping FlutterResult) {
    picked(nil)   // an earlier list that was closed without an answer
    guard let host = top() else { return result(FlutterError(code: "media", message: "no window", details: nil)) }
    contact = result
    let page = CNContactPickerViewController()
    page.delegate = self
    host.present(page, animated: true)
  }

  private func picked(_ value: Any?) {
    let done = contact
    contact = nil
    done?(value)
  }

  func contactPickerDidCancel(_ picker: CNContactPickerViewController) { picked(nil) }

  func contactPicker(_ picker: CNContactPickerViewController, didSelect c: CNContact) {
    func clean(_ s: String) -> String {
      s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: ";", with: "\\;").replacingOccurrences(of: ",", with: "\\,")
        .replacingOccurrences(of: "\r", with: " ").replacingOccurrences(of: "\n", with: " ")
    }
    let phones = c.phoneNumbers.prefix(10).map { $0.value.stringValue }
    var name = [c.givenName, c.familyName].filter { !$0.isEmpty }.joined(separator: " ")
    if name.isEmpty { name = c.organizationName }
    if name.isEmpty { name = phones.first ?? "Contact" }
    name = String(name.prefix(100))
    var lines = ["BEGIN:VCARD", "VERSION:3.0", "N:\(clean(c.familyName));\(clean(c.givenName));;;", "FN:\(clean(name))"]
    for p in phones {
      // with the number in "waid" WhatsApp shows its Message button (only sure for a number with its country code)
      let digits = p.filter { ("0"..."9").contains($0) }
      lines.append(p.trimmingCharacters(in: .whitespaces).hasPrefix("+") ? "TEL;type=CELL;waid=\(digits):\(clean(p))" : "TEL;type=CELL:\(clean(p))")
    }
    for e in c.emailAddresses.prefix(5) { lines.append("EMAIL:\(clean(e.value as String))") }
    lines.append("END:VCARD")
    picked(["name": name, "vcard": lines.joined(separator: "\n")])
  }
}

extension ZaneNative: QLPreviewControllerDataSource {
  func numberOfPreviewItems(in controller: QLPreviewController) -> Int { preview == nil ? 0 : 1 }
  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    (preview ?? folder) as NSURL
  }
}

/// This phone's identity: a P-256 key in the keychain (in the Secure Enclave when the phone lets us). The private half
/// can never be read out, not even by this app, and it stays when the app is deleted and installed again.
enum DeviceKey {
  private static let tag = Data("online.zanebot.device".utf8)
  private static var cached: SecKey?

  static func deviceId(_ pub: Data) -> String {
    "ios-" + String(SHA256.hash(data: pub).map { String(format: "%02x", $0) }.joined().prefix(40))
  }

  static func publicKey() throws -> Data {
    guard let pub = SecKeyCopyPublicKey(try key()) else { throw fail("no public key") }
    var error: Unmanaged<CFError>?
    guard let data = SecKeyCopyExternalRepresentation(pub, &error) as Data? else { throw fail("no public key") }
    return data
  }

  static func sign(_ data: Data) throws -> Data {
    var error: Unmanaged<CFError>?
    guard let sig = SecKeyCreateSignature(try key(), .ecdsaSignatureMessageX962SHA256, data as CFData, &error) as Data? else {
      throw fail("could not sign: \(String(describing: error?.takeRetainedValue()))")
    }
    return sig
  }

  private static func fail(_ text: String) -> Error { NSError(domain: "zane.key", code: 1, userInfo: [NSLocalizedDescriptionKey: text]) }

  private static func key() throws -> SecKey {
    if let k = cached { return k }
    let query: [String: Any] = [
      kSecClass as String: kSecClassKey, kSecAttrApplicationTag as String: tag,
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecReturnRef as String: true,
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecSuccess, let found = item {
      let k = found as! SecKey
      cached = k
      return k
    }
    // anything but "there is none" (for example a locked phone) must not make a second key: that would be a new phone id
    guard status == errSecItemNotFound else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    guard let made = create(enclave: true) ?? create(enclave: false) else { throw fail("could not make a key") }
    cached = made
    return made
  }

  private static func create(enclave: Bool) -> SecKey? {
    guard let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly, enclave ? .privateKeyUsage : [], nil) else { return nil }
    var attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom, kSecAttrKeySizeInBits as String: 256,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true, kSecAttrApplicationTag as String: tag, kSecAttrAccessControl as String: access,
        kSecAttrIsExtractable as String: false,
      ] as [String: Any],
    ]
    if enclave { attributes[kSecAttrTokenID as String] = kSecAttrTokenIDSecureEnclave }
    return SecKeyCreateRandomKey(attributes as CFDictionary, nil)
  }
}

/// Notices from the bot server (replies, payments, the end of a plan). Apple allows a push from a server only for apps with
/// a paid developer account, so this phone asks for them itself: every 20 seconds while the app is open, for a short time
/// after it is closed, and after that whenever iOS wakes the app in the background (iOS alone decides how often).
final class ZaneNotices: NSObject, UNUserNotificationCenterDelegate {
  static let shared = ZaneNotices()
  private static let task = "online.zanebot.notices"
  private static let server = "https://bot.zanebot.online"
  private static let lastKey = "zane.notices.last"
  static var on: Bool { UserDefaults.standard.object(forKey: "zane.notices") as? Bool ?? true }

  private var timer: Timer?
  private var ticket = ""
  private var ticketUntil = Date.distantPast
  private var busy = false
  private var route: String?
  private var extra: UIBackgroundTaskIdentifier = .invalid

  /// From AppDelegate, before the app has finished starting: iOS accepts the background task only then.
  static func start() {
    _ = BGTaskScheduler.shared.register(forTaskWithIdentifier: task, using: .main) { shared.run($0) }
    UNUserNotificationCenter.current().delegate = shared
    // Reply and Mark as read under the notification of a chat
    UNUserNotificationCenter.current().setNotificationCategories([
      UNNotificationCategory(identifier: "wa", actions: [
        UNTextInputNotificationAction(identifier: "reply", title: "Reply", options: []),
        UNNotificationAction(identifier: "read", title: "Mark as read", options: []),
      ], intentIdentifiers: [], options: []),
    ])
    let center = NotificationCenter.default
    center.addObserver(shared, selector: #selector(opened), name: UIApplication.didBecomeActiveNotification, object: nil)
    center.addObserver(shared, selector: #selector(closed), name: UIApplication.didEnterBackgroundNotification, object: nil)
  }

  func ready() {
    guard Self.on else { return }
    UserDefaults.standard.set(true, forKey: "zane.notices.ready")
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    if UIApplication.shared.applicationState == .active { opened() }
  }

  func takeRoute() -> String? {
    defer { route = nil }
    return route
  }

  @objc private func opened() {
    endExtra()
    UIApplication.shared.applicationIconBadgeNumber = 0
    timer?.invalidate()
    guard Self.on, UserDefaults.standard.bool(forKey: "zane.notices.ready") else { return }
    check { _ in }
    timer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in self?.check { _ in } }
  }

  @objc private func closed() {
    guard Self.on, UserDefaults.standard.bool(forKey: "zane.notices.ready") else { timer?.invalidate(); return }
    plan()
    // iOS gives about half a minute: the timer goes on until then, so a quick reply still comes at once
    endExtra()
    extra = UIApplication.shared.beginBackgroundTask { [weak self] in
      self?.timer?.invalidate()
      self?.endExtra()
    }
  }

  private func endExtra() {
    guard extra != .invalid else { return }
    UIApplication.shared.endBackgroundTask(extra)
    extra = .invalid
  }

  private func plan() {
    let next = BGAppRefreshTaskRequest(identifier: Self.task)
    next.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
    try? BGTaskScheduler.shared.submit(next)
  }

  private func run(_ work: BGTask) {
    guard Self.on else { return work.setTaskCompleted(success: true) }
    plan()
    var done = false
    let finish: (Bool) -> Void = { ok in
      DispatchQueue.main.async {
        guard !done else { return }
        done = true
        work.setTaskCompleted(success: ok)
      }
    }
    work.expirationHandler = { finish(false) }
    check(finish)
  }

  static func show(id: String, title: String, text: String, open: String) {
    let content = UNMutableNotificationContent()
    content.title = title
    content.body = text
    content.sound = .default
    content.userInfo = ["open": open]
    UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: content, trigger: nil), withCompletionHandler: nil)
  }

  // MARK: the server

  private func call(_ path: String, body: [String: Any]?, headers: [String: String], _ then: @escaping ([String: Any]?) -> Void) {
    guard let url = URL(string: Self.server + path) else { return then(nil) }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
    for (k, v) in headers { request.setValue(v, forHTTPHeaderField: k) }
    if let body = body {
      request.httpMethod = "POST"
      request.setValue("application/json", forHTTPHeaderField: "Content-Type")
      request.httpBody = try? JSONSerialization.data(withJSONObject: body)
    }
    URLSession.shared.dataTask(with: request) { data, _, _ in
      let answer = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
      DispatchQueue.main.async { then(answer) }
    }.resume()
  }

  /// The same signed hello as in ios_gate.dart. skew = the server's clock minus this phone's.
  private func hello(skew: Int64 = 0, again: Bool = true, _ then: @escaping (Bool) -> Void) {
    if !ticket.isEmpty, Date() < ticketUntil { return then(true) }
    let now = Int64(Date().timeIntervalSince1970 * 1000)
    let at = now + skew
    let nonce = UUID().uuidString
    guard let pub = try? DeviceKey.publicKey(), let sig = try? DeviceKey.sign(Data("zanebot-ios|\(at)|\(nonce)".utf8)) else { return then(false) }
    let body: [String: Any] = ["pub": pub.base64EncodedString(), "sig": sig.base64EncodedString(), "at": at, "nonce": nonce]
    call("/api/ios/hello", body: body, headers: [:]) { answer in
      if let t = answer?["ticket"] as? String {
        self.ticket = t
        self.ticketUntil = Date(timeIntervalSinceNow: 5 * 3600)
        return then(true)
      }
      if again, answer?["error"] as? String == "clock", let server = (answer?["now"] as? NSNumber)?.int64Value {
        return self.hello(skew: server - now, again: false, then)
      }
      then(false)
    }
  }

  // MARK: WhatsApp messages and online alerts (see server/bot/wapush.js)

  private static let waKey = "zane.wa", waSeen = "zane.wa.seen"
  private var here = "", waBusy = false
  private var wa: [String: String]? { UserDefaults.standard.dictionary(forKey: Self.waKey) as? [String: String] }

  /// An empty key = none of them any more on this phone.
  func waSetup(number: String, key: String, device: String) {
    let d = UserDefaults.standard
    if number.isEmpty || key.isEmpty || device.isEmpty {
      d.removeObject(forKey: Self.waKey)
      d.removeObject(forKey: Self.waSeen)
      return waClear { _ in true }
    }
    d.set(["n": number, "key": key, "device": device], forKey: Self.waKey)
    checkWa { _ in }
  }

  func waHas(_ number: String) -> Bool { wa?["n"] == number }

  /// The chat on the screen gives no notification.
  func waOpen(_ chat: String) {
    here = chat
    if !chat.isEmpty { waClear { $0 == "wa:" + chat } }
  }

  private func waClear(_ which: @escaping (String) -> Bool) {
    let center = UNUserNotificationCenter.current()
    center.getDeliveredNotifications { list in
      let ids = list.map { $0.request.identifier }.filter { $0.hasPrefix("wa:") && which($0) }
      if !ids.isEmpty { center.removeDeliveredNotifications(withIdentifiers: ids) }
    }
  }

  private func waCall(_ path: String, _ more: [String: Any], _ then: @escaping ([String: Any]?) -> Void) {
    guard let me = wa else { return then(nil) }
    var body: [String: Any] = more
    for (k, v) in me { body[k] = v }
    call("/api/wapush" + path, body: body, headers: [:], then)
  }

  private func checkWa(_ then: @escaping (Bool) -> Void) {
    guard Self.on, wa != nil, !waBusy else { return then(true) }
    waBusy = true
    waCall("", [:]) { answer in
      self.waBusy = false
      if answer?["error"] as? String == "bad_key" {
        self.waSetup(number: "", key: "", device: "")
        return then(true)
      }
      guard let items = answer?["items"] as? [[String: Any]] else { return then(false) }
      let old = UserDefaults.standard.dictionary(forKey: Self.waSeen) as? [String: NSNumber] ?? [:]
      var seen: [String: NSNumber] = [:]
      for item in items {
        guard let chat = item["chat"] as? String, let at = item["at"] as? NSNumber else { continue }
        seen[chat] = at
        if at.int64Value <= (old[chat]?.int64Value ?? 0) { continue }
        let jid = item["jid"] as? String ?? chat
        if UIApplication.shared.applicationState == .active, chat == self.here { continue }
        self.waShow(item, chat: chat, jid: jid)
      }
      UserDefaults.standard.set(seen, forKey: Self.waSeen)
      self.waClear { id in seen[String(id.dropFirst(3))] == nil }
      then(true)
    }
  }

  private func waShow(_ item: [String: Any], chat: String, jid: String) {
    let msgs = item["msgs"] as? [[String: Any]] ?? []
    let group = item["group"] as? Bool ?? false
    let content = UNMutableNotificationContent()
    content.title = item["title"] as? String ?? "WhatsApp"
    content.body = msgs.suffix(4).map { m in
      let who = m["who"] as? String ?? ""
      return (group && !who.isEmpty ? who + ": " : "") + (m["text"] as? String ?? "")
    }.joined(separator: "\n")
    content.sound = .default
    content.threadIdentifier = "wa:" + chat
    content.userInfo = ["open": "wa:chat:" + jid, "chat": chat]
    if item["reply"] as? Bool == true { content.categoryIdentifier = "wa" }
    let show = {
      UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "wa:" + chat, content: content, trigger: nil), withCompletionHandler: nil)
    }
    guard item["face"] as? Bool == true, let me = wa, let url = URL(string: Self.server + "/api/wapush/face") else { return show() }
    var body: [String: Any] = ["chat": jid]
    for (k, v) in me { body[k] = v }
    var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 6)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = try? JSONSerialization.data(withJSONObject: body)
    URLSession.shared.dataTask(with: request) { data, response, _ in
      if (response as? HTTPURLResponse)?.statusCode == 200, let data = data, UIImage(data: data) != nil {
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".jpg")
        if (try? data.write(to: file)) != nil, let photo = try? UNNotificationAttachment(identifier: "face", url: file, options: nil) { content.attachments = [photo] }
      }
      DispatchQueue.main.async { show() }
    }.resume()
  }

  /// Both kinds: what Shamzzz sends, and the chats.
  private func check(_ then: @escaping (Bool) -> Void) {
    checkWa { chats in self.checkNews { news in then(chats && news) } }
  }

  private func checkNews(_ then: @escaping (Bool) -> Void) {
    if busy { return then(true) }
    busy = true
    hello { ok in
      guard ok else { self.busy = false; return then(false) }
      let last = (UserDefaults.standard.object(forKey: Self.lastKey) as? NSNumber)?.int64Value ?? 0
      self.call("/api/ios/notices?after=\(last)", body: nil, headers: ["x-ios": self.ticket]) { answer in
        self.busy = false
        guard let items = answer?["items"] as? [[String: Any]] else {
          self.ticket = ""
          return then(false)
        }
        var newest = last
        for item in items {
          guard let id = (item["id"] as? NSNumber)?.int64Value, id > last else { continue }
          newest = max(newest, id)
          Self.show(id: "zane-\(id)", title: item["title"] as? String ?? "Zanora", text: item["body"] as? String ?? "", open: item["open"] as? String ?? "")
        }
        if newest > last { UserDefaults.standard.set(NSNumber(value: newest), forKey: Self.lastKey) }
        then(true)
      }
    }
  }

  // MARK: UNUserNotificationCenterDelegate

  /// The app is open: the notice still shows at the top.
  func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
    if #available(iOS 14, *) { completionHandler([.banner, .list, .sound]) } else { completionHandler([.alert, .sound]) }
  }

  /// A tap: the Dart side asks for the page when the app comes to the front (pendingRoute).
  func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
    let info = response.notification.request.content.userInfo
    if let chat = info["chat"] as? String, ["reply", "read"].contains(response.actionIdentifier) {
      let words = (response as? UNTextInputNotificationResponse)?.userText ?? ""
      let reply = response.actionIdentifier == "reply"
      if reply && words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { return completionHandler() }
      waCall(reply ? "/reply" : "/read", reply ? ["chat": chat, "text": words] : ["chat": chat]) { answer in
        if reply, answer?["ok"] as? Bool != true { Self.show(id: "wa-not-sent", title: "Not sent", text: "Tap to open the chat", open: info["open"] as? String ?? "") }
        completionHandler()
      }
      return
    }
    if response.actionIdentifier != UNNotificationDismissActionIdentifier { route = info["open"] as? String }
    completionHandler()
  }
}
