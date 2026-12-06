#!/usr/bin/env python3
"""Verify Xiaoyi's rain, sound projectiles, slow control, and bass cannon."""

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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1&sound=1.0.8"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"training\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-character-id=\"xiaoyi\"]').click()")
    time.sleep(0.1)
    screenshot(client, "/tmp/class-break-xiaoyi-select.png")
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'")

    entered = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          player: game.fighters[0].character.id,
          rainy: game.fighters.some((fighter) => fighter.character.id === 'xiaoyi'),
          guard: game.fighters[0].maxGuard
        };
      })()
    """)
    assert entered["player"] == "xiaoyi" and entered["rainy"], entered
    screenshot(client, "/tmp/class-break-xiaoyi-rain.png")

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
    assert wait_for(client, "window.__classBreak.game.projectiles.some((item) => item.kind === 'soundnote')")
    note = evaluate(client, """
      (() => {
        const item = window.__classBreak.game.projectiles.find((projectile) => projectile.kind === 'soundnote');
        return item ? { speed: Math.abs(item.vx), slow: item.slow, guardDamage: item.guardDamage } : null;
      })()
    """)
    assert note and note["slow"] > 0 and note["guardDamage"] >= 10, note
    screenshot(client, "/tmp/class-break-xiaoyi-soundnote.png")

    slowed = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const dummy = game.fighters[1];
        dummy.slowTimer = 0;
        dummy.slowMaxTimer = 0;
        dummy.slowFactor = 1;
        game.hitFighter(game.fighters[0], dummy, {
          kind: 'heavy', damage: 1, guardDamage: 1,
          stun: 0.1, knockback: 0, launch: 0, slow: 0.82
        }, 'xiaoyi-smoke');
        return { timer: dummy.slowTimer, factor: dummy.slowFactor };
      })()
    """)
    assert slowed["timer"] > 0.7 and slowed["factor"] <= 0.72, slowed

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        game.projectiles = [];
        player.state = 'idle';
        player.stateTimer = 0;
        player.energy = 100;
        dummy.state = 'idle';
        dummy.slowTimer = 0;
        dummy.x = 570;
        dummy.startX = 570;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    time.sleep(0.04)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    assert wait_for(client, "window.__classBreak.game.projectiles.some((item) => item.kind === 'basswave')")
    time.sleep(0.18)
    bass = evaluate(client, """
      (() => {
        const item = window.__classBreak.game.projectiles.find((projectile) => projectile.kind === 'basswave');
        return item ? {
          speed: Math.abs(item.vx),
          damage: item.damage,
          guardDamage: item.guardDamage,
          slow: item.slow,
          width: item.width
        } : null;
      })()
    """)
    assert bass and bass["damage"] >= 15 and bass["slow"] >= 1.8, bass
    screenshot(client, "/tmp/class-break-xiaoyi-basscannon.png")
    print(json.dumps({"entered": entered, "note": note, "slowed": slowed, "bass": bass}, ensure_ascii=False))


if __name__ == "__main__":
    main()
