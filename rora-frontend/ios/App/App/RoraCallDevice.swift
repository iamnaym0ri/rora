import AVFoundation
import Capacitor
import CoreHaptics
import UIKit

private enum RoraCallAudioError: Error { case inactive }

/// Main-queue device effects. No call signalling or media capture lives here;
/// the existing shared call controller owns those lifetimes. A call's audio
/// session starts only in the foreground and stays up in the background, so
/// the call continues there (owner, 9 Nov 2026; UIBackgroundModes audio).
final class RoraCallDevice {
    private var engine: CHHapticEngine?
    private var player: CHHapticPatternPlayer?
    private var ringTimeout: DispatchWorkItem?
    private var observers: [NSObjectProtocol] = []
    private var audioActive = false
    private var previousAudio: (AVAudioSession.Category, AVAudioSession.Mode, AVAudioSession.CategoryOptions)?
    private let session = AVAudioSession.sharedInstance()

    init() {
        observe(UIApplication.willResignActiveNotification) { $0.stopRing() }
        observe(UIApplication.didEnterBackgroundNotification) { $0.stopRing() }
        observe(UIApplication.willTerminateNotification) { $0.stop() }
        observe(AVAudioSession.mediaServicesWereResetNotification) { $0.stop() }
        observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification,
            object: session, queue: .main) { [weak self] note in
                if (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) == AVAudioSession.InterruptionType.began.rawValue {
                    self?.stop()
                }
            })
        observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification,
            object: session, queue: .main) { [weak self] _ in
                guard let self, self.audioActive else { return }
                // WebRTC can change category when a track starts. Restore only
                // the routing policy, without forcing a connected accessory off.
                do { try self.configureAudio() }
                catch { self.stop(); CAPLog.print("Rora call audio route unavailable") }
            })
    }

    private func observe(_ name: Notification.Name, effect: @escaping (RoraCallDevice) -> Void) {
        observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
            if let self { effect(self) }
        })
    }

    func setRing(active: Bool, maxMs: Int?) -> Bool {
        if !active { stopRing(); return false }
        guard UIApplication.shared.applicationState == .active, !audioActive,
              CHHapticEngine.capabilitiesForHardware().supportsHaptics else { stopRing(); return false }
        // Duplicate true does not reset the 35-second budget.
        if engine != nil { return true }
        do {
            let duration = RoraCallPolicy.ringDuration(maxMs)
            let newEngine = try CHHapticEngine()
            newEngine.playsHapticsOnly = true
            newEngine.isMutedForAudio = true
            let events = RoraCallPolicy.pulses(duration: duration).map { pulse in
                CHHapticEvent(eventType: .hapticContinuous,
                    parameters: [CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.7)],
                    relativeTime: pulse.start, duration: pulse.duration)
            }
            let newPlayer = try newEngine.makePlayer(with: CHHapticPattern(events: events, parameters: []))
            let stopped: () -> Void = { [weak self, weak newEngine] in
                DispatchQueue.main.async {
                    guard let self, let newEngine, self.engine === newEngine else { return }
                    self.stopRing()
                }
            }
            newEngine.stoppedHandler = { _ in stopped() }
            newEngine.resetHandler = stopped
            engine = newEngine
            player = newPlayer
            try newEngine.start()
            try newPlayer.start(atTime: CHHapticTimeImmediate)
            let timeout = DispatchWorkItem { [weak self] in self?.stopRing() }
            ringTimeout = timeout
            DispatchQueue.main.asyncAfter(deadline: .now() + duration, execute: timeout)
            return true
        } catch {
            stopRing()
            return false
        }
    }

    func stopRing() {
        ringTimeout?.cancel()
        ringTimeout = nil
        try? player?.stop(atTime: CHHapticTimeImmediate)
        player = nil
        engine?.stop(completionHandler: nil)
        engine = nil
    }

    private func configureAudio() throws {
        let options: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetoothHFP, .allowBluetoothA2DP]
        if session.category != .playAndRecord || session.mode != .voiceChat || session.categoryOptions != options {
            // defaultToSpeaker honors headset insertion/removal and Bluetooth;
            // overrideOutputAudioPort(.speaker) would steal those routes.
            try session.setCategory(.playAndRecord, mode: .voiceChat, options: options)
        }
    }

    func setAudio(active: Bool) throws -> String {
        guard active else { stopAudio(); return "system" }
        guard UIApplication.shared.applicationState == .active else {
            stopAudio()
            // "system" is also a successful accessory route. Reject refusal so
            // the bridge reports CALL_AUDIO_UNAVAILABLE and JS tears down.
            throw RoraCallAudioError.inactive
        }
        stopRing()
        if !audioActive {
            previousAudio = (session.category, session.mode, session.categoryOptions)
        }
        do {
            try configureAudio()
            try session.setActive(true)
            audioActive = true
            return session.currentRoute.outputs.contains { $0.portType == .builtInSpeaker } ? "speaker" : "system"
        } catch { stopAudio(); throw error }
    }

    private func stopAudio() {
        guard audioActive || previousAudio != nil else { return }
        audioActive = false
        let previous = previousAudio
        previousAudio = nil
        // Native routing cannot restart tracks, unmute, or reconnect a call.
        // Release focus even if restoring a previous category fails.
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
        if let previous { try? session.setCategory(previous.0, mode: previous.1, options: previous.2) }
    }

    func stop() { stopRing(); stopAudio() }

    deinit {
        observers.forEach(NotificationCenter.default.removeObserver)
        stop()
    }
}

extension RoraDevicePlugin {
    @objc func setIncomingRing(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            call.resolve(["ringing": self.callDevice.setRing(active: call.getBool("active") ?? false,
                                                            maxMs: call.getInt("maxMs"))])
        }
    }

    @objc func setCallAudio(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            do { call.resolve(["route": try self.callDevice.setAudio(active: call.getBool("active") ?? false)]) }
            catch { call.reject("Call audio is unavailable. Try again.", "CALL_AUDIO_UNAVAILABLE") }
        }
    }
}
