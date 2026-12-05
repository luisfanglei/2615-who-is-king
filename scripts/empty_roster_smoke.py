#!/usr/bin/env python3
"""Verify that the game remains navigable with an empty player roster."""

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

    evaluate(client, "document.querySelector('#btn-start').click()")
    wait(0.3)
    evaluate(client, "document.querySelector('[data-mode=\"boss\"]').click()")
    wait(0.4)
    state = evaluate(client, """
      ({
        screen: document.querySelector('.screen.active')?.id,
        rosterLength: window.__classBreak.characters.length,
        cards: [...document.querySelectorAll('#character-grid .character-card')].map(card => ({
          slot: card.dataset.slot,
          name: card.querySelector('strong')?.textContent,
          empty: card.classList.contains('empty')
        })),
        title: document.querySelector('#character-title')?.textContent,
        confirmDisabled: document.querySelector('#btn-character-confirm')?.disabled
      })
    """)
    assert state["rosterLength"] == 0, state
    assert len(state["cards"]) == 3, state
    assert all(card["empty"] for card in state["cards"]), state
    assert state["confirmDisabled"] is True, state
    screenshot(client, "/tmp/class-break-empty-roster.png")

    evaluate(client, "document.querySelector('[data-slot=\"2\"]').click()")
    wait(0.2)
    selected_slot = evaluate(client, "document.querySelector('#detail-name')?.textContent")
    assert selected_slot == "角色位 02", selected_slot
    screenshot(client, "/tmp/class-break-empty-slot-2.png")

    client.call("Emulation.setDeviceMetricsOverride", {
        "width": 844,
        "height": 390,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    wait(0.3)
    screenshot(client, "/tmp/class-break-empty-roster-mobile.png")

    exceptions = [
        event for event in client.events
        if event.get("method") == "Runtime.exceptionThrown"
    ]
    assert not exceptions, exceptions
    print(json.dumps({
        "screen": state["screen"],
        "rosterLength": state["rosterLength"],
        "slots": state["cards"],
        "selectedSlot": selected_slot,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
