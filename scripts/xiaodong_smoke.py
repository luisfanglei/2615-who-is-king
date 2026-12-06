#!/usr/bin/env python3
"""Verify Xiaodong's damage reflection and steerable motorcycle special."""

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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1&mob=1.1.1"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"training\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-character-id=\"xiaodong\"]').click()")
    time.sleep(0.1)
    screenshot(client, "/tmp/class-break-xiaodong-select.png")
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'")

    reflected = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        player.health = player.maxHealth;
        player.invulnerable = 0;
        dummy.health = dummy.maxHealth;
        const dummyBefore = dummy.health;
        game.hitFighter(dummy, player, {
          kind: 'light', damage: 10, guardDamage: 1,
          stun: 0.1, knockback: 0, launch: 0
        }, 'xiaodong-reflection');
        return { player: player.health, dummyBefore, dummy: dummy.health };
      })()
    """)
    assert reflected["dummy"] == reflected["dummyBefore"] - 2, reflected

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        game.projectiles = [];
        player.setIdle();
        player.energy = 100;
        player.x = 190;
        dummy.x = 570;
        dummy.startX = 570;
        dummy.health = dummy.maxHealth;
        dummy.state = 'idle';
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    time.sleep(0.04)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    assert wait_for(client, "window.__classBreak.game.fighters[0].ridingMoto === true")
    before = evaluate(client, "window.__classBreak.game.fighters[0].x")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyD'}))")
    time.sleep(0.24)
    during = evaluate(client, """
      ({
        x: window.__classBreak.game.fighters[0].x,
        facing: window.__classBreak.game.fighters[0].facing,
        riding: window.__classBreak.game.fighters[0].ridingMoto
      })
    """)
    assert during["riding"] and during["facing"] == 1 and during["x"] > before + 45, during
    screenshot(client, "/tmp/class-break-xiaodong-motorcycle.png")

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        dummy.x = player.x + 46;
        dummy.startX = dummy.x;
        dummy.health = dummy.maxHealth;
        dummy.state = 'idle';
        dummy.invulnerable = 0;
      })()
    """)
    time.sleep(0.12)
    impact = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          hit: Boolean(game.fighters[0].attack?.hit),
          targetHealth: game.fighters[1].health,
          targetMax: game.fighters[1].maxHealth
        };
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyD'}))")
    assert impact["hit"] and impact["targetHealth"] < impact["targetMax"], impact

    time.sleep(0.46)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const player = game.fighters[0];
        const dummy = game.fighters[1];
        dummy.x = player.x + 46;
        dummy.startX = dummy.x;
        dummy.state = 'idle';
        dummy.invulnerable = 0;
      })()
    """)
    time.sleep(0.12)
    repeated = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          hits: game.fighters[0].attack?.motoHits || 0,
          targetHealth: game.fighters[1].health,
          riding: game.fighters[0].ridingMoto,
          timer: game.fighters[0].motoTimer
        };
      })()
    """)
    assert repeated["hits"] >= 2 and repeated["targetHealth"] < impact["targetHealth"], {
      "impact": impact,
      "repeated": repeated
    }
    print(json.dumps({
      "reflected": reflected,
      "movement": during,
      "impact": impact,
      "repeated": repeated
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
