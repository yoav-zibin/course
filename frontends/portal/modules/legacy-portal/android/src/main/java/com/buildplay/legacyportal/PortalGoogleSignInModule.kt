package com.buildplay.legacyportal

import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class PortalGoogleSignInModule : Module() {
  private var signingIn = false

  override fun definition() = ModuleDefinition {
    Name("PortalGoogleSignIn")

    AsyncFunction("signIn") Coroutine { serverClientId: String ->
      withContext(Dispatchers.Main.immediate) { signIn(serverClientId) }
    }
  }

  private suspend fun signIn(serverClientId: String): String? {
    if (signingIn) return null
    val activity = checkNotNull(appContext.currentActivity) { "Google sign-in needs an active window." }
    val manager = CredentialManager.create(activity)
    val request = GetCredentialRequest.Builder()
      .addCredentialOption(GetSignInWithGoogleOption.Builder(serverClientId).build())
      .build()

    signingIn = true
    try {
      val credential = manager.getCredential(activity, request).credential
      check(credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        "Google sign-in returned an unexpected credential type."
      }
      val token = GoogleIdTokenCredential.createFrom(credential.data).idToken
      // BuildPlay owns the app session. Release the provider state so the next
      // explicit sign-in can freely choose another Google account.
      try {
        manager.clearCredentialState(ClearCredentialStateRequest())
      } catch (_: ClearCredentialException) {
        // BuildPlay can still verify the issued token.
      }
      return token
    } catch (_: GetCredentialCancellationException) {
      return null
    } finally {
      signingIn = false
    }
  }
}
