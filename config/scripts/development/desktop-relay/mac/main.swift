import Cocoa
import WebKit
import CryptoKit

@MainActor
final class OrcaWindow: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private let check = CommandLine.arguments.contains("--self-check")
    private let entry = Bundle.main.url(forResource: "index", withExtension: "html")!
    private var window: NSWindow?
    private var page: WKWebView!

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let data = try? Data(contentsOf: entry),
              Data(SHA256.hash(data: data)).base64EncodedString() == pageDigest else { exit(3) }
        let config = WKWebViewConfiguration()
        let store = PairingKeychain(testID: check ? UUID() : nil)
        config.userContentController.addScriptMessageHandler(
            PairingHandler(entry: entry, store: store), contentWorld: .page, name: "orca2Pairing"
        )
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        if check {
            let capture = "window.failures=[];addEventListener('error',e=>failures.push(e.message));addEventListener('securitypolicyviolation',e=>failures.push(e.violatedDirective))"
            config.userContentController.addUserScript(WKUserScript(source: capture, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let frame = NSRect(x: 0, y: 0, width: 980, height: 720)
        page = WKWebView(frame: frame, configuration: config)
        page.navigationDelegate = self
        if check {
            DispatchQueue.main.asyncAfter(deadline: .now() + 15) { exit(2) }
        } else {
            let bar = NSMenu()
            let appMenu = NSMenu()
            appMenu.addItem(withTitle: "退出 Orca2", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
            bar.addItem(NSMenuItem()); bar.items.last?.submenu = appMenu
            let edit = NSMenu(title: "编辑")
            for (name, selector, key) in [("撤销","undo:","z"),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
                edit.addItem(withTitle: name, action: NSSelectorFromString(selector), keyEquivalent: key)
            }
            bar.addItem(NSMenuItem()); bar.items.last?.submenu = edit
            let menu = NSMenu(title: "窗口")
            menu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
            menu.addItem(withTitle: "关闭", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
            bar.addItem(NSMenuItem()); bar.items.last?.submenu = menu
            NSApp.mainMenu = bar
            let w = NSWindow(contentRect: frame, styleMask: [.titled,.closable,.miniaturizable,.resizable], backing: .buffered, defer: false)
            w.title = "Orca2  ·  远程设备"
            w.contentMinSize = NSSize(width: 450, height: 400)
            w.contentView = page
            w.isRestorable = false
            w.isReleasedWhenClosed = false
            w.center()
            window = w
            w.makeKeyAndOrderFront(nil)
        }
        page.loadFileURL(entry, allowingReadAccessTo: entry)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.targetFrame?.isMainFrame == true && action.request.url == entry ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard check else { return }
        // React's first render can complete after didFinish.
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
            webView.evaluateJavaScript("""
            [document.querySelector('h1')?.textContent ?? '-',
            !!document.querySelector('input[type=password]:enabled') && !!document.querySelector('input[type=checkbox]:checked'),typeof crypto.randomUUID,
            typeof WebSocket, ...window.failures].join('|')
            """) { value, error in
                let report = value as? String ?? error?.localizedDescription ?? "no response"
                print("Orca2 WebKit self-check", report)
                exit(report == "远程设备|true|function|function" ? 0 : 1)
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

MainActor.assumeIsolated {
    let arguments = CommandLine.arguments
    if arguments.count == 3, let id = UUID(uuidString: arguments[2]),
       ["--test-write", "--test-read"].contains(arguments[1]) {
        let sample = PairingKeychain(testID: id)
        do {
            if arguments[1] == "--test-write" {
                try sample.save("test-initial")
                try sample.save("test-restored")
            } else {
                defer { try? sample.remove() }
                guard try sample.read() == "test-restored" else { exit(4) }
                try sample.remove()
                guard try sample.read() == nil else { exit(5) }
            }
            print("Orca2 isolated keychain check passed")
            exit(0)
        } catch { exit(6) }
    }
    let application = NSApplication.shared
    let delegate = OrcaWindow()
    application.delegate = delegate
    if CommandLine.arguments.contains("--self-check") {
        application.setActivationPolicy(.prohibited)
    } else {
        application.setActivationPolicy(.regular)
    }
    application.run()
}
