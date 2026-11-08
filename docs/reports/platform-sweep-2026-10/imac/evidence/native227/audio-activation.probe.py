"""Host fixture of the exact production setAudio body, with fake OS adapters.

No device/AVAudioSession is touched. Call check_go(ios-build) before running.
--baseline reads the released file via Git; otherwise reads the managed source.
"""
import hashlib, json, pathlib, subprocess, sys, tempfile

root = pathlib.Path(__file__).resolve().parents[6]
path = 'rora-frontend/ios/App/App/RoraCallDevice.swift'
release = 'f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9'
baseline = '--baseline' in sys.argv
source = (subprocess.check_output(['git', 'show', release + ':' + path], cwd=root).decode()
          if baseline else (root / path).read_text())
start = source.index('    func setAudio(active: Bool) throws -> String {')
depth = 0
for end in range(source.index('{', start), len(source)):
    depth += (source[end] == '{') - (source[end] == '}')
    if depth == 0:
        body = source[start:end + 1]
        break

# Only the actual method body is extracted. UIKit state and AVAudioSession are
# test doubles; this checks control flow, not device audio routing.
shim = '''
import Foundation
enum RoraCallAudioError: Error { case inactive }
enum FixtureError: Error { case activation }
enum AppState { case active, inactive, background }
final class UIApplication {
    static let shared = UIApplication()
    var applicationState = AppState.active
}
enum Port { case builtInSpeaker, headphones }
struct Output { let portType: Port }
final class Session {
    var category = "before", mode = "before", categoryOptions = 0
    var currentRoute: (outputs: [Output], fixture: Bool) = ([Output(portType: .builtInSpeaker)], true)
    var activations = 0, fail = false
    func setActive(_ value: Bool) throws { activations += 1; if fail { throw FixtureError.activation } }
}
final class Device {
    let session = Session()
    var audioActive = false, stopped = 0, ringStops = 0
    var previousAudio: (String, String, Int)?
    func configureAudio() throws {}
    func stopRing() { ringStops += 1 }
    func stopAudio() { stopped += 1; audioActive = false; previousAudio = nil }
'''
checks = '''
}
var failures: [String] = [], count = 0
func check(_ value: @autoclosure () -> Bool, _ label: String) {
    count += 1
    if !value() { failures.append(label) }
}
for state in [AppState.inactive, AppState.background] {
    UIApplication.shared.applicationState = state
    let device = Device()
    device.audioActive = true
    device.previousAudio = ("old", "old", 1)
    var refused = false
    do { _ = try device.setAudio(active: true) } catch { refused = true }
    check(refused, "inactive activation must reject, not return a valid route")
    check(device.stopped == 1 && !device.audioActive && device.previousAudio == nil, "refusal releases prior route")
    check(device.session.activations == 0, "refusal never activates OS audio")
}
UIApplication.shared.applicationState = .active
let speaker = Device()
check((try? speaker.setAudio(active: true)) == "speaker", "active speaker route unchanged")
check(speaker.audioActive && speaker.session.activations == 1 && speaker.ringStops == 1, "active call owns route and stops ring")
let headset = Device()
headset.session.currentRoute.outputs = [Output(portType: .headphones)]
check((try? headset.setAudio(active: true)) == "system", "accessory system route remains a success")
UIApplication.shared.applicationState = .background
check((try? headset.setAudio(active: false)) == "system" && !headset.audioActive, "inactive cleanup stays idempotent success")
UIApplication.shared.applicationState = .active
let failed = Device(); failed.session.fail = true
var activationFailed = false
do { _ = try failed.setAudio(active: true) } catch { activationFailed = true }
check(activationFailed && failed.stopped == 1 && !failed.audioActive, "OS activation errors propagate and release")
let object: [String: Any] = ["pass": failures.isEmpty, "checks": count, "failures": failures]
print(String(data: try! JSONSerialization.data(withJSONObject: object, options: [.sortedKeys]), encoding: .utf8)!)
'''
with tempfile.TemporaryDirectory(prefix='rora-native227-audio-') as directory:
    folder = pathlib.Path(directory)
    (folder / 'main.swift').write_text(shim + body + checks)
    subprocess.run(['xcrun', 'swiftc', str(folder / 'main.swift'), '-o', str(folder / 'probe')], check=True)
    result = json.loads(subprocess.check_output([str(folder / 'probe')]))
result.update({'baseline': baseline, 'sourceSHA256': hashlib.sha256(source.encode()).hexdigest(),
               'bodySHA256': hashlib.sha256(body.encode()).hexdigest(),
               'proof': 'C/host Swift fixture, exact production method with fake OS adapters'})
print(json.dumps(result, indent=2))
sys.exit(0 if result['pass'] else 1)
