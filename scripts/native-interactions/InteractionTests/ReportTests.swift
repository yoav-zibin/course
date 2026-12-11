import XCTest

final class ReportTests: XCTestCase {
    func testReportKeyboard() {
        continueAfterFailure = false
        XCUIDevice.shared.orientation = .portrait
        let app = XCUIApplication(bundleIdentifier: "edu.columbia.gameportal.starter")
        app.launchEnvironment["BUILDPLAY_LOCAL_UI_TEST"] = "1"
        app.launch()

        let report = app.buttons["bug-report-button"]
        XCTAssertTrue(report.waitForExistence(timeout: 30))
        report.tap()
        let input = app.textViews["Bug or feature request"].firstMatch
        XCTAssertTrue(input.waitForExistence(timeout: 10), app.debugDescription)
        input.tap()
        let keyboard = app.keyboards.firstMatch
        XCTAssertTrue(keyboard.waitForExistence(timeout: 8), app.debugDescription)
        input.typeText("Keyboard layout check")

        let send = app.buttons["Send report"].firstMatch
        XCTAssertTrue(send.waitForExistence(timeout: 8), app.debugDescription)
        let proof = XCTAttachment(screenshot: app.screenshot())
        proof.name = "Send report above the keyboard"
        proof.lifetime = .keepAlways
        add(proof)
        XCTAssertTrue(send.isHittable)
        XCTAssertLessThanOrEqual(send.frame.maxY, keyboard.frame.minY + 1)
    }
}
