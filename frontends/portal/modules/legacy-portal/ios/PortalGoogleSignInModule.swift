import ExpoModulesCore
import GoogleSignIn
import UIKit

public final class PortalGoogleSignInSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey: Any]
  ) -> Bool {
    GIDSignIn.sharedInstance.handle(url)
  }
}

public final class PortalGoogleSignInModule: Module {
  private let clientID = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String
  private var signingIn = false

  public func definition() -> ModuleDefinition {
    Name("PortalGoogleSignIn")

    Function("isConfigured") {
      self.clientID != nil
    }

    AsyncFunction("signIn") { (serverClientID: String, promise: Promise) in
      guard !self.signingIn else {
        promise.resolve()
        return
      }
      guard let clientID = self.clientID,
            clientID.split(separator: "-").first == serverClientID.split(separator: "-").first,
            let presenter = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_GOOGLE_SIGN_IN", "Google sign-in is unavailable. Try again.")
        return
      }
      self.signingIn = true
      let signIn = GIDSignIn.sharedInstance
      signIn.configuration = GIDConfiguration(clientID: clientID, serverClientID: serverClientID)
      signIn.signIn(withPresenting: presenter) { result, error in
        self.signingIn = false
        if let error = error as NSError?,
           error.domain == kGIDSignInErrorDomain, error.code == -5 { // kGIDSignInErrorCodeCanceled
          promise.resolve()
          return
        }
        let token = result?.user.idToken?.tokenString
        // BuildPlay owns the session. The provider credential is only needed for exchange.
        signIn.signOut()
        if let token {
          promise.resolve(token)
        } else {
          promise.reject("ERR_GOOGLE_SIGN_IN", "Google sign-in could not be completed. Try again.")
        }
      }
    }.runOnQueue(.main)

    View(PortalGoogleSignInButton.self) {
      Events("onPress")
      Prop("enabled") { (view: PortalGoogleSignInButton, enabled: Bool) in
        view.button.isEnabled = enabled
      }
    }
  }
}

final class PortalGoogleSignInButton: ExpoView {
  let button = GIDSignInButton(frame: .zero)
  private let onPress = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    button.style = .wide
    button.addTarget(self, action: #selector(pressed), for: .touchUpInside)
    addSubview(button)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
  }

  @objc private func pressed() {
    onPress()
  }
}
