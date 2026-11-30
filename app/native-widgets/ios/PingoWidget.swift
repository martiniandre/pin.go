// pin.go iOS 17+ interactive WidgetKit extension (RF-25, RNF-04, RNF-19)
// Shared via App Group: group.app.pingo.mobile

import AppIntents
import SwiftUI
import WidgetKit

struct PingoWidgetSnapshot: Codable {
    let petName: String
    let petColor: String
    let petState: String
    let lives: Int
    let maxLives: Int
    let todayMl: Int
    let goalMl: Int
    let defaultCupMl: Int
    let defaultBottleMl: Int
    let updatedAt: String
}

struct PingoPendingTap: Codable {
    let id: String
    let container: String
    let volumeMl: Int
    let loggedAt: String
    let source: String
}

enum PingoAppGroup {
    static let suiteName = "group.app.pingo.mobile"
    static let snapshotKey = "pingo.widget.snapshot"
    static let pendingTapsKey = "pingo.widget.pending_taps"
}

struct LogWaterIntent: AppIntent {
    static var title: LocalizedStringResource = "Log water"

    @Parameter(title: "Container")
    var container: String

    init() {
        self.container = "cup"
    }

    init(container: String) {
        self.container = container
    }

    func perform() async throws -> some IntentResult {
        guard let defaults = UserDefaults(suiteName: PingoAppGroup.suiteName) else {
            return .result()
        }
        let decoder = JSONDecoder()
        let encoder = JSONEncoder()
        let existingSnapshot: PingoWidgetSnapshot = {
            if let raw = defaults.string(forKey: PingoAppGroup.snapshotKey),
               let data = raw.data(using: .utf8),
               let decoded = try? decoder.decode(PingoWidgetSnapshot.self, from: data) {
                return decoded
            }
            return PingoWidgetSnapshot(
                petName: "Pingo",
                petColor: "blue",
                petState: "happy",
                lives: 2,
                maxLives: 4,
                todayMl: 0,
                goalMl: 2000,
                defaultCupMl: 250,
                defaultBottleMl: 500,
                updatedAt: ISO8601DateFormatter().string(from: Date())
            )
        }()

        let volume = container == "bottle" ? existingSnapshot.defaultBottleMl : existingSnapshot.defaultCupMl
        let tap = PingoPendingTap(
            id: UUID().uuidString.lowercased(),
            container: container,
            volumeMl: volume,
            loggedAt: ISO8601DateFormatter().string(from: Date()),
            source: "widget"
        )

        var pending: [PingoPendingTap] = []
        if let raw = defaults.string(forKey: PingoAppGroup.pendingTapsKey),
           let data = raw.data(using: .utf8),
           let decoded = try? decoder.decode([PingoPendingTap].self, from: data) {
            pending = decoded
        }
        pending.append(tap)

        if let pendingData = try? encoder.encode(pending),
           let pendingJson = String(data: pendingData, encoding: .utf8) {
            defaults.set(pendingJson, forKey: PingoAppGroup.pendingTapsKey)
        }

        let updatedSnapshot = PingoWidgetSnapshot(
            petName: existingSnapshot.petName,
            petColor: existingSnapshot.petColor,
            petState: existingSnapshot.petState == "fainted" ? "happy" : existingSnapshot.petState,
            lives: max(1, existingSnapshot.lives),
            maxLives: existingSnapshot.maxLives,
            todayMl: existingSnapshot.todayMl + volume,
            goalMl: existingSnapshot.goalMl,
            defaultCupMl: existingSnapshot.defaultCupMl,
            defaultBottleMl: existingSnapshot.defaultBottleMl,
            updatedAt: tap.loggedAt
        )

        if let snapData = try? encoder.encode(updatedSnapshot),
           let snapJson = String(data: snapData, encoding: .utf8) {
            defaults.set(snapJson, forKey: PingoAppGroup.snapshotKey)
        }

        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}
