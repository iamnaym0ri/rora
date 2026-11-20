import Foundation

/// Outbound links only. The product router and server still own destination
/// resolution and membership. Keep these hosts aligned with App.entitlements,
/// sharePolicy.js (SHARE_URL_HOSTS) and RoraSharePlugin.java. Release 2.2.19k
/// adds the short-link hosts, which the app and the server now hand out.
enum RoraSharePolicy {
    static let hosts: Set<String> = ["app.rorasocial.com", "rorasocial.com",
                                     "post.rorasocial.com", "invite.rorasocial.com", "profile.rorasocial.com"]

    static func link(_ value: String?) -> URL? {
        guard let value, !value.isEmpty, value.utf8.count <= 2048,
              !value.unicodeScalars.contains(where: { $0.value <= 32 || $0.value == 127 }),
              !value.contains("\\"),
              let parts = URLComponents(string: value), parts.scheme == "https",
              let host = parts.host, hosts.contains(host),
              parts.user == nil, parts.password == nil, parts.port == nil,
              parts.fragment == nil,
              let url = parts.url else { return nil }
        return url
    }

    enum Fallback: Equatable {
        case shareSheet
        case website(URL)
    }

    struct Destination {
        let appURLs: [URL]
        let fallback: Fallback
    }

    static func destination(_ target: String?, link: URL) -> Destination? {
        switch target {
        case "instagram":
            return Destination(appURLs: [URL(string: "instagram://app")!],
                               fallback: .shareSheet)
        case "tiktok":
            return Destination(appURLs: [URL(string: "snssdk1233://")!, URL(string: "snssdk1180://")!],
                               fallback: .shareSheet)
        case "discord":
            return Destination(appURLs: [URL(string: "discord://")!],
                               fallback: .shareSheet)
        case "x":
            return Destination(appURLs: [composer("twitter://post", key: "message", link: link)],
                               fallback: .website(composer("https://twitter.com/intent/tweet", key: "url", link: link)))
        default:
            return nil
        }
    }

    private static func composer(_ base: String, key: String, link: URL) -> URL {
        var parts = URLComponents(string: base)!
        parts.queryItems = [URLQueryItem(name: key, value: link.absoluteString)]
        // Form-style query decoders treat a literal '+' as a space.
        parts.percentEncodedQuery = parts.percentEncodedQuery?.replacingOccurrences(of: "+", with: "%2B")
        return parts.url!
    }
}
