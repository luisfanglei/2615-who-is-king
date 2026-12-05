#!/usr/bin/env python3
"""Verify keyboard movement in Boss and Training modes."""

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


def move_test(client: DevToolsSocket) -> dict:
    before = evaluate(client, "window.__classBreak.game.fighters[0].x")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyD'}))")
    time.sleep(0.55)
    held = evaluate(client, "[...window.__classBreak.controls.held]")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyD'}))")
    time.sleep(0.1)
    after = evaluate(client, "window.__classBreak.game.fighters[0].x")
    state = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          phase: game.phase,
          paused: game.paused,
          playType: game.playType,
          state: game.fighters[0].state,
          x: game.fighters[0].x
        };
      })()
    """)
    assert after > before + 5, {"before": before, "after": after, "held": held, "state": state}
    return {"before": before, "after": after, "held": held, "state": state}


def main() -> None:
    targets = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    target = next(item for item in targets if item["type"] == "page")
    client = DevToolsSocket(target["webSocketDebuggerUrl"])
    client.call("Page.enable")
    client.call("Runtime.enable")
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")

    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"boss\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('.fight-boss[data-stage=\"math\"]').click()")
    time.sleep(4.3)
    boss = move_test(client)

    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    time.sleep(0.9)
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"training\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(4.3)
    training = move_test(client)
    print(json.dumps({"boss": boss, "training": training}, ensure_ascii=False))


if __name__ == "__main__":
    main()
