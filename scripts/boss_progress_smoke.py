#!/usr/bin/env python3
"""Verify the four-stage boss route and the English-to-Chinese phase switch."""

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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true'); localStorage.removeItem('class-break-clash:progress'); location.reload()")
    time.sleep(1)
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.25)
    evaluate(client, "document.querySelector('[data-mode=\"boss\"]').click()")
    time.sleep(0.25)
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.3)
    map_state = evaluate(client, """
      ({
        nodes: [...document.querySelectorAll('.boss-node')].map(node => ({
          id: node.dataset.stage,
          locked: node.classList.contains('locked'),
          title: node.querySelector('h3')?.textContent
        })),
        progress: document.querySelector('#boss-progress')?.textContent
      })
    """)
    assert len(map_state["nodes"]) == 4, map_state
    assert [node["title"] for node in map_state["nodes"]] == ["磊帝", "小亿 → 小虞", "小南", "小李"], map_state
    screenshot(client, "/tmp/class-break-four-boss-map.png")

    evaluate(client, "document.querySelector('.fight-boss[data-stage=\"math\"]').click()")
    time.sleep(4.2)
    math_boss = evaluate(client, "window.__classBreak.game.fighters[1].character.name")
    assert math_boss == "磊帝", math_boss
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[1].health = 0;
        game.knockOut(game.fighters[1], game.fighters[0]);
        game.update(3);
      })()
    """)
    time.sleep(0.5)
    first_result = evaluate(client, "document.querySelector('.modal-card h2')?.textContent")
    assert first_result == "Boss 击破！", first_result
    evaluate(client, "document.querySelector('.modal-actions .pixel-button.primary').click()")
    time.sleep(4.2)
    english_boss = evaluate(client, "window.__classBreak.game.fighters[1].character.name")
    assert english_boss == "小亿", english_boss

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].health = game.fighters[0].maxHealth;
        game.knockOut(game.fighters[1], game.fighters[0]);
      })()
    """)
    transition = evaluate(client, """
      ({
        phase: window.__classBreak.game.phase,
        boss: window.__classBreak.game.fighters[1].character.name
      })
    """)
    assert transition == {"phase": "bossPhase", "boss": "小虞"}, transition
    screenshot(client, "/tmp/class-break-boss-phase-two.png")
    evaluate(client, "window.__classBreak.game.update(2.1)")
    time.sleep(0.15)
    phase_two = evaluate(client, """
      ({
        phase: window.__classBreak.game.phase,
        boss: window.__classBreak.game.fighters[1].character.name,
        playerHealth: window.__classBreak.game.fighters[0].health
      })
    """)
    assert phase_two["phase"] == "fight" and phase_two["boss"] == "小虞", phase_two
    assert phase_two["playerHealth"] > 0, phase_two
    print(json.dumps({"map": map_state, "englishPhase": transition, "phaseTwo": phase_two}, ensure_ascii=False))


if __name__ == "__main__":
    main()
