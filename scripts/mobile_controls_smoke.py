#!/usr/bin/env python3
"""Verify that landscape touch controls do not overlap the battle canvas."""

from __future__ import annotations

import json
import time
import urllib.request

from cdp_smoke import DevToolsSocket, screenshot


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
        "width": 844,
        "height": 390,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    client.call("Emulation.setTouchEmulationEnabled", {
        "enabled": True,
        "maxTouchPoints": 5,
    })
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1&layout=1.0.5"})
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

    layout = evaluate(client, """
      (() => {
        const rect = (selector) => {
          const box = document.querySelector(selector).getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
        };
        return {
          viewport: { width: innerWidth, height: innerHeight },
          canvas: rect('#game-canvas'),
          joystick: rect('.player-controls-p1 .touch-stick'),
          actions: rect('.player-controls-p1 .touch-actions')
        };
      })()
    """)
    assert layout["joystick"]["right"] <= layout["canvas"]["left"], layout
    assert layout["actions"]["left"] >= layout["canvas"]["right"], layout
    screenshot(client, "/tmp/class-break-mobile-controls-outside.png")
    print(json.dumps(layout, ensure_ascii=False))


if __name__ == "__main__":
    main()
