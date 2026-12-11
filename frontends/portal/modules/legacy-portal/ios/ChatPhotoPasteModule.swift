import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

public final class ChatPhotoPasteModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ChatPhotoPaste")
    View(ChatPhotoPasteView.self) {
      Events("onPhotoPaste", "onPasteError")
    }
  }
}

// Keep React Native's text field, selection and keyboard handling. Only the
// composer nested in this view opts into image items offered by the keyboard.
final class ChatPhotoPasteView: ExpoView, UITextPasteDelegate {
  let onPhotoPaste = EventDispatcher()
  let onPasteError = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    NotificationCenter.default.addObserver(self, selector: #selector(editingBegan),
      name: UITextField.textDidBeginEditingNotification, object: nil)
  }

  @objc private func editingBegan(_ notification: Notification) {
    guard let field = notification.object as? UITextField, field.isDescendant(of: self) else { return }
    let types = field.pasteConfiguration?.acceptableTypeIdentifiers ?? [UTType.text.identifier]
    field.pasteConfiguration = UIPasteConfiguration(acceptableTypeIdentifiers:
      types.contains(UTType.image.identifier) ? types : types + [UTType.image.identifier])
    field.pasteDelegate = self
  }

  func textPasteConfigurationSupporting(_ supporting: UITextPasteConfigurationSupporting,
                                        transform item: UITextPasteItem) {
    let provider = item.itemProvider
    guard provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) else {
      item.setDefaultResult()
      return
    }
    item.setNoResult()
    let supported = ["public.jpeg", "public.png", "com.compuserve.gif", "public.heic",
                     "public.heif", "org.webmproject.webp", "public.avif"]
    if let identifier = provider.registeredTypeIdentifiers.first(where: { supported.contains($0) }),
       let type = UTType(identifier) {
      provider.loadFileRepresentation(forTypeIdentifier: identifier) { [weak self] url, _ in
        guard let url else { self?.pasteFailed(); return }
        do {
          let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
          guard size > 0, size <= 32 * 1024 * 1024 else { self?.pasteFailed(); return }
          let destination = Self.destination(type)
          try FileManager.default.copyItem(at: url, to: destination)
          self?.received(destination, type, size)
        } catch { self?.pasteFailed() }
      }
    } else {
      provider.loadObject(ofClass: UIImage.self) { [weak self] object, _ in
        guard let image = object as? UIImage, let data = image.pngData(),
              data.count <= 32 * 1024 * 1024 else { self?.pasteFailed(); return }
        do {
          let destination = Self.destination(.png)
          try data.write(to: destination, options: .atomic)
          self?.received(destination, .png, data.count)
        } catch { self?.pasteFailed() }
      }
    }
  }

  nonisolated private static func destination(_ type: UTType) -> URL {
    FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
      .appendingPathExtension(type.preferredFilenameExtension ?? "png")
  }

  nonisolated private func received(_ url: URL, _ type: UTType, _ size: Int) {
    DispatchQueue.main.async { [weak self] in
      guard let self, self.window != nil else {
        try? FileManager.default.removeItem(at: url)
        return
      }
      self.onPhotoPaste(["uri": url.absoluteString, "mime": type.preferredMIMEType ?? "image/png",
                         "name": "Pasted photo." + url.pathExtension, "size": size])
    }
  }

  nonisolated private func pasteFailed() {
    DispatchQueue.main.async { [weak self] in self?.onPasteError([:]) }
  }
}
