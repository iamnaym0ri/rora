import Foundation

/// Outbound links only. The product router and server still own destination
/// resolution and membership. Keep these hosts aligned with App.entitlements.
enum RoraSharePolicy {
    static let hosts: Set<String> = ["app.rorasocial.com", "rorasocial.com"]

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

    struct Destination {
        let appURLs: [URL]
        let website: URL
    }

    static func destination(_ target: String?, link: URL) -> Destination? {
        switch target {
        case "instagram":
            return Destination(appURLs: [URL(string: "instagram://app")!],
                               website: URL(string: "https://www.instagram.com/")!)
        case "tiktok":
            return Destination(appURLs: [URL(string: "snssdk1233://")!, URL(string: "snssdk1180://")!],
                               website: URL(string: "https://www.tiktok.com/")!)
        case "discord":
            return Destination(appURLs: [URL(string: "discord://")!],
                               website: URL(string: "https://discord.com/channels/@me")!)
        case "x":
            return Destination(appURLs: [composer("twitter://post", key: "message", link: link)],
                               website: composer("https://twitter.com/intent/tweet", key: "url", link: link))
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
