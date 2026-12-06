#!/usr/bin/env python3
"""Verify independent two-player touch controls on one phone-sized screen."""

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
    client.call("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    client.call("Emulation.setUserAgentOverride", {
        "userAgent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) "
                     "AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 "
                     "MicroMessenger/8.0.55(0x1800372c) NetType/WIFI Language/zh_CN"
    })
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"versus\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-play=\"local\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('.local-character-choice').click()")
    time.sleep(4.3)

    layout = evaluate(client, """
      ({
        localMode: document.querySelector('#touch-controls').classList.contains('local-pvp'),
        sticks: document.querySelectorAll('[data-joystick]').length,
        p1Actions: document.querySelectorAll('[data-touch-player="0"]').length,
        p2Actions: document.querySelectorAll('[data-touch-player="1"]').length,
        p2Visible: getComputedStyle(document.querySelector('.player-controls-p2')).display !== 'none'
      })
    """)
    assert layout == {
        "localMode": True,
        "sticks": 2,
        "p1Actions": 4,
        "p2Actions": 4,
        "p2Visible": True,
    }, layout

    before = evaluate(client, "window.__classBreak.game.fighters.map(fighter => fighter.x)")
    evaluate(client, """
      (() => {
        const sticks = document.querySelectorAll('[data-joystick]');
        const p1 = sticks[0].getBoundingClientRect();
        const p2 = sticks[1].getBoundingClientRect();
        sticks[0].dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true, pointerId: 31,
          clientX: p1.right - 10, clientY: p1.top + p1.height / 2
        }));
        sticks[1].dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true, pointerId: 32,
          clientX: p2.left + 10, clientY: p2.top + p2.height / 2
        }));
      })()
    """)
    time.sleep(0.55)
    controls = evaluate(client, """
      ({
        p1: [...window.__classBreak.controls.touchHeldByPlayer[0]],
        p2: [...window.__classBreak.controls.touchHeldByPlayer[1]],
        positions: window.__classBreak.game.fighters.map(fighter => fighter.x)
      })
    """)
    assert "right" in controls["p1"] and "left" in controls["p2"], controls
    assert controls["positions"][0] > before[0] + 5, {"before": before, "after": controls}
    assert controls["positions"][1] < before[1] - 5, {"before": before, "after": controls}
    screenshot(client, "/tmp/class-break-local-two-player-mobile.png")
    evaluate(client, """
      (() => {
        const sticks = document.querySelectorAll('[data-joystick]');
        sticks[0].dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 31}));
        sticks[1].dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 32}));
        const p1 = sticks[0].getBoundingClientRect();
        sticks[0].dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true, pointerId: 33,
          clientX: p1.left + p1.width / 2, clientY: p1.bottom - 10
        }));
      })()
    """)
    time.sleep(0.15)
    down_input = evaluate(client, """
      ({
        p1: [...window.__classBreak.controls.touchHeldByPlayer[0]],
        p2: [...window.__classBreak.controls.touchHeldByPlayer[1]]
      })
    """)
    assert "block" in down_input["p1"] and "block" not in down_input["p2"], down_input
    evaluate(client, """
      document.querySelector('[data-joystick][data-player="0"]').dispatchEvent(
        new PointerEvent('pointerup', {bubbles: true, pointerId: 33})
      )
    """)

    client.call("Emulation.setDeviceMetricsOverride", {
        "width": 390,
        "height": 844,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    time.sleep(0.4)
    portrait = evaluate(client, """
      (() => {
        const sticks = [...document.querySelectorAll('[data-joystick]')];
        const p2 = document.querySelector('.player-controls-p2');
        return {
          p2Display: getComputedStyle(p2).display,
          viewport: { width: innerWidth, height: innerHeight },
          sticks: sticks.map((stick) => {
            const rect = stick.getBoundingClientRect();
            return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
          })
        };
      })()
    """)
    assert portrait["p2Display"] != "none", portrait
    assert len(portrait["sticks"]) == 2, portrait
    assert all(
        0 <= stick["left"] < stick["right"] <= portrait["viewport"]["width"]
        for stick in portrait["sticks"]
    ), portrait
    screenshot(client, "/tmp/class-break-local-two-player-portrait.png")
    print(json.dumps({
        "layout": layout,
        "controls": controls,
        "downInput": down_input,
        "portrait": portrait
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
