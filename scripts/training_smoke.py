#!/usr/bin/env python3
"""Verify that Training Camp opens directly and keeps the dummy invincible."""

from __future__ import annotations

import json
import time
import urllib.request

from cdp_smoke import DevToolsSocket, screenshot


def wait(seconds: float) -> None:
    time.sleep(seconds)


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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    wait(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    wait(0.3)
    evaluate(client, "document.querySelector('[data-mode=\"training\"]').click()")
    wait(0.3)
    screen_before = evaluate(client, "document.querySelector('.screen.active')?.id")
    assert screen_before == "screen-characters", screen_before
    evaluate(client, "document.querySelector('[data-character-id=\"xiaomei\"]').click()")
    wait(0.2)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    wait(4.1)
    state = evaluate(client, """
      ({
        screen: document.querySelector('.screen.active')?.id,
        mode: window.__classBreak.game?.mode,
        playType: window.__classBreak.game?.playType,
        energy: window.__classBreak.game?.fighters[0].energy,
        timer: window.__classBreak.game?.timer,
        dummy: {
          name: window.__classBreak.game?.fighters[1].character.name,
          training: window.__classBreak.game?.fighters[1].isTrainingDummy,
          x: window.__classBreak.game?.fighters[1].x
        }
      })
    """)
    assert state["screen"] == "screen-game", state
    assert state["mode"] == "training" and state["playType"] == "training", state
    assert state["energy"] == 100, state

    result = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const dummy = game.fighters[1];
        const originalX = dummy.x;
        const maxHealth = dummy.maxHealth;
        dummy.health = 2;
        dummy.invulnerable = 0;
        game.hitFighter(game.fighters[0], dummy, {
          kind: 'special', damage: 999, guardDamage: 999,
          stun: 0.1, knockback: 200, launch: 100
        }, 'smoke-test');
        game.update(0.05);
        const emptied = {
          phase: game.phase,
          health: dummy.health,
          state: dummy.state,
          x: dummy.x,
          originalX,
          maxHealth,
          energy: game.fighters[0].energy,
          timer: game.timer
        };
        for (let frame = 0; frame < 120; frame += 1) game.update(1 / 60);
        return {
          emptied,
          phase: game.phase,
          health: dummy.health,
          state: dummy.state,
          x: dummy.x,
          originalX,
          energy: game.fighters[0].energy,
          timer: game.timer
        };
      })()
    """)
    assert result["phase"] == "fight", result
    assert result["emptied"]["health"] == 0 and result["emptied"]["state"] != "ko", result
    assert result["health"] == result["emptied"]["maxHealth"], result
    assert result["state"] == "idle", result
    assert abs(result["x"] - result["originalX"]) < 0.01, result
    assert result["energy"] == 100, result
    screenshot(client, "/tmp/class-break-training-camp.png")

    before = evaluate(client, "window.__classBreak.game.fighters[0].x")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyD'}))")
    wait(0.65)
    after = evaluate(client, "window.__classBreak.game.fighters[0].x")
    energy_during_spray = evaluate(client, "window.__classBreak.game.fighters[0].energy")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyD'}))")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    assert after > before + 5, (before, after)
    assert energy_during_spray == 100, energy_during_spray
    screenshot(client, "/tmp/class-break-training-spray-move.png")
    print(json.dumps({
        "entry": state,
        "dummyAfterHit": result,
        "sprayMovement": {"before": before, "after": after, "energy": energy_during_spray}
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
