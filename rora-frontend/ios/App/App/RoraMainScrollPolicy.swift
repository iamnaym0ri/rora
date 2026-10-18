import Foundation

enum RoraMainScrollPolicy {
    static func holdsOuterOrigin(url: URL?, localURL: URL) -> Bool {
        guard let url,
              url.scheme == localURL.scheme,
              url.host == localURL.host,
              url.port == localURL.port else { return false }
        if url.path == "/main" || url.path.hasPrefix("/main/") { return true }
        // main.jsx/ProfileRouteEntry render MainShell at /profile/:username,
        // outside /main. Its inner DOM scrollports need the same native hold.
        // Do not extend this to recipe /verse/.../profile routes or other pages.
        let parts = url.pathComponents
        return parts == ["/", "profile"]
            || (parts.count == 3 && parts[1] == "profile")
    }
}
