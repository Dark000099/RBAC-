from playwright.sync_api import sync_playwright

URL = "http://localhost:56498/?key=2ad65398d8d647d5f958066e6d26a9f41b91c5ea342fe43570b1e58b927eba5d"

with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        headless=True,
    )
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page.goto(URL, wait_until="networkidle", timeout=30000)

    page.locator("#role-student").click()
    page.locator("#tab-settings").click()
    page.locator("#request-reset").click()
    assert page.locator("#request-status").inner_text() == "Pending administrator review"

    page.locator("#role-admin").click()
    page.locator("#tab-password-requests").click()
    page.locator("#reject-request").click()
    assert page.locator("#request-status-admin").inner_text() == "Rejected"

    page.locator("#role-student").click()
    page.locator("#request-reset").click()
    page.locator("#role-admin").click()
    page.locator("#tab-password-requests").click()
    page.locator("#generate-password").click()
    assert page.locator("#temporary-password").inner_text().startswith("TEMP-")

    page.locator("#tab-portal").click()
    assert page.locator("#portal-pending-count").inner_text() == "1"
    assert "1 pending" in page.locator("#portal-pending-summary").inner_text()
    assert page.locator("#open-accounts").is_visible()
    page.locator("#open-accounts").click()
    assert page.locator("#panel-accounts").is_visible()
    page.locator("#tab-portal").click()

    assert page.locator("#open-graph").get_attribute("href") == "/graph"

    page.locator("#tab-accounts").click()
    before = page.locator("[data-account-row]").count()
    page.locator("#create-account").click()
    page.locator("#new-username").fill("faculty2")
    page.locator("#new-display-name").fill("Dr. Sara Khan")
    page.locator("#new-role").select_option("FACULTY")
    page.locator("#save-account").click()
    assert page.locator("[data-account-row]").count() == before + 1
    assert "faculty2" in page.locator("#account-list").inner_text()

    page.locator("#tab-settings").click()
    page.locator("#current-password").fill("old-password")
    page.locator("#new-password").fill("new-password")
    page.locator("#confirm-password").fill("new-password")
    page.locator("#change-password").click()
    assert page.locator("#password-status").inner_text() == "Password updated"

    print("Interactive account prototype passed all actions.")
    browser.close()
