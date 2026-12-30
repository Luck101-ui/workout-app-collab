import SwiftUI
import Capacitor
import Security

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        WorkoutBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

class WorkoutBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(WorkoutSecretsPlugin())
    }
}

@objc(WorkoutSecretsPlugin)
class WorkoutSecretsPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "WorkoutSecretsPlugin"
    let jsName = "WorkoutSecrets"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configuration", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestConnection", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reportTest", returnType: CAPPluginReturnPromise)
    ]
    private var service: String { (Bundle.main.bundleIdentifier ?? "workout") + ".credentials" }
    private func query(_ key: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: key]
    }
    @objc func get(_ call: CAPPluginCall) {
        guard call.getString("key") == "sync-token" else { call.reject("Unknown credential"); return }
        var q = query("sync-token")
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(q as CFDictionary, &result)
        if status == errSecItemNotFound { call.resolve(["value": ""]); return }
        guard status == errSecSuccess, let data = result as? Data, let value = String(data: data, encoding: .utf8) else { call.reject("Credential is unavailable"); return }
        call.resolve(["value": value])
    }
    @objc func set(_ call: CAPPluginCall) {
        guard call.getString("key") == "sync-token", let value = call.getString("value"), let data = value.data(using: .utf8) else { call.reject("Invalid credential"); return }
        let q = query("sync-token")
        let attributes: [String: Any] = [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        var status = SecItemUpdate(q as CFDictionary, attributes as CFDictionary)
        if status == errSecItemNotFound {
            var item = q
            attributes.forEach { item[$0.key] = $0.value }
            status = SecItemAdd(item as CFDictionary, nil)
        }
        guard status == errSecSuccess else { call.reject("Could not save credential"); return }
        call.resolve()
    }
    @objc func requestConnection(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let alert = UIAlertController(title: "Connect your private server", message: "Paste your private Workout link or enter the HTTPS address and your access code.", preferredStyle: .alert)
            alert.addTextField { field in field.placeholder = "https://your-private-server"; field.text = call.getString("url"); field.keyboardType = .URL; field.isSecureTextEntry = true; field.autocapitalizationType = .none; field.autocorrectionType = .no }
            alert.addTextField { field in field.placeholder = "Access code (if separate)"; field.isSecureTextEntry = true; field.autocapitalizationType = .none; field.autocorrectionType = .no }
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in call.resolve(["cancelled": true]) })
            alert.addAction(UIAlertAction(title: "Connect", style: .default) { _ in call.resolve(["url": alert.textFields?[0].text ?? "", "token": alert.textFields?[1].text ?? ""]) })
            self.bridge?.viewController?.present(alert, animated: true)
        }
    }
    @objc func configuration(_ call: CAPPluginCall) {
        #if DEBUG
        let requestedMode = ProcessInfo.processInfo.environment["WORKOUT_SELF_TEST"] ?? ""
        let mode = ["write", "read", "personal", "profiles"].contains(requestedMode) ? requestedMode : ""
        let requestedDatabase = ProcessInfo.processInfo.environment["WORKOUT_TEST_DATABASE"] ?? ""
        let testDatabase = requestedDatabase.range(of: "^workout_test_[a-z0-9_]+$", options: .regularExpression) != nil ? requestedDatabase : mode == "personal" ? "workout_personal_test" : "workout_test"
        call.resolve(["testMode": mode, "database": mode.isEmpty ? "workout" : testDatabase])
        #else
        call.resolve(["testMode": "", "database": "workout"])
        #endif
    }
    @objc func reportTest(_ call: CAPPluginCall) {
        #if DEBUG
        guard !(ProcessInfo.processInfo.environment["WORKOUT_SELF_TEST"] ?? "").isEmpty, let report = call.getObject("report"), JSONSerialization.isValidJSONObject(report) else { call.reject("Test mode is disabled"); return }
        do {
            let data = try JSONSerialization.data(withJSONObject: report, options: [.sortedKeys])
            let url = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("native-test.json")
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            call.resolve()
        } catch { call.reject("Could not write test result") }
        #else
        call.reject("Test mode is disabled")
        #endif
    }
}
