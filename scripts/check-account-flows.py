import re
import time

from playwright.sync_api import expect, sync_playwright

BASE_URL = "http://localhost:3000"
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
SUFFIX = str(time.time_ns())[-9:]


def login(page, username, password):
    page.goto(BASE_URL, wait_until="networkidle")
    page.locator("#u").fill(username)
    page.locator("#p").fill(password)
    page.get_by_role("button", name="Sign in").click()
    page.wait_for_function(
        "document.body.innerText.toLowerCase().includes('authenticated as') || document.body.innerText.toLowerCase().includes('password change required')"
    )
    if page.get_by_text("Password change required", exact=True).count():
        expect(page.get_by_role("heading", name="Settings")).to_be_visible()
    else:
        expect(page.get_by_text("Authenticated as", exact=True)).to_be_visible()


def logout(page):
    page.get_by_role("button", name="Sign out").click()
    expect(page.get_by_role("button", name="Sign in")).to_be_visible()


def open_settings(page):
    page.get_by_role("tab", name="Settings").click()
    expect(page.get_by_role("heading", name="Settings")).to_be_visible()


def change_password(page, current_password, new_password):
    open_settings(page)
    page.locator("#current-password").fill(current_password)
    page.locator("#new-password").fill(new_password)
    page.locator("#confirm-password").fill(new_password)
    page.get_by_role("button", name="Update password").click()
    expect(page.get_by_text("Password updated.", exact=True)).to_be_visible()


def create_account(page, username, name, role, password):
    page.get_by_role("tab", name="Admin Accounts").click()
    page.get_by_role("button", name="Create account", exact=True).click()
    page.locator("#account-username").fill(username)
    page.locator("#account-name").fill(name)
    page.locator("#account-role").select_option(role)
    page.locator("#account-password").fill(password)
    page.get_by_role("button", name="Create account", exact=True).last.click()
    expect(page.get_by_text(f"@{username}", exact=True)).to_be_visible()


def account_row(page, username):
    return page.locator("div.grid").filter(
        has=page.get_by_text(f"@{username}", exact=True)
    ).last


def request_card(page, username):
    return page.locator("div.rounded-md").filter(
        has=page.get_by_text(f"@{username}", exact=True)
    ).last


def issue_request(page, username, temporary_password):
    card = request_card(page, username)
    card.get_by_role("button", name="Enter temporary password").click()
    card.get_by_label("Temporary password", exact=True).fill(temporary_password)
    card.get_by_label("Confirm temporary password", exact=True).fill(temporary_password)
    card.get_by_role("button", name="Issue temporary password").click()
    expect(
        page.get_by_text(
            f"Temporary password issued for {username}. It is available only in that user's Settings.",
            exact=True,
        )
    ).to_be_visible()
    expect(page.get_by_text(temporary_password, exact=True)).to_have_count(0)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=CHROME, headless=True)
    context = browser.new_context(viewport={"width": 1440, "height": 1000})
    page = context.new_page()

    admin_username = f"ui_admin_{SUFFIX}"
    faculty_username = f"ui_faculty_{SUFFIX}"
    student_username = f"ui_student_{SUFFIX}"
    initial_password = "Initial123!"

    login(page, "admin", "admin123")
    page.get_by_role("tab", name="Admin Portal").wait_for()
    page.get_by_role("tab", name="Admin Accounts").wait_for()
    page.get_by_role("tab", name="Password Requests").wait_for()
    page.get_by_role("tab", name="Settings").wait_for()
    page.get_by_role("link", name="3D Policy Graph", exact=True).wait_for()

    page.get_by_role("tab", name="Admin Portal").click()
    expect(page.get_by_role("heading", name="Admin Portal")).to_be_visible()
    expect(page.get_by_text("Access posture", exact=True)).to_be_visible()
    expect(page.get_by_text("Administrative duties", exact=True)).to_be_visible()
    expect(page.get_by_text("Owner control checklist", exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Open 3D Policy Graph")).to_be_visible()
    expect(
        page.locator('iframe[title="Interactive 3D RBAC permission lattice"]')
    ).to_be_visible()
    portal_panel = page.get_by_role("tabpanel", name="Admin Portal")
    expect(portal_panel.get_by_text("Administrators", exact=True)).to_be_visible()
    expect(portal_panel.get_by_text("Faculty", exact=True)).to_be_visible()
    expect(portal_panel.get_by_text("Students", exact=True)).to_be_visible()

    create_account(page, faculty_username, "UI Faculty", "FACULTY", initial_password)
    create_account(page, admin_username, "UI Administrator", "ADMIN", initial_password)
    create_account(page, student_username, "UI Student", "STUDENT", initial_password)
    expect(page.get_by_text("Created", exact=True).first).to_be_visible()

    faculty_row = account_row(page, faculty_username)
    faculty_row.get_by_role("button", name="Deactivate").click()
    expect(page.get_by_text(f"{faculty_username} is now deactivated.", exact=True)).to_be_visible()
    expect(account_row(page, faculty_username).get_by_text("Deactivated", exact=True)).to_be_visible()
    account_row(page, faculty_username).get_by_role("button", name="Reactivate").click()
    expect(page.get_by_text(f"{faculty_username} is now active.", exact=True)).to_be_visible()
    logout(page)

    login(page, admin_username, initial_password)
    expect(page.get_by_text("Password change required", exact=True)).to_be_visible()
    expect(page.get_by_role("tab", name="Students")).to_have_count(0)
    expect(page.get_by_role("tab", name="Courses")).to_have_count(0)
    change_password(page, initial_password, "AdminChanged456!")
    expect(page.get_by_role("tab", name="Admin Portal")).to_be_visible()
    logout(page)

    login(page, faculty_username, initial_password)
    expect(page.get_by_text("Password change required", exact=True)).to_be_visible()
    expect(page.get_by_role("tab", name="Admin Portal")).to_have_count(0)
    change_password(page, initial_password, "FacultyChanged456!")
    expect(page.get_by_role("tab", name="Students")).to_be_visible()
    expect(page.get_by_role("tab", name="Courses")).to_be_visible()
    expect(page.get_by_role("tab", name="Settings")).to_be_visible()
    open_settings(page)
    page.get_by_role("button", name="Request password reset").click()
    expect(page.get_by_text("Password reset request sent to administrators.", exact=True)).to_be_visible()
    logout(page)

    login(page, "admin", "admin123")
    page.get_by_role("tab", name="Password Requests").click()
    issue_request(page, faculty_username, "FacultyChosenTemp123!")
    logout(page)

    login(page, faculty_username, "FacultyChanged456!")
    expect(page.get_by_text("Password change required", exact=True)).to_be_visible()
    expect(page.get_by_text("FacultyChosenTemp123!", exact=True)).to_have_count(1)
    change_password(page, "FacultyChosenTemp123!", "FacultyRecovered456!")
    expect(page.get_by_role("tab", name="Students")).to_be_visible()
    logout(page)

    login(page, student_username, initial_password)
    expect(page.get_by_text("Password change required", exact=True)).to_be_visible()
    expect(page.get_by_role("tab", name="Students")).to_have_count(0)
    change_password(page, initial_password, "StudentChanged456!")
    expect(page.get_by_role("tab", name="Students")).to_be_visible()
    open_settings(page)
    page.get_by_role("button", name="Request password reset").click()
    expect(page.get_by_text("Password reset request sent to administrators.", exact=True)).to_be_visible()
    logout(page)

    login(page, "admin", "admin123")
    page.get_by_role("tab", name="Password Requests").click()
    expect(page.get_by_role("heading", name="Password Requests")).to_be_visible()
    issue_request(page, student_username, "StudentChosenTemp123!")
    logout(page)

    login(page, student_username, "StudentChanged456!")
    expect(page.get_by_text("Password change required", exact=True)).to_be_visible()
    expect(page.get_by_role("tab", name="Students")).to_have_count(0)
    expect(page.get_by_role("tab", name="Courses")).to_have_count(0)
    expect(page.get_by_text("StudentChosenTemp123!", exact=True)).to_have_count(1)
    change_password(page, "StudentChosenTemp123!", "StudentRecovered456!")
    expect(page.get_by_role("tab", name="Students")).to_be_visible()
    open_settings(page)
    page.get_by_role("button", name="Request password reset").click()
    expect(page.get_by_text("Password reset request sent to administrators.", exact=True)).to_be_visible()
    logout(page)

    login(page, "admin", "admin123")
    page.get_by_role("tab", name="Password Requests").click()
    request_card(page, student_username).get_by_role(
        "button", name="Reject request"
    ).click()
    expect(page.get_by_text(f"Request from {student_username} rejected.", exact=True)).to_be_visible()
    logout(page)

    login(page, student_username, "StudentRecovered456!")
    open_settings(page)
    expect(page.get_by_text("REJECTED", exact=True)).to_be_visible()
    expect(page.get_by_text("Authenticated as", exact=True)).to_be_visible()

    print("Account, recovery, role, and forced-change browser flows passed.")
    browser.close()
