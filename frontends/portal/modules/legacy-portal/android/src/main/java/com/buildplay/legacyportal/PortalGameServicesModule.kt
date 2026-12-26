package com.buildplay.legacyportal

import android.app.Activity
import android.content.pm.PackageManager
import com.google.android.gms.games.PlayGames
import com.google.android.gms.games.leaderboard.LeaderboardVariant
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

class PortalGameServicesModule : Module() {
  private fun activity(): Activity = checkNotNull(appContext.currentActivity)

  override fun definition() = ModuleDefinition {
    Name("PortalGameServices")

    Function("isConfigured") {
      val context = appContext.reactContext
      context != null && context.packageManager.getApplicationInfo(
        context.packageName, PackageManager.GET_META_DATA
      ).metaData?.containsKey("com.google.android.gms.games.APP_ID") == true
    }

    AsyncFunction("playerId") Coroutine { interactive: Boolean ->
      withContext(Dispatchers.Main.immediate) {
        val activity = activity()
        val signIn = PlayGames.getGamesSignInClient(activity)
        val authenticated = signIn.isAuthenticated.awaitResult().isAuthenticated ||
          (interactive && signIn.signIn().awaitResult().isAuthenticated)
        if (authenticated) PlayGames.getPlayersClient(activity).currentPlayerId.awaitResult() else null
      }
    }

    AsyncFunction("submit") Coroutine { playerId: String, leaderboardId: String, wins: Long?, badges: Map<String, Int> ->
      withContext(Dispatchers.Main.immediate) {
        val activity = activity()
        check(PlayGames.getPlayersClient(activity).currentPlayerId.awaitResult() == playerId)
        val achievements = PlayGames.getAchievementsClient(activity)
        val submissions = mutableListOf<Task<*>>()
        if (wins != null) {
          submissions.add(PlayGames.getLeaderboardsClient(activity).submitScoreImmediate(leaderboardId, wins))
        }
        for ((id, steps) in badges) {
          val task = if (steps == 0) achievements.unlockImmediate(id) else achievements.setStepsImmediate(id, steps)
          submissions.add(task)
        }
        Tasks.whenAll(submissions).awaitResult()
        Unit
      }
    }

    AsyncFunction("show") Coroutine { playerId: String, leaderboardId: String, leaderboard: Boolean ->
      withContext(Dispatchers.Main.immediate) {
        val activity = activity()
        check(PlayGames.getPlayersClient(activity).currentPlayerId.awaitResult() == playerId)
        val intent = if (leaderboard) {
          PlayGames.getLeaderboardsClient(activity)
            .getLeaderboardIntent(leaderboardId, LeaderboardVariant.TIME_SPAN_ALL_TIME).awaitResult()
        } else {
          PlayGames.getAchievementsClient(activity).achievementsIntent.awaitResult()
        }
        @Suppress("DEPRECATION")
        activity.startActivityForResult(intent, 7241)
      }
    }
  }

  private suspend fun <T> Task<T>.awaitResult(): T = suspendCancellableCoroutine { continuation ->
    addOnCompleteListener { task ->
      when {
        task.isCanceled -> continuation.cancel()
        task.isSuccessful -> continuation.resume(task.result)
        else -> continuation.resumeWithException(task.exception ?: IllegalStateException("Play Games request failed."))
      }
    }
  }
}
