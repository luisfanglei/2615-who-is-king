#!/usr/bin/env python3
"""Verify the app when hosted from a simulated GitHub Pages subdirectory."""

from __future__ import annotations

import json
import time
import urllib.request

from cdp_smoke import DevToolsSocket, screenshot


def main() -> None:
    targets = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    target = next(item for item in targets if item["type"] == "page")
    client = DevToolsSocket(target["webSocketDebuggerUrl"])
    client.call("Page.enable")
    client.call("Runtime.enable")
    time.sleep(0.8)
    client.evaluate("localStorage.setItem('class-break-clash:tutorial-seen', 'true'); location.reload()")
    time.sleep(0.8)
    page = client.evaluate("""
      ({
        title: document.title,
        stylesLoaded: getComputedStyle(document.body).overflow === "hidden",
        manifest: document.querySelector('link[rel="manifest"]')?.href,
        icon: document.querySelector('link[rel="icon"]')?.href,
        buttons: document.querySelectorAll('[data-mode]').length,
        exceptions: 0
      })
    """).get("result", {}).get("value")
    assert page["title"].startswith("2615谁做王？"), page
    assert page["stylesLoaded"] and page["buttons"] == 4, page

    client.evaluate("document.querySelector('#btn-start').click()")
    time.sleep(0.2)
    client.evaluate("document.querySelector('[data-mode=\"versus\"]').click()")
    time.sleep(0.2)
    client.evaluate("document.querySelector('#btn-character-confirm').click()")
    time.sleep(0.2)
    client.evaluate("document.querySelector('[data-play=\"online\"]').click()")
    time.sleep(0.7)
    online = client.evaluate("""
      ({
        active: document.querySelector('.screen.active')?.id,
        staticMessage: document.querySelector('#online-message')?.textContent,
        createDisabled: document.querySelector('#btn-create-room')?.disabled,
        joinDisabled: document.querySelector('#btn-join-room')?.disabled
      })
    """).get("result", {}).get("value")
    assert online["active"] == "screen-online", online
    assert online["createDisabled"] and online["joinDisabled"], online
    assert "GitHub Pages" in online["staticMessage"], online
    screenshot(client, "/tmp/class-break-github-pages-static.png")
    exceptions = [
        event for event in client.events
        if event.get("method") == "Runtime.exceptionThrown"
    ]
    assert not exceptions, exceptions
    print(json.dumps({"page": page, "online": online}, ensure_ascii=False))


if __name__ == "__main__":
    main()
