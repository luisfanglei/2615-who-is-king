#!/usr/bin/env python3
"""Verify buffered inputs, attack chaining, and accelerated movement."""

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


def wait_for(client: DevToolsSocket, expression: str, timeout: float = 1.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if evaluate(client, expression):
            return True
        time.sleep(0.02)
    return False


def key(client: DevToolsSocket, code: str, down: bool) -> None:
    event = "keydown" if down else "keyup"
    evaluate(client, f"window.dispatchEvent(new KeyboardEvent('{event}', {{code:'{code}'}}))")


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
    evaluate(client, "document.querySelector('[data-mode=\"training\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-character-id=\"xiaopan\"]').click()")
    time.sleep(0.1)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'", 5)

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        player.x = dummy.x - 40;
        player.y = 292;
        player.facing = 1;
        player.vx = 0;
        player.state = 'idle';
        player.stateTimer = 0;
      })()
    """)
    key(client, "KeyJ", True)
    time.sleep(0.02)
    key(client, "KeyJ", False)
    assert wait_for(client, "window.__classBreak.game.fighters[0].attack?.hit === true", 0.4)
    key(client, "KeyK", True)
    time.sleep(0.02)
    key(client, "KeyK", False)
    chained = wait_for(
        client,
        "window.__classBreak.game.fighters[0].state === 'heavy' && window.__classBreak.game.fighters[0].attack?.kind === 'heavy'",
        0.4,
    )
    assert chained, "light hit did not cancel into the buffered heavy attack"

    evaluate(client, """
      (() => {
        const player = window.__classBreak.game.fighters[0];
        player.state = 'hurt';
        player.stateTimer = 0;
        player.hitstun = 0.06;
        player.vx = 0;
        player.vy = 0;
        player.grounded = true;
        player.y = 292;
      })()
    """)
    key(client, "KeyW", True)
    time.sleep(0.02)
    key(client, "KeyW", False)
    buffered_jump = wait_for(
        client,
        "window.__classBreak.game.fighters[0].grounded === false && window.__classBreak.game.fighters[0].vy < 0",
        0.35,
    )
    assert buffered_jump, "jump input was not preserved through the end of hitstun"

    evaluate(client, "window.__classBreak.game.restart()")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'", 5)
    start_x = evaluate(client, "window.__classBreak.game.fighters[0].x")
    key(client, "KeyD", True)
    time.sleep(0.08)
    early_velocity = evaluate(client, "window.__classBreak.game.fighters[0].vx")
    time.sleep(0.32)
    top_velocity = evaluate(client, "window.__classBreak.game.fighters[0].vx")
    key(client, "KeyD", False)
    end_x = evaluate(client, "window.__classBreak.game.fighters[0].x")
    assert 0 < early_velocity < top_velocity, (early_velocity, top_velocity)
    assert end_x > start_x + 20, (start_x, end_x)

    print(json.dumps({
        "chained_light_into_heavy": chained,
        "buffered_jump_after_hitstun": buffered_jump,
        "early_velocity": early_velocity,
        "top_velocity": top_velocity,
        "distance": end_x - start_x,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
