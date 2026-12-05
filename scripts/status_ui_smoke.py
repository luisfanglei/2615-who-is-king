#!/usr/bin/env python3
"""Visual smoke test for timed status bars."""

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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    time.sleep(1)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"versus\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-play=\"ai\"]').click()")
    time.sleep(4.2)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const a = game.fighters[0];
        const b = game.fighters[1];
        a.stealthTimer = 2.2;
        b.charmTimer = 1.5;
        b.charmMaxTimer = 2.25;
        b.slowTimer = 3.4;
        b.slowMaxTimer = 5;
        b.poisonTimer = 3.1;
        b.poisonMaxTimer = 4.2;
        a.damageReductionTimer = 2.2;
        a.damageReduction = 0.25;
      })()
    """)
    time.sleep(0.25)
    screenshot(client, "/tmp/class-break-status-bars-mobile.png")
    effects = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return game.fighters.map(fighter => ({
          name: fighter.character.name,
          stealth: fighter.stealthTimer,
          charm: fighter.charmTimer,
          slow: fighter.slowTimer,
          poison: fighter.poisonTimer,
          reduction: fighter.damageReductionTimer
        }));
      })()
    """)
    assert effects[0]["stealth"] > 0 and effects[0]["reduction"] > 0, effects
    assert effects[1]["slow"] > 0 and effects[1]["poison"] > 0, effects
    print(json.dumps(effects, ensure_ascii=False))


if __name__ == "__main__":
    main()
