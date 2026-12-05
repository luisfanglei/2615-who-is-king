#!/usr/bin/env python3
"""Verify Xiaowang's ice projectiles, freeze gauge, and special wave."""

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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1&ice=1.0.5"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"training\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-character-id=\"xiaowang\"]').click()")
    time.sleep(0.1)
    screenshot(client, "/tmp/class-break-xiaowang-select.png")
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'")

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].x = 310;
        game.fighters[0].facing = 1;
        game.fighters[0].state = 'idle';
        game.fighters[1].invulnerable = 0;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyJ'}))")
    time.sleep(0.04)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyJ'}))")
    assert wait_for(client, "window.__classBreak.game.projectiles.some((item) => item.kind === 'iceshard')")
    screenshot(client, "/tmp/class-break-xiaowang-iceshard.png")

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        game.projectiles = [];
        dummy.freezeGauge = 95;
        dummy.freezeTimer = 0;
        dummy.freezeImmunity = 0;
        dummy.state = 'idle';
        game.hitFighter(player, dummy, {
          kind: 'light', damage: 1, guardDamage: 1,
          stun: 0.1, knockback: 0, launch: 0
        }, 'xiaowang-smoke');
      })()
    """)
    frozen = evaluate(client, """
      (() => {
        const fighter = window.__classBreak.game.fighters[1];
        return {
          state: fighter.state,
          gauge: fighter.freezeGauge,
          timer: fighter.freezeTimer
        };
      })()
    """)
    assert frozen["state"] == "frozen" and frozen["gauge"] == 100 and frozen["timer"] > 0, frozen
    screenshot(client, "/tmp/class-break-xiaowang-frozen.png")
    time.sleep(1.45)
    thawed = evaluate(client, """
      (() => {
        const fighter = window.__classBreak.game.fighters[1];
        return {
          state: fighter.state,
          gauge: fighter.freezeGauge,
          immunity: fighter.freezeImmunity
        };
      })()
    """)
    assert thawed["state"] != "frozen" and thawed["gauge"] == 0, thawed

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        dummy.freezeTimer = 0;
        dummy.freezeGauge = 0;
        dummy.freezeImmunity = 0;
        dummy.state = 'idle';
        dummy.x = 470;
        player.state = 'idle';
        player.stateTimer = 0;
        player.energy = 100;
        player.x = 235;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    time.sleep(0.04)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    assert wait_for(client, "window.__classBreak.game.projectiles.some((item) => item.kind === 'icewave')")
    wait = 0.22
    time.sleep(wait)
    screenshot(client, "/tmp/class-break-xiaowang-icewave.png")
    wave = evaluate(client, """
      (() => {
        const projectile = window.__classBreak.game.projectiles.find((item) => item.kind === 'icewave');
        return projectile ? {
          freeze: projectile.freeze,
          damage: projectile.damage,
          width: projectile.width
        } : null;
      })()
    """)
    assert wave and wave["freeze"] >= 40 and wave["damage"] >= 15, wave
    print(json.dumps({"frozen": frozen, "thawed": thawed, "icewave": wave}, ensure_ascii=False))


if __name__ == "__main__":
    main()
