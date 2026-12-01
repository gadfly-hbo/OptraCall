#!/usr/bin/env python3
"""Real Chrome browser verification for Issue #170 synthetic UI Demo."""
from __future__ import annotations

import json
import pathlib
import sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEMO_HTML = ROOT / "ui-demo.html"
OUT_DIR = pathlib.Path(__file__).resolve().parent
DEMO_URL = DEMO_HTML.as_uri()

VIEWPORTS = [
    ("1440x1000", 1440, 1000),
    ("1024x900", 1024, 900),
    ("390x844", 390, 844),
]


def assert_no_overflow(page, label: str, report: list[dict]) -> None:
    metrics = page.evaluate(
        """() => ({
            innerWidth: window.innerWidth,
            scrollWidth: document.documentElement.scrollWidth,
            bodyScrollWidth: document.body.scrollWidth,
            theme: document.documentElement.dataset.theme
        })"""
    )
    ok = metrics["scrollWidth"] <= metrics["innerWidth"] and metrics["bodyScrollWidth"] <= metrics["innerWidth"]
    report.append({"check": label, "ok": ok, **metrics})
    if not ok:
        raise AssertionError(f"Horizontal overflow in {label}: {metrics}")


def main() -> int:
    console_errors: list[str] = []
    page_errors: list[str] = []
    outbound_requests: list[str] = []
    overflow_checks: list[dict] = []
    interaction_checks: list[dict] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=True,
            args=["--no-sandbox", "--disable-gpu"],
        )
        context = browser.new_context(viewport={"width": 1440, "height": 1000})
        page = context.new_page()

        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on(
            "request",
            lambda req: outbound_requests.append(req.url)
            if not req.url.startswith("file://")
            else None,
        )

        page.goto(DEMO_URL, wait_until="load")

        # 1. Default B1 deny-detail desktop (1440x1000 light)
        assert_no_overflow(page, "task-b1-1440-light", overflow_checks)
        rail_w = page.locator("#rail").bounding_box()["width"]
        assert abs(rail_w - 180) <= 1, f"Expected 180px rail, got {rail_w}"
        assert not page.locator("#btn-mobile-menu").is_visible(), "Mobile menu button must be hidden on 1440px"
        interaction_checks.append({"check": "rail-width-180px-and-desktop-nav-clean", "ok": True, "width": rail_w})
        page.screenshot(path=str(OUT_DIR / "01-task-b1-1440-light.png"), full_page=True)

        # 2. Open 540px drawer, verify inert + width + Escape focus restore
        open_btn = page.locator("#btn-open-drawer")
        open_btn.click()
        drawer = page.locator("#dispatch-drawer")
        drawer.wait_for(state="visible")
        drawer_box = drawer.bounding_box()
        assert abs(drawer_box["width"] - 540) <= 1, f"Expected 540px drawer, got {drawer_box['width']}"
        inert_state = page.evaluate(
            "() => ({ rail: document.getElementById('rail').inert, shell: document.getElementById('shell').inert })"
        )
        assert inert_state == {"rail": True, "shell": True}, f"Expected inert backdrop, got {inert_state}"
        assert_no_overflow(page, "drawer-b1-1440-light", overflow_checks)

        # Verify default zero disclosures, exact optracall-work/v2 fence/keys, and live SHA-256 update
        sha_zero = page.locator("#preview-sha").inner_text()
        preview_zero = page.locator("#preview-body").inner_text()
        assert "```optracall-work/v2\n" in preview_zero
        assert '"protocol":"optracall-work/v2"' in preview_zero
        assert '"action":"register"' in preview_zero
        assert '"disclosures":[]' in preview_zero
        assert "memberPackPolicyFingerprint" not in preview_zero, "Host-local policy must not leak into cloud register JSON"
        page.locator("#f-disclose-def").check()
        sha_one = page.locator("#preview-sha").inner_text()
        assert sha_one != sha_zero, "Expected preview SHA-256 to change when disclosure checked"
        assert '"def-repurchase-v2.1"' in page.locator("#preview-body").inner_text()
        page.locator("#f-disclose-def").uncheck()
        assert page.locator("#preview-sha").inner_text() == sha_zero
        # Verify blocked checkboxes remain disabled
        blocked_disabled = page.locator(".check.blocked input[type='checkbox']").evaluate_all(
            "els => els.every(e => e.disabled && !e.checked)"
        )
        assert blocked_disabled, "Blocked disclosure checkboxes must stay disabled & unchecked"
        page.screenshot(path=str(OUT_DIR / "02-drawer-b1-1440-light.png"), full_page=False)

        # Scroll drawer body to bottom to capture byte-exact rendered Issue preview & irreversible warning
        page.evaluate("() => { const el = document.getElementById('drawer-body'); el.scrollTop = el.scrollHeight; }")
        page.screenshot(path=str(OUT_DIR / "02b-drawer-preview-1440-light.png"), full_page=False)

        # Verify Escape closes drawer and restores focus to trigger button (HTML <dialog> close event is async)
        page.keyboard.press("Escape")
        drawer.wait_for(state="hidden")
        page.wait_for_function("() => document.activeElement && document.activeElement.id === 'btn-open-drawer'", timeout=2000)

        # Regression check (MAJOR-1): verify #btn-open-drawer-empty inside empty 外部协作 tab works
        page.locator('[data-tab="external"]').click()
        page.locator("#btn-open-drawer-empty").click()
        drawer.wait_for(state="visible")
        page.keyboard.press("Escape")
        drawer.wait_for(state="hidden")
        page.wait_for_function("() => document.activeElement && document.activeElement.id === 'btn-open-drawer-empty'", timeout=2000)
        page.locator('[data-tab="chat"]').click()
        interaction_checks.append(
            {"check": "drawer-540px-v2-wire-inert-sha-escape-and-empty-tab-btn", "ok": True, "shaZero": sha_zero, "shaOne": sha_one}
        )

        # 3. Confirm dispatch -> zero polling -> manual pull -> review -> revoke freeze -> cloud cancel
        page.locator("#btn-open-drawer").click()
        drawer.wait_for(state="visible")
        page.locator("#drawer-confirm").click()
        drawer.wait_for(state="hidden")
        assert "已发布，尚未拉取" in page.locator("#main").inner_text()

        # Simulate cloud delivery; local must NOT auto-refresh until manual pull
        page.locator("#btn-sim-cloud").click()
        assert "已发布，尚未拉取" in page.locator("#main").inner_text()
        page.locator("#btn-manual-pull").click()
        assert "repurchase-methodology-template.md" in page.locator("#main").inner_text()
        assert "userQuoteEligible: false" in page.locator("#main").inner_text()
        page.locator("#btn-review-supplement").click()
        main_after_supp = page.locator("#main").inner_text()
        assert '"protocol":"optracall-work/v2"' in main_after_supp
        assert '"action":"supplement"' in main_after_supp
        assert '"revision":1' in main_after_supp

        # Simulate revocation -> 409 freeze + cloud cancel + pull confirmation
        page.locator("#btn-sim-revoke").click()
        assert "409 member_pack_permission_changed" in page.locator("#main").inner_text()
        assert "已发到 GitHub 的历史工单字节" in page.locator("#main").inner_text()
        page.evaluate("() => { document.getElementById('toast').hidden = true; }")
        page.screenshot(path=str(OUT_DIR / "03-external-revoked-1440-light.png"), full_page=True)

        page.locator("#btn-send-cancel").click()
        assert "已发送云端取消请求" in page.locator("#main").inner_text()
        page.locator("#btn-manual-pull").click()
        assert "云端已 CAS 确认取消" in page.locator("#main").inner_text()
        interaction_checks.append({"check": "dispatch-pull-review-v2-control-revoke-cancel-lifecycle", "ok": True})

        # 4. Option A blocked state (no dead-end)
        page.locator("#btn-reset").click()
        page.locator("#sel-scheme").select_option("A")
        main_text_a = page.locator("#main").inner_text()
        assert "external_profile_forbidden" in main_text_a
        assert "不再误导您去“任务账号连接”开启 GitHub" in main_text_a
        page.evaluate("() => { document.getElementById('toast').hidden = true; }")
        page.screenshot(path=str(OUT_DIR / "04-option-a-blocked-1440-light.png"), full_page=True)
        interaction_checks.append({"check": "option-a-no-dead-end", "ok": True})

        # 5. Option B2 allowlist manual-only drawer + local sensitive hint warning + draft isolation
        page.locator("#sel-scheme").select_option("B2")
        page.locator("#sel-scope").select_option("allowlist")
        page.locator("#btn-open-drawer").click()
        drawer.wait_for(state="visible")
        assert page.locator("#f-goal").input_value() == "", "B2 allowlist must start with blank manual Goal"
        page.locator("#btn-fill-leak-test").click()
        dlp_text = page.locator("#dlp-warning").inner_text()
        assert "星桥店" in dlp_text and "会员号" in dlp_text
        page.evaluate("() => { document.getElementById('toast').hidden = true; }")
        page.screenshot(path=str(OUT_DIR / "05-drawer-b2-allowlist-warning-1440-light.png"), full_page=False)
        page.locator("#drawer-cancel").click()
        drawer.wait_for(state="hidden")

        # Verify switching back to deny-detail retains its own default non-empty draft
        page.locator("#sel-scope").select_option("deny-detail")
        page.locator("#btn-open-drawer").click()
        drawer.wait_for(state="visible")
        assert "会员复购率" in page.locator("#f-goal").input_value(), "deny-detail draft must remain intact after visiting allowlist"
        page.keyboard.press("Escape")
        drawer.wait_for(state="hidden")

        # Regression check (MAJOR-1): Scheme C rail enterprise switch works even when both toggle buttons exist
        page.locator("#sel-scheme").select_option("C")
        page.locator("#btn-rail-ent-switch").click()  # turn OFF -> now both #btn-toggle-ent-switch & #btn-rail-ent-switch exist
        assert "enterprise_dispatch_switch_disabled" in page.locator("#main").inner_text()
        page.locator("#btn-rail-ent-switch").click()  # turn back ON via rail button
        assert page.locator("#btn-open-drawer").is_visible(), "Rail enterprise switch must toggle back ON"
        interaction_checks.append({"check": "option-b2-allowlist-manual-dlp-draft-isolation-and-scheme-c-rail-toggle", "ok": True})

        # 6. Compare view (CE-01..06 & D01..07) in dark mode
        page.locator("#btn-reset").click()
        page.locator('.rail .nav a[data-view="compare"]').click()
        compare_text = page.locator("#main").inner_text()
        for ce_id in ("CE-01", "CE-02", "CE-03", "CE-04", "CE-05", "CE-06"):
            assert ce_id in compare_text, f"Missing {ce_id} in #compare"
        page.locator('[data-dec-id="D05"][data-dec-val="D05-B"]').click()
        assert "D05=D05-B" in page.locator("#main").inner_text()
        page.locator("#btn-theme").click()  # switch to dark
        assert_no_overflow(page, "compare-1440-dark", overflow_checks)
        page.evaluate("() => { document.getElementById('toast').hidden = true; }")
        page.screenshot(path=str(OUT_DIR / "06-compare-1440-dark.png"), full_page=True)
        interaction_checks.append({"check": "compare-ce01-ce06-and-d01-d07-interactive", "ok": True})

        # 7. Setup view in 1024x900 dark & light
        page.locator('.rail .nav a[data-view="setup"]').click()
        page.set_viewport_size({"width": 1024, "height": 900})
        assert not page.locator("#btn-mobile-menu").is_visible(), "Mobile menu button must be hidden on 1024px"
        assert_no_overflow(page, "setup-1024-dark", overflow_checks)
        page.evaluate("() => { document.getElementById('toast').hidden = true; }")
        page.screenshot(path=str(OUT_DIR / "07-setup-1024-dark.png"), full_page=True)

        # 8. Matrix sweep across all 3 viewports x 2 themes x 3 views
        for vp_name, w, h in VIEWPORTS:
            page.set_viewport_size({"width": w, "height": h})
            for theme in ("light", "dark"):
                cur_theme = page.evaluate("() => document.documentElement.dataset.theme")
                if cur_theme != theme:
                    page.locator("#btn-theme").click()
                for view in ("task", "compare", "setup"):
                    if w <= 760:
                        page.locator("#btn-mobile-menu").click()
                        page.locator(f'[data-mobile-view="{view}"]').click()
                    else:
                        page.locator(f'.rail .nav a[data-view="{view}"]').click()
                    assert_no_overflow(page, f"{view}-{vp_name}-{theme}", overflow_checks)

        # Capture key responsive screenshots: 1024x900 task light, 390x844 task light & dark + mobile drawer
        page.set_viewport_size({"width": 1024, "height": 900})
        if page.evaluate("() => document.documentElement.dataset.theme") != "light":
            page.locator("#btn-theme").click()
        page.locator('.rail .nav a[data-view="task"]').click()
        page.evaluate("() => { document.getElementById('toast').hidden = true; }")
        page.screenshot(path=str(OUT_DIR / "08-task-b1-1024-light.png"), full_page=True)

        page.set_viewport_size({"width": 390, "height": 844})
        assert page.locator("#btn-mobile-menu").is_visible(), "Mobile menu button must be visible on 390px"
        assert_no_overflow(page, "task-390-light-final", overflow_checks)
        page.screenshot(path=str(OUT_DIR / "09-task-b1-390-light.png"), full_page=True)

        page.locator("#btn-theme").click()  # dark
        assert_no_overflow(page, "task-390-dark-final", overflow_checks)
        page.screenshot(path=str(OUT_DIR / "10-task-b1-390-dark.png"), full_page=True)

        page.locator("#btn-open-drawer").click()
        drawer.wait_for(state="visible")
        mobile_drawer_w = drawer.bounding_box()["width"]
        assert abs(mobile_drawer_w - 390) <= 2, f"Expected full-width drawer on 390px, got {mobile_drawer_w}"
        assert_no_overflow(page, "drawer-390-dark", overflow_checks)
        page.screenshot(path=str(OUT_DIR / "11-drawer-b1-390-dark.png"), full_page=False)
        page.keyboard.press("Escape")
        drawer.wait_for(state="hidden")

        browser.close()

    assert not console_errors, f"Console errors: {console_errors}"
    assert not page_errors, f"Page errors: {page_errors}"
    assert not outbound_requests, f"Unexpected outbound network requests: {outbound_requests}"

    summary = {
        "demoUrl": DEMO_URL,
        "consoleErrors": console_errors,
        "pageErrors": page_errors,
        "outboundRequests": outbound_requests,
        "overflowChecksTotal": len(overflow_checks),
        "overflowChecksPassed": sum(1 for c in overflow_checks if c["ok"]),
        "interactionChecks": interaction_checks,
        "screenshots": sorted(p.name for p in OUT_DIR.glob("*.png")),
    }
    (OUT_DIR / "browser-verification.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
