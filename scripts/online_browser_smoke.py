#!/usr/bin/env python3
"""Two-browser integration smoke test for the online battle flow."""

from __future__ import annotations

import json
import time
import urllib.request
import urllib.parse

from cdp_smoke import DevToolsSocket


BASE_URL = "http://127.0.0.1:8000/?debug=1"


def wait(seconds: float) -> None:
    time.sleep(seconds)


def value(devtools: DevToolsSocket, expression: str):
    result = devtools.evaluate(expression)
    if result.get("exceptionDetails"):
        raise RuntimeError(result["exceptionDetails"])
    return result.get("result", {}).get("value")


def click(devtools: DevToolsSocket, selector: str) -> None:
    value(devtools, f"document.querySelector({json.dumps(selector)})?.click()")
    wait(0.18)


def move_to_online(devtools: DevToolsSocket) -> None:
    click(devtools, "#btn-start")
    click(devtools, '[data-mode="versus"]')
    click(devtools, "#btn-character-confirm")
    click(devtools, '[data-play="online"]')
    wait(0.8)


def main() -> None:
    pages = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    existing = next(item for item in pages if item["type"] == "page")
    for extra in [item for item in pages if item["type"] == "page" and item["id"] != existing["id"]]:
        try:
            urllib.request.urlopen(f"http://127.0.0.1:9222/json/close/{extra['id']}", timeout=3).read()
        except Exception:
            pass
    request = urllib.request.Request(
        f"http://127.0.0.1:9222/json/new?{urllib.parse.quote(BASE_URL, safe=':/?=')}",
        method="PUT",
    )
    second = json.load(urllib.request.urlopen(request, timeout=5))
    host = DevToolsSocket(existing["webSocketDebuggerUrl"])
    guest = DevToolsSocket(second["webSocketDebuggerUrl"])
    for devtools in (host, guest):
        devtools.call("Page.enable")
        devtools.call("Runtime.enable")
        devtools.call("Page.navigate", {"url": BASE_URL})
    wait(1)

    move_to_online(host)
    click(host, "#btn-create-room")
    wait(0.6)
    code = value(host, "document.querySelector('#active-room-code')?.textContent")
    if not code or code == "----":
        raise AssertionError("Host did not receive a room code")
    host_time_enabled = value(host, "!document.querySelector('[data-match-time=\"60\"]').disabled")
    assert host_time_enabled, "Host time selector should be enabled"
    click(host, '[data-match-time="60"]')
    wait(0.35)
    assert value(host, "window.__classBreak.app.online.matchTime") == 60

    move_to_online(guest)
    value(guest, f"document.querySelector('#room-code').value = {json.dumps(code)}")
    click(guest, "#btn-join-room")
    wait(0.6)
    guest_time_disabled = value(guest, "document.querySelector('[data-match-time=\"60\"]').disabled")
    assert guest_time_disabled, "Guest should not control the room time"
    guest_settings_time = value(guest, "window.__classBreak.app.online.matchTime")
    assert guest_settings_time == 60, guest_settings_time
    if value(host, "document.querySelector('#btn-ready').disabled"):
        raise AssertionError("Host ready button was not enabled")

    click(host, "#btn-ready")
    click(guest, "#btn-ready")
    wait(1)
    host_state = value(host, """
      ({
        active: document.querySelector('.screen.active')?.id,
        role: window.__classBreak.game?.onlineRole,
        index: window.__classBreak.game?.localIndex
        ,
        matchTime: window.__classBreak.game?.matchTime
      })
    """)
    guest_state = value(guest, """
      ({
        active: document.querySelector('.screen.active')?.id,
        role: window.__classBreak.game?.onlineRole,
        index: window.__classBreak.game?.localIndex
        ,
        matchTime: window.__classBreak.game?.matchTime
      })
    """)
    assert host_state == {"active": "screen-game", "role": "host", "index": 0, "matchTime": 60}, host_state
    assert guest_state == {"active": "screen-game", "role": "guest", "index": 1, "matchTime": 60}, guest_state

    # Two headless tabs do not both receive animation frames. Tick the engine directly
    # until the authoritative host reaches the fight phase.
    value(host, "for (let i = 0; i < 100; i += 1) window.__classBreak.game.update(0.05)")
    wait(0.25)
    before = value(host, "window.__classBreak.game.fighters[1].x")
    value(guest, "window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyD'}))")
    value(guest, "window.__classBreak.game.updateGuest(0.05)")
    wait(0.25)
    value(host, "for (let i = 0; i < 16; i += 1) window.__classBreak.game.update(0.05)")
    value(guest, "window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyD'}))")
    value(guest, "window.__classBreak.game.updateGuest(0.05)")
    after = value(host, "window.__classBreak.game.fighters[1].x")
    assert after > before + 5, (before, after)

    host_health = value(host, "window.__classBreak.game.fighters[1].health")
    guest_health = value(guest, "window.__classBreak.game.fighters[1].health")
    assert isinstance(host_health, (int, float)) and isinstance(guest_health, (int, float))

    value(host, """
      (() => {
        const game = window.__classBreak.game;
        game.phase = 'fight';
        game.wins = [0, 1];
        game.round = 2;
        game.result = null;
        game.resultSent = false;
        game.fighters[0].health = 20;
        game.fighters[1].health = game.fighters[1].maxHealth;
        game.timer = 0.01;
        game.update(0.05);
        game.update(3);
        game.callbacks.onSnapshot(game.createSnapshot());
      })()
    """)
    wait(0.6)
    value(guest, "window.__classBreak.game.updateGuest(0.016)")
    wait(0.4)
    host_result = value(host, "document.querySelector('.modal-card h2')?.textContent")
    guest_result = value(guest, "document.querySelector('.modal-card h2')?.textContent")
    assert host_result == "本场落败", host_result
    assert guest_result == "本场胜利", guest_result
    print(json.dumps({
        "room": code,
        "matchTime": 60,
        "host": host_state,
        "guest": guest_state,
        "remoteMovement": {"before": before, "after": after},
        "snapshotHealth": {"host": host_health, "guest": guest_health},
        "timeResult": {"host": host_result, "guest": guest_result},
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
