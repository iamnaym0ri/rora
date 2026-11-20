import Foundation

var checks = 0
func check(_ condition: @autoclosure () -> Bool, _ label: String) {
    precondition(condition(), label)
    checks += 1
}

let post = URL(string: "https://app.rorasocial.com/s/verse-post/303/3452")!
let profile = "https://rorasocial.com/s/profile/someone"
check(RoraSharePolicy.link(post.absoluteString) == post, "post URL passes unchanged")
check(RoraSharePolicy.link(profile)?.absoluteString == profile, "profile host passes unchanged")
// Release 2.2.19k short links.
for short in ["https://post.rorasocial.com/123", "https://invite.rorasocial.com/aesthetics",
              "https://invite.rorasocial.com/aB3dE5gH9k/aesthetics", "https://profile.rorasocial.com/someone"] {
    check(RoraSharePolicy.link(short)?.absoluteString == short, "short link passes unchanged")
}
for value in [nil, "", "http://rorasocial.com/s/post/1", "https://rorasocial.com.evil.test/",
              "https://post.rorasocial.com.evil.test/1", "https://x.post.rorasocial.com/1",
              "https://api.rorasocial.com/", "https://127.0.0.1/", "https://rorasocial.com:8443/",
              "https://name:password@rorasocial.com/", "file:///private/secret", "javascript:alert(1)",
              "https://rorasocial.com/#secret", "https://rorasocial.com/white space",
              "https://rorasocial.com/\n", "https://rorasocial.com/\\evil",
              "https://rorasocial.com/" + String(repeating: "a", count: 2048)] as [String?] {
    check(RoraSharePolicy.link(value) == nil, "unsafe URL rejected")
}
check(RoraSharePolicy.destination("other", link: post) == nil, "caller cannot choose arbitrary app")
check(RoraSharePolicy.destination("instagram", link: post)?.appURLs.first?.scheme == "instagram", "Instagram")
check(RoraSharePolicy.destination("tiktok", link: post)?.appURLs.map(\.scheme) == ["snssdk1233", "snssdk1180"], "both TikTok variants")
check(RoraSharePolicy.destination("discord", link: post)?.appURLs.first?.scheme == "discord", "Discord")

// A nested share URL must remain one parameter, including +, &, = and %.
let nested = URL(string: "https://rorasocial.com/s/profile/a+b?tab=a%26b&room=c=d")!
let x = RoraSharePolicy.destination("x", link: nested)!
guard case .website(let xWebsite) = x.fallback else { fatalError("X keeps its web composer") }
for (url, key) in [(x.appURLs[0], "message"), (xWebsite, "url")] {
    let parts = URLComponents(url: url, resolvingAgainstBaseURL: false)!
    check(parts.queryItems?.count == 1, "one composer argument")
    check(parts.queryItems?.first?.name == key, "correct composer parameter")
    check(parts.queryItems?.first?.value == nested.absoluteString, "link round-trips without injection")
    check(parts.percentEncodedQuery?.contains("+") == false, "form decoding preserves plus")
}
for target in ["instagram", "tiktok", "discord", "x"] {
    let destination = RoraSharePolicy.destination(target, link: post)!
    if target == "x" {
        check(xWebsite.scheme == "https", "X HTTPS fallback")
    } else {
        check(destination.fallback == .shareSheet, "absent or failed app uses Share to: \(target)")
    }
    check(!destination.appURLs.isEmpty, "native candidates present")
}
print("SharePolicyFixtures: \(checks) checks passed")
