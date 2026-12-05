#!/usr/bin/env python3
"""Interactive tutorial, key prompt, and defeat-feedback smoke test."""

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


def key(client: DevToolsSocket, code: str, hold: float = 0.1) -> None:
    evaluate(client, f"window.dispatchEvent(new KeyboardEvent('keydown', {{code:{json.dumps(code)}}}))")
    wait(hold)
    evaluate(client, f"window.dispatchEvent(new KeyboardEvent('keyup', {{code:{json.dumps(code)}}}))")


def main() -> None:
    targets = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    target = next(item for item in targets if item["type"] == "page")
    client = DevToolsSocket(target["webSocketDebuggerUrl"])
    client.call("Page.enable")
    client.call("Runtime.enable")
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    wait(0.8)
    evaluate(client, "localStorage.removeItem('class-break-clash:tutorial-seen'); location.reload()")
    wait(1)
    evaluate(client, "document.querySelector('#btn-start').click()")
    wait(0.5)
    welcome = evaluate(client, """
      ({
        modal: document.querySelector('.modal-card h2')?.textContent,
        keys: [...document.querySelectorAll('.key-group kbd')].map(node => node.textContent)
      })
    """)
    assert welcome["modal"] == "先上节格斗课", welcome
    assert welcome["keys"] == ["A", "D", "W", "S", "J", "K", "L"], welcome
    screenshot(client, "/tmp/class-break-tutorial-keys.png")

    evaluate(client, "document.querySelector('.modal-actions .pixel-button.primary').click()")
    wait(3.9)
    tutorial = evaluate(client, """
      ({
        screen: document.querySelector('.screen.active')?.id,
        step: window.__classBreak.game?.tutorialStep,
        tutorial: window.__classBreak.game?.tutorial,
        phase: window.__classBreak.game?.phase
      })
    """)
    assert tutorial == {"screen": "screen-game", "step": 0, "tutorial": True, "phase": "fight"}, tutorial
    screenshot(client, "/tmp/class-break-tutorial-game.png")

    key(client, "KeyJ")
    wait(0.15)
    assert evaluate(client, "window.__classBreak.game.tutorialStep") == 1
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].x = game.fighters[1].x - 54;
      })()
    """)
    wait(0.15)
    assert evaluate(client, "window.__classBreak.game.tutorialStep") == 2
    key(client, "KeyW")
    wait(0.2)
    assert evaluate(client, "window.__classBreak.game.tutorialStep") == 3
    wait(0.55)
    key(client, "KeyS", 0.25)
    wait(0.15)
    assert evaluate(client, "window.__classBreak.game.tutorialStep") == 4
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].x = game.fighters[1].x - 38;
      })()
    """)
    key(client, "KeyJ")
    wait(0.2)
    assert evaluate(client, "window.__classBreak.game.tutorialStep") == 5
    wait(0.35)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[1].x = game.fighters[0].x + game.fighters[0].facing * 52;
      })()
    """)
    key(client, "KeyK")
    wait(0.35)
    assert evaluate(client, "window.__classBreak.game.tutorialStep") == 6
    wait(0.35)
    evaluate(client, "window.__classBreak.game.fighters[0].energy = 100")
    key(client, "KeyL")
    wait(2)
    completed = evaluate(client, """
      ({
        modal: document.querySelector('.modal-card h2')?.textContent,
        step: window.__classBreak.game.tutorialStep
      })
    """)
    assert completed == {"modal": "训练完成！", "step": 7}, completed
    screenshot(client, "/tmp/class-break-tutorial-complete.png")

    evaluate(client, "document.querySelector('.modal-actions .pixel-button.primary').click()")
    wait(4.3)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].health = 1;
        game.fighters[0].state = 'idle';
        game.fighters[1].invulnerable = 0;
        game.hitFighter(game.fighters[1], game.fighters[0], {
          kind: 'heavy',
          damage: 20,
          guardDamage: 20,
          stun: 0.4,
          knockback: 120,
          launch: 80
        }, 'smoke-test');
      })()
    """)
    wait(0.4)
    defeat = evaluate(client, """
      ({
        announcer: window.__classBreak.game.announcer,
        subtitle: window.__classBreak.game.roundSubtitle,
        phase: window.__classBreak.game.phase
      })
    """)
    assert defeat["announcer"] == "你被击倒了", defeat
    assert "按住 S" in defeat["subtitle"], defeat
    screenshot(client, "/tmp/class-break-defeat.png")
    wait(2.8)
    defeat_result = evaluate(client, """
      ({
        title: document.querySelector('.modal-card h2')?.textContent,
        actions: [...document.querySelectorAll('.modal-actions .pixel-button')].map(button => button.textContent)
      })
    """)
    assert defeat_result["title"] == "你被击倒了", defeat_result
    assert "查看新手教程" in defeat_result["actions"], defeat_result
    screenshot(client, "/tmp/class-break-defeat-result.png")
    print(json.dumps({
        "welcomeKeys": welcome["keys"],
        "tutorialSteps": completed["step"],
        "defeat": defeat,
        "defeatActions": defeat_result["actions"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
