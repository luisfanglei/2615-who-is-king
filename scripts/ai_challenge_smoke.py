#!/usr/bin/env python3
"""Verify AI opponent selection and the boosted machine difficulty."""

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
    client.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1&ai=1.0.5"})
    time.sleep(0.9)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true')")
    evaluate(client, "document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-mode=\"versus\"]').click()")
    time.sleep(0.2)
    evaluate(client, "document.querySelector('[data-character-id=\"xiaopan\"]').click()")
    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.25)

    menu = evaluate(client, """
      ({
        active: document.querySelector('.screen.active')?.id,
        rowVisible: getComputedStyle(document.querySelector('#ai-loadout-row')).display !== 'none',
        opponent: document.querySelector('#ai-opponent-name').textContent
      })
    """)
    assert menu["active"] == "screen-play-menu" and menu["rowVisible"], menu
    assert menu["opponent"] and "暂无" not in menu["opponent"], menu

    evaluate(client, "document.querySelector('[data-play=\"ai\"]').click()")
    time.sleep(0.2)
    picker = evaluate(client, """
      ({
        modalOpen: document.querySelector('#modal-root').classList.contains('open'),
        title: document.querySelector('.modal-card h2')?.textContent,
        choices: document.querySelectorAll('[data-ai-character]').length
      })
    """)
    assert picker["modalOpen"] and picker["title"] == "选择 AI 角色", picker
    assert picker["choices"] == 15, picker
    screenshot(client, "/tmp/class-break-ai-opponent-picker.png")

    evaluate(client, "document.querySelector('[data-ai-character=\"xiaoming\"]').click()")
    assert wait_for(client, "document.querySelector('.screen.active')?.id === 'screen-game'")
    assert wait_for(client, "window.__classBreak?.game?.phase === 'fight'")
    battle = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const bosses = window.__classBreak.bosses;
        return {
          aiCharacter: game.fighters[1].character.id,
          aiName: game.fighters[1].character.name,
          playerCharacter: game.fighters[0].character.id,
          difficulty: game.difficulty,
          bossStats: bosses.map((boss) => ({
            id: boss.id,
            damage: boss.damage,
            specialChance: boss.specialChance
          }))
        };
      })()
    """)
    assert battle["aiCharacter"] == "xiaoming", battle
    assert battle["playerCharacter"] == "xiaopan", battle
    assert battle["difficulty"] == "normal", battle
    assert all(boss["damage"] >= 0.8 for boss in battle["bossStats"]), battle
    assert all(boss["specialChance"] >= 0.22 for boss in battle["bossStats"]), battle

    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].x = 330;
        game.fighters[1].x = 382;
        game.fighters[0].state = 'idle';
        game.fighters[1].state = 'idle';
        game.fighters[0].invulnerable = 0;
      })()
    """)
    time.sleep(2.4)
    aggression = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          playerHealth: game.fighters[0].health,
          maxHealth: game.fighters[0].maxHealth,
          aiState: game.fighters[1].state
        };
      })()
    """)
    assert aggression["playerHealth"] < aggression["maxHealth"], aggression
    print(json.dumps({
      "menu": menu,
      "picker": picker,
      "battle": battle,
      "aggression": aggression
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
