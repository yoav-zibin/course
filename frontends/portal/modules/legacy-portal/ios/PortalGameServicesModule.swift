import ExpoModulesCore
import GameKit
import UIKit

public final class PortalGameServicesModule: Module {
  private let dashboardDelegate = GameServicesDashboardDelegate()
  private var authenticationView: UIViewController?
  private var authenticationPromise: Promise?
  private var allowsPresentation = false
  private var installedHandler = false

  public func definition() -> ModuleDefinition {
    Name("PortalGameServices")

    Function("isConfigured") {
      Bundle.main.object(forInfoDictionaryKey: "BuildPlayGameCenterEnabled") as? Bool == true
    }

    AsyncFunction("playerId") { (interactive: Bool, promise: Promise) in
      let player = GKLocalPlayer.local
      if player.isAuthenticated {
        promise.resolve(player.gamePlayerID)
        return
      }
      guard self.authenticationPromise == nil else {
        promise.resolve()
        return
      }
      self.authenticationPromise = promise
      self.allowsPresentation = interactive
      if let view = self.authenticationView {
        self.presentAuthentication(view)
      } else if !self.installedHandler {
        self.installedHandler = true
        player.authenticateHandler = { [weak self] view, _ in
          DispatchQueue.main.async {
            guard let self else { return }
            self.authenticationView = view
            if let view {
              self.presentAuthentication(view)
            } else {
              self.installedHandler = player.isAuthenticated
              self.completeAuthentication(player.isAuthenticated ? player.gamePlayerID : nil)
            }
          }
        }
      } else {
        self.completeAuthentication(nil)
      }
    }.runOnQueue(.main)

    AsyncFunction("submit") { (playerID: String, leaderboardID: String, wins: Int?, badges: [String: Double], promise: Promise) in
      let player = GKLocalPlayer.local
      guard player.isAuthenticated, player.gamePlayerID == playerID else {
        promise.reject("ERR_GAME_PROFILE", "The Game Center profile changed.")
        return
      }
      Task { @MainActor in
        do {
          if let wins {
            try await GKLeaderboard.submitScore(wins, context: 0, player: player, leaderboardIDs: [leaderboardID])
          }
          guard player.isAuthenticated, player.gamePlayerID == playerID else {
            promise.reject("ERR_GAME_PROFILE", "The Game Center profile changed.")
            return
          }
          let achievements = badges.map { id, progress in
            let achievement = GKAchievement(identifier: id)
            achievement.percentComplete = progress
            return achievement
          }
          if !achievements.isEmpty {
            try await GKAchievement.report(achievements)
          }
          promise.resolve()
        } catch {
          promise.reject("ERR_GAME_SYNC", "Game Center could not sync progress.")
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("show") { (playerID: String, leaderboardID: String, leaderboard: Bool, promise: Promise) in
      let player = GKLocalPlayer.local
      guard player.isAuthenticated, player.gamePlayerID == playerID,
            let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_GAME_PROFILE", "Game Center is unavailable.")
        return
      }
      let view = leaderboard
        ? GKGameCenterViewController(leaderboardID: leaderboardID, playerScope: .global, timeScope: .allTime)
        : GKGameCenterViewController(state: .achievements)
      view.gameCenterDelegate = self.dashboardDelegate
      presenter.present(view, animated: true)
      promise.resolve()
    }.runOnQueue(.main)
  }

  private func presentAuthentication(_ view: UIViewController) {
    guard authenticationPromise != nil, allowsPresentation,
          let presenter = appContext?.utilities?.currentViewController() else {
      completeAuthentication(nil)
      return
    }
    presenter.present(view, animated: true)
  }

  private func completeAuthentication(_ playerID: String?) {
    authenticationPromise?.resolve(playerID)
    authenticationPromise = nil
    allowsPresentation = false
  }

}

private final class GameServicesDashboardDelegate: NSObject, GKGameCenterControllerDelegate {
  func gameCenterViewControllerDidFinish(_ gameCenterViewController: GKGameCenterViewController) {
    gameCenterViewController.dismiss(animated: true)
  }
}
