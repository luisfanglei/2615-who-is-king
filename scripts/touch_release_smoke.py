#!/usr/bin/env python3
"""Verify long-press guard is released even when pointerup misses the button."""

from __future__ import annotations

import json
import time
import urllib.request

from cdp_smoke import DevToolsSocket


def evaluate(client: DevToolsSocket, expression: str):
    result = client.evaluate(expression)
    if result.get("exceptionDetails"):
        raise RuntimeError(result["exceptionDetails"])
    return result.get("result", {}).get("value")


def wait_for(client: DevToolsSocket, expression: str, timeout: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if evaluate(client, expression):
            return True
        time.sleep(0.04)
    return False


def main() -> None:
    targets = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    target = next(item for item in targets if item["type"] == "page")
    client = DevToolsSocket(target["webSocketDebuggerUrl"])
    client.call("Page.enable")
    client.call("Runtime.enable")
    client.call("Emulation.setDeviceMetricsOverride", {
        "width": 390,
        "height": 844,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    client.call("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1&touch-release=1.0.6"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"versus\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-play=\"ai\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-ai-character=\"xiaoming\"]').click()")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'")

    evaluate(client, """
      (() => {
        const block = document.querySelector('[data-touch-player="0"][data-touch="block"]');
        const rect = block.getBoundingClientRect();
        block.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true,
          pointerId: 91,
          pointerType: 'touch',
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2
        }));
      })()
    """)
    time.sleep(0.45)
    guarding = evaluate(client, """
      ({
        held: [...window.__classBreak.controls.touchHeldByPlayer[0]],
        state: window.__classBreak.game.fighters[0].state,
        pressedClass: document.querySelector('[data-touch-player="0"][data-touch="block"]').classList.contains('pressed')
      })
    """)
    assert "block" in guarding["held"] and guarding["state"] == "guard", guarding

    evaluate(client, """
      document.body.dispatchEvent(new PointerEvent('pointerup', {
        bubbles: true,
        pointerId: 91,
        pointerType: 'touch'
      }))
    """)
    time.sleep(0.15)
    released = evaluate(client, """
      ({
        held: [...window.__classBreak.controls.touchHeldByPlayer[0]],
        state: window.__classBreak.game.fighters[0].state,
        pressedClass: document.querySelector('[data-touch-player="0"][data-touch="block"]').classList.contains('pressed')
      })
    """)
    assert "block" not in released["held"] and released["state"] != "guard", released
    assert released["pressedClass"] is False, released

    before = evaluate(client, "window.__classBreak.game.fighters[0].x")
    evaluate(client, """
      (() => {
        const stick = document.querySelector('[data-joystick][data-player="0"]');
        const rect = stick.getBoundingClientRect();
        stick.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true,
          pointerId: 92,
          pointerType: 'touch',
          clientX: rect.right - 8,
          clientY: rect.top + rect.height / 2
        }));
      })()
    """)
    time.sleep(0.35)
    after = evaluate(client, "window.__classBreak.game.fighters[0].x")
    assert after > before + 4, {"before": before, "after": after}
    print(json.dumps({"guarding": guarding, "released": released, "movement": after - before}, ensure_ascii=False))


if __name__ == "__main__":
    main()
