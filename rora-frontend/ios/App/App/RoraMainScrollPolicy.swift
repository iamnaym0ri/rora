import Foundation

enum RoraMainScrollPolicy {
    static func holdsOuterOrigin(url: URL?, localURL: URL, isPhone: Bool) -> Bool {
        guard let url,
              url.scheme == localURL.scheme,
              url.host == localURL.host,
              url.port == localURL.port else { return false }
        if url.path == "/main" || url.path.hasPrefix("/main/") { return true }
        // Phone Settings owns an inner scrollport, including lifecycle dialogs.
        // Keep editor focus from panning the outer view and hiding their header.
        if isPhone && url.path == "/settings" { return true }
        let parts = url.pathComponents
        // B6: phone Verse runtimes own DOM scrollports too. WKWebView must
        // keep its outer origin while those scrollports reveal focused fields.
        // Keep iPad's existing policy; this change is measured on iPhone.
        if isPhone && parts.count >= 3 && parts[1] == "verse" { return true }
        // main.jsx/ProfileRouteEntry render MainShell at /profile/:username,
        // outside /main. Its inner DOM scrollports need the same native hold.
        return parts == ["/", "profile"]
            || (parts.count == 3 && parts[1] == "profile")
    }
}
