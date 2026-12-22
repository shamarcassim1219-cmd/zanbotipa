import AVFoundation
import AVKit
import AuthenticationServices
import CryptoKit
import Flutter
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
    case "pendingRoute", "pendingShare": result(nil)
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
    case "open":
      preview = fileURL(uri)
      let page = QLPreviewController()
      page.dataSource = self
      present(page, result)
    case "share":
      share(fileURL(uri), result)
    case "shareText":
      share(args["text"] as? String ?? "", result)
    case "play":
      guard let url = URL(string: uri), url.scheme == "https" else {
        return result(FlutterError(code: "media", message: "bad address", details: nil))
      }
      let page = AVPlayerViewController()
      page.player = AVPlayer(url: url)
      present(page, result)
      page.player?.play()
    case "notifGet":
      result(notices)
    case "notifSet":
      UserDefaults.standard.set(args["on"] as? Bool ?? true, forKey: "zane.notices")
      if notices { askNotices {} }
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

  // MARK: - notices of this phone (Apple allows push from a server only for apps with a paid developer account)

  private var notices: Bool { UserDefaults.standard.object(forKey: "zane.notices") as? Bool ?? true }

  private func askNotices(_ then: @escaping () -> Void) {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { ok, _ in if ok { then() } }
  }

  private func notice(_ title: String, _ text: String) {
    guard notices, UIApplication.shared.applicationState != .active else { return }
    askNotices {
      let content = UNMutableNotificationContent()
      content.title = title
      content.body = text
      content.sound = .default
      UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil), withCompletionHandler: nil)
    }
  }
}

extension ZaneNative: ASWebAuthenticationPresentationContextProviding {
  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { window() ?? ASPresentationAnchor() }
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
