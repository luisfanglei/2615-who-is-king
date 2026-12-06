#!/usr/bin/env python3
"""Smoke test for the first user-designed character, 小潘."""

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
    wait(0.8)
    evaluate(client, "localStorage.setItem('class-break-clash:tutorial-seen', 'true'); localStorage.removeItem('class-break-clash:selected'); location.reload()")
    wait(0.9)

    evaluate(client, "document.querySelector('#btn-start').click()")
    wait(0.25)
    evaluate(client, "document.querySelector('[data-mode=\"boss\"]').click()")
    wait(0.35)
    roster = evaluate(client, """
      ({
        characters: window.__classBreak.characters.map(character => character.name),
        cards: [...document.querySelectorAll('#character-grid .character-card')].map(card => ({
          id: card.dataset.characterId || null,
          slot: card.dataset.slot || null,
          name: card.querySelector('strong')?.textContent,
          empty: card.classList.contains('empty')
        })),
        selected: window.__classBreak.app.selectedCharacter?.name,
        confirmDisabled: document.querySelector('#btn-character-confirm')?.disabled
      })
    """)
    expected_names = ["小潘", "小李", "小铭", "小邵", "小季", "小炜", "小琛", "小伟", "小梅", "小跃", "小擂", "小熙", "小汪", "小毅", "小董"]
    assert roster["characters"] == expected_names, roster
    assert len(roster["cards"]) == 15, roster
    assert roster["cards"][0]["name"] == "小潘", roster
    assert roster["cards"][1]["name"] == "小李" and not roster["cards"][1]["empty"], roster
    assert roster["cards"][2]["name"] == "小铭" and not roster["cards"][2]["empty"], roster
    assert roster["cards"][3]["name"] == "小邵" and not roster["cards"][3]["empty"], roster
    assert roster["cards"][4]["name"] == "小季" and not roster["cards"][4]["empty"], roster
    assert roster["cards"][5]["name"] == "小炜" and not roster["cards"][5]["empty"], roster
    assert roster["cards"][6]["name"] == "小琛" and not roster["cards"][6]["empty"], roster
    assert roster["cards"][7]["name"] == "小伟" and not roster["cards"][7]["empty"], roster
    assert roster["cards"][8]["name"] == "小梅" and not roster["cards"][8]["empty"], roster
    assert roster["cards"][9]["name"] == "小跃" and not roster["cards"][9]["empty"], roster
    assert roster["cards"][10]["name"] == "小擂" and not roster["cards"][10]["empty"], roster
    assert roster["cards"][11]["name"] == "小熙" and not roster["cards"][11]["empty"], roster
    assert roster["selected"] == "小潘" and roster["confirmDisabled"] is False, roster
    detail_layout = evaluate(client, """
      (() => {
        const hero = document.querySelector('.character-hero').getBoundingClientRect();
        const quote = document.querySelector('#detail-quote').getBoundingClientRect();
        return { heroBottom: hero.bottom, quoteTop: quote.top };
      })()
    """)
    if detail_layout["quoteTop"] > 0:
        assert detail_layout["quoteTop"] >= detail_layout["heroBottom"], detail_layout
    screenshot(client, "/tmp/class-break-xiaopan-select.png")

    client.call("Emulation.setDeviceMetricsOverride", {
        "width": 844,
        "height": 390,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    client.call("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    wait(0.25)
    scroll = evaluate(client, """
      (() => {
        const screen = document.querySelector('#screen-characters');
        const before = screen.scrollTop;
        screen.scrollTop = 220;
        return {
          before,
          after: screen.scrollTop,
          scrollHeight: screen.scrollHeight,
          clientHeight: screen.clientHeight
        };
      })()
    """)
    assert scroll["after"] > scroll["before"], scroll
    screenshot(client, "/tmp/class-break-character-scroll-mobile.png")
    client.call("Emulation.setDeviceMetricsOverride", {
        "width": 1440,
        "height": 900,
        "deviceScaleFactor": 1,
        "mobile": False,
    })
    wait(0.25)

    evaluate(client, "document.querySelector('#btn-character-confirm').click()")
    wait(0.25)
    evaluate(client, "document.querySelector('.fight-boss[data-stage=\"math\"]').click()")
    wait(4.5)
    battle = evaluate(client, """
      ({
        player: window.__classBreak.game.fighters[0].character.name,
        playerHp: window.__classBreak.game.fighters[0].maxHealth,
        bossHp: window.__classBreak.game.fighters[1].maxHealth,
        difficulty: window.__classBreak.game.difficulty,
        phase: window.__classBreak.game.phase
      })
    """)
    assert battle["player"] == "小潘", battle
    assert battle["playerHp"] == 130 and battle["bossHp"] == 99, battle
    assert battle["difficulty"] == "easy", battle
    evaluate(client, "window.__classBreak.game.playType = 'training'")

    evaluate(client, "window.__classBreak.game.fighters[0].energy = 100")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.45)
    special = evaluate(client, """
      ({
        energy: window.__classBreak.game.fighters[0].energy,
        projectiles: window.__classBreak.game.projectiles.map(projectile => projectile.kind)
      })
    """)
    assert special["energy"] == 0, special
    assert "penguin" in special["projectiles"], special
    penguin_stats = evaluate(client, """
      (() => {
        const penguin = window.__classBreak.game.projectiles.find((item) => item.kind === 'penguin');
        return penguin ? { speed: Math.abs(penguin.vx), damage: penguin.damage } : null;
      })()
    """)
    assert penguin_stats and penguin_stats["speed"] >= 140 and penguin_stats["damage"] >= 20, penguin_stats
    screenshot(client, "/tmp/class-break-xiaopan-penguin.png")

    wait(1)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[1];
        game.fighters[0].energy = 100;
        game.fighters[0].x = 250;
        game.fighters[1].x = 480;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.7)
    laugh = evaluate(client, """
      ({
        character: window.__classBreak.game.fighters[0].character.name,
        projectiles: window.__classBreak.game.projectiles.map(projectile => projectile.kind)
      })
    """)
    assert laugh["character"] == "小李", laugh
    assert "laugh" in laugh["projectiles"], laugh
    laugh_stats = evaluate(client, """
      window.__classBreak.game.projectiles
        .filter((item) => item.kind === 'laugh')
        .map((item) => ({ speed: Math.abs(item.vx), damage: item.damage }))
    """)
    assert any(item["speed"] >= 200 and item["damage"] >= 15 for item in laugh_stats), laugh_stats
    screenshot(client, "/tmp/class-break-xiaoli-laugh.png")

    wait(1.2)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[2];
        game.fighters[0].energy = 100;
        game.fighters[0].state = 'idle';
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.3)
    stealth = evaluate(client, """
      ({
        character: window.__classBreak.game.fighters[0].character.name,
        timer: window.__classBreak.game.fighters[0].stealthTimer,
        energy: window.__classBreak.game.fighters[0].energy
      })
    """)
    assert stealth["character"] == "小铭", stealth
    assert stealth["timer"] > 2 and stealth["energy"] == 0, stealth
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyJ'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyJ'}))")
    wait(0.12)
    stealth_after_attack = evaluate(client, "window.__classBreak.game.fighters[0].stealthTimer")
    assert stealth_after_attack > 1.5, stealth_after_attack
    screenshot(client, "/tmp/class-break-xiaoming-stealth.png")

    wait(0.6)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.timer = 60;
        game.result = null;
        game.resultSent = false;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[3];
        game.fighters[0].health = game.fighters[0].maxHealth;
        game.fighters[0].stealthTimer = 0;
        game.fighters[0].energy = 0;
        game.fighters[0].x = 200;
        game.fighters[1].x = 470;
        game.fighters[1].health = game.fighters[1].maxHealth;
        game.fighters[1].state = 'idle';
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyJ'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyJ'}))")
    wait(0.15)
    heart = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "heart" in heart, heart

    wait(0.35)
    evaluate(client, "window.__classBreak.game.projectiles = []")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyK'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyK'}))")
    wait(0.25)
    bigheart = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "bigheart" not in bigheart, bigheart

    wait(0.5)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.result = null;
        game.resultSent = false;
        game.fighters[0].setIdle();
        game.fighters[0].health = game.fighters[0].maxHealth;
        game.fighters[0].energy = 100;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.4)
    charm = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "charmheart" in charm, charm
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.hitFighter(game.fighters[0], game.fighters[1], {
          kind: 'special',
          damage: 13,
          guardDamage: 28,
          stun: 0.34,
          knockback: 80,
          launch: 0,
          charm: 2.25
        }, 'smoke-test');
      })()
    """)
    charmed = evaluate(client, "window.__classBreak.game.fighters[1].charmTimer")
    assert charmed > 0, charmed
    before_retreat = evaluate(client, "window.__classBreak.game.fighters[1].x")
    wait(0.55)
    after_retreat = evaluate(client, "window.__classBreak.game.fighters[1].x")
    assert after_retreat > before_retreat, (before_retreat, after_retreat)
    screenshot(client, "/tmp/class-break-xiaoshao-charm.png")

    wait(1)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[4];
        game.fighters[0].energy = 100;
        game.fighters[0].guard = game.fighters[0].maxGuard;
      })()
    """)
    tank = evaluate(client, """
      ({
        name: window.__classBreak.game.fighters[0].character.name,
        health: window.__classBreak.game.fighters[0].character.health,
        guardMultiplier: window.__classBreak.game.fighters[0].character.guardMultiplier
      })
    """)
    assert tank["name"] == "小季" and tank["health"] == 160, tank
    assert tank["guardMultiplier"] == 1.9, tank
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.result = null;
        game.resultSent = false;
        game.fighters[0].setIdle();
        game.fighters[0].health = 20;
        game.fighters[0].energy = 100;
        game.fighters[0].state = 'idle';
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.35)
    tank_heal = evaluate(client, """
      ({
        health: window.__classBreak.game.fighters[0].health,
        maxHealth: window.__classBreak.game.fighters[0].maxHealth,
        reduction: window.__classBreak.game.fighters[0].damageReductionTimer
      })
    """)
    assert tank_heal["health"] == tank_heal["maxHealth"], tank_heal
    assert tank_heal["reduction"] > 2.2, tank_heal
    health_before_hit = tank_heal["health"]
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].invulnerable = 0;
        game.fighters[0].state = 'idle';
        game.hitFighter(game.fighters[1], game.fighters[0], {
          kind: 'light',
          damage: 20,
          guardDamage: 10,
          stun: 0.2,
          knockback: 30,
          launch: 0
        }, 'smoke-test');
      })()
    """)
    health_after_hit = evaluate(client, "window.__classBreak.game.fighters[0].health")
    assert 14 <= health_before_hit - health_after_hit <= 16, (health_before_hit, health_after_hit)

    wait(0.6)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.result = null;
        game.resultSent = false;
        game.fighters[1].health = game.fighters[1].maxHealth;
        game.fighters[1].state = 'idle';
        game.fighters[1].invulnerable = 0;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[5];
        game.fighters[0].energy = 100;
        game.fighters[1].slowTimer = 0;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.45)
    time_slow = evaluate(client, """
      ({
        opponentSlow: window.__classBreak.game.fighters[1].slowTimer,
        playerSlow: window.__classBreak.game.fighters[0].slowTimer
      })
    """)
    assert time_slow["opponentSlow"] > 2 and time_slow["playerSlow"] == 0, time_slow
    screenshot(client, "/tmp/class-break-xiaowei-timeslow.png")

    wait(0.8)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.timer = 60;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[6];
        game.fighters[0].health = game.fighters[0].maxHealth;
        game.fighters[0].energy = 0;
        game.fighters[0].invulnerable = 3;
        game.fighters[0].x = 300;
        game.fighters[1].x = 330;
        game.fighters[1].health = game.fighters[1].maxHealth;
        game.fighters[1].state = 'idle';
        game.fighters[1].poisonTimer = 0;
      })()
    """)
    normal_poison = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.hitFighter(game.fighters[0], game.fighters[1], {
          kind: 'light',
          damage: 7,
          guardDamage: 10,
          stun: 0.18,
          knockback: 80,
          launch: 0
        }, 'smoke-test');
        return game.fighters[1].poisonTimer;
      })()
    """)
    assert normal_poison > 0, normal_poison
    wait(0.35)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].energy = 100;
        game.startAttack(game.fighters[0], 'special');
        for (let i = 0; i < 8; i += 1) {
          game.updateSpecial(game.fighters[0], game.fighters[1], i * 0.06);
        }
      })()
    """)
    paint = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "whiteink" in paint, paint
    strong_poison = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[1].invulnerable = 0;
        game.hitFighter(game.fighters[0], game.fighters[1], {
          kind: 'special',
          damage: 8,
          guardDamage: 14,
          stun: 0.2,
          knockback: 40,
          launch: 0,
          poison: { duration: 4.2, damage: 2.15, interval: 0.44 }
        }, 'smoke-test');
        return game.fighters[1].poisonTimer;
      })()
    """)
    assert strong_poison > 3, strong_poison
    screenshot(client, "/tmp/class-break-xiaochen-poison.png")

    wait(0.5)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.timer = 60;
        game.result = null;
        game.resultSent = false;
        game.wins = [0, 0];
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[7];
        game.fighters[0].health = game.fighters[0].maxHealth;
        game.fighters[0].energy = 100;
        game.fighters[1].health = game.fighters[1].maxHealth;
        game.fighters[1].state = 'idle';
        game.fighters[1].invulnerable = 0;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.8)
    screenshot(client, "/tmp/class-break-xiaowei2-roses-grow.png")
    wait(0.65)
    rose_kill = evaluate(client, """
      ({
        phase: window.__classBreak.game.phase,
        bossHealth: window.__classBreak.game.fighters[1].health,
        bossState: window.__classBreak.game.fighters[1].state,
        announcer: window.__classBreak.game.announcer
      })
    """)
    assert rose_kill["bossHealth"] == 0 and rose_kill["bossState"] == "ko", rose_kill
    screenshot(client, "/tmp/class-break-xiaowei2-rose-burst.png")

    wait(0.4)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.timer = 60;
        game.result = null;
        game.resultSent = false;
        game.wins = [0, 0];
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[8];
        game.fighters[0].health = game.fighters[0].maxHealth;
        game.fighters[0].energy = 0;
        game.fighters[0].x = 230;
        game.fighters[1].health = game.fighters[1].maxHealth;
        game.fighters[1].state = 'idle';
        game.fighters[1].x = 470;
        game.fighters[1].invulnerable = 0;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyJ'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyJ'}))")
    wait(0.15)
    bubbles = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "bubble" in bubbles, bubbles
    screenshot(client, "/tmp/class-break-xiaomei-bubble.png")
    wait(0.45)
    evaluate(client, "window.__classBreak.game.projectiles = []")
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyK'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyK'}))")
    wait(0.25)
    heavy_bubbles = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "bigbubble" in heavy_bubbles, heavy_bubbles
    screenshot(client, "/tmp/class-break-xiaomei-bigbubble.png")
    wait(0.45)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].energy = 100;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.45)
    spray = evaluate(client, "window.__classBreak.game.projectiles.map(projectile => projectile.kind)")
    assert "water" in spray, spray
    wet = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        const dummy = game.fighters[1];
        for (let i = 0; i < 3; i += 1) {
          game.hitFighter(game.fighters[0], dummy, {
            kind: 'light', damage: 1, guardDamage: 1, stun: 0.05,
            knockback: 0, launch: 0, wet: 1
          }, 'smoke-test');
        }
        return { stacks: dummy.wetStacks, slow: dummy.slowTimer };
      })()
    """)
    assert wet["slow"] > 0, wet
    screenshot(client, "/tmp/class-break-xiaomei-spray.png")

    wait(0.6)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.phaseTimer = 0;
        game.timer = 60;
        game.result = null;
        game.resultSent = false;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[9];
        game.fighters[0].energy = 100;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.3)
    haste = evaluate(client, """
      ({
        character: window.__classBreak.game.fighters[0].character.name,
        timer: window.__classBreak.game.fighters[0].hasteTimer,
        factor: window.__classBreak.game.fighters[0].hasteFactor
      })
    """)
    assert haste["character"] == "小跃" and haste["timer"] > 3, haste

    wait(0.5)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[10];
        game.fighters[0].energy = 100;
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.3)
    rage = evaluate(client, """
      ({
        character: window.__classBreak.game.fighters[0].character.name,
        timer: window.__classBreak.game.fighters[0].rageTimer,
        damageFactor: window.__classBreak.game.fighters[0].rageDamageFactor,
        reduction: window.__classBreak.game.fighters[0].character.rageDamageReduction
      })
    """)
    assert rage["character"] == "小擂" and rage["timer"] > 4.2, rage
    assert rage["damageFactor"] >= 1.38 and rage["reduction"] >= 0.12, rage

    wait(0.5)
    evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].setIdle();
        game.fighters[0].character = window.__classBreak.characters[11];
        game.fighters[0].energy = 100;
        game.fighters[0].x = 170;
        game.fighters[1].x = 500;
        game.fighters[1].state = 'idle';
      })()
    """)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyL'}))")
    wait(0.08)
    evaluate(client, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyL'}))")
    wait(0.6)
    leash_pull = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          active: Boolean(game.doodleLeash),
          phase: game.doodleLeash?.phase || null,
          distance: Math.abs(game.fighters[1].x - game.fighters[0].x),
          targetState: game.fighters[1].state
        };
      })()
    """)
    assert leash_pull["active"] and leash_pull["distance"] < 100, leash_pull
    screenshot(client, "/tmp/class-break-xiaoxi-leash.png")
    wait(0.4)
    leash_push = evaluate(client, """
      (() => {
        const game = window.__classBreak.game;
        return {
          active: Boolean(game.doodleLeash),
          distance: Math.abs(game.fighters[1].x - game.fighters[0].x),
          targetState: game.fighters[1].state
        };
      })()
    """)
    assert leash_push["distance"] > leash_pull["distance"] + 80, {
      "pull": leash_pull,
      "push": leash_push
    }

    client.call("Emulation.setDeviceMetricsOverride", {
        "width": 844,
        "height": 390,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    client.call("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    wait(0.3)
    evaluate(client, """
      (() => {
        const stick = document.querySelector('[data-joystick]');
        const rect = stick.getBoundingClientRect();
        stick.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true,
          pointerId: 17,
          clientX: rect.right - 12,
          clientY: rect.top + rect.height / 2
        }));
      })()
    """)
    wait(0.1)
    held_right = evaluate(client, "[...window.__classBreak.controls.touchHeld]")
    assert "right" in held_right, held_right
    screenshot(client, "/tmp/class-break-mobile-joystick.png")
    evaluate(client, """
      (() => {
        const stick = document.querySelector('[data-joystick]');
        stick.dispatchEvent(new PointerEvent('pointerup', {bubbles: true, pointerId: 17}));
      })()
    """)
    wait(0.1)
    evaluate(client, """
      (() => {
        const stick = document.querySelector('[data-joystick]');
        const rect = stick.getBoundingClientRect();
        stick.dispatchEvent(new PointerEvent('pointerdown', {
          bubbles: true,
          pointerId: 18,
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + 10
        }));
      })()
    """)
    wait(0.1)
    held_up = evaluate(client, "[...window.__classBreak.controls.touchHeld]")
    assert "jump" in held_up, held_up

    exceptions = [
        event for event in client.events
        if event.get("method") == "Runtime.exceptionThrown"
    ]
    assert not exceptions, exceptions
    print(json.dumps({
        "characters": roster["characters"],
        "slots": roster["cards"],
        "battle": battle,
        "special": special,
        "secondSpecial": laugh,
        "thirdSpecial": {**stealth, "afterAttack": stealth_after_attack},
        "fourthCharacter": {
            "light": heart,
            "heavyProjectiles": bigheart,
            "special": charm,
            "charmTimer": charmed,
            "retreat": {"before": before_retreat, "after": after_retreat},
        },
        "selectionScroll": scroll,
        "timeSlow": time_slow,
        "tankHeal": tank_heal,
        "poison": {"normal": normal_poison, "special": strong_poison, "projectiles": paint},
        "roseUltimate": rose_kill,
        "xiaomei": {"bubbles": bubbles, "heavy": heavy_bubbles, "spray": spray, "wet": wet},
        "haste": haste,
        "rage": rage,
        "leash": {"pull": leash_pull, "push": leash_push},
        "detailLayout": detail_layout,
        "mobileControls": {"right": held_right, "up": held_up},
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
