#!/usr/bin/env python3
"""Small CDP smoke test; no third-party browser automation packages required."""

from __future__ import annotations

import base64
import json
import socket
import struct
import time
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit


class DevToolsSocket:
    def __init__(self, url: str) -> None:
        parsed = urlsplit(url)
        self.socket = socket.create_connection((parsed.hostname, parsed.port or 80))
        key = base64.b64encode(b"class-break-smoke").decode("ascii")
        request_path = parsed.path + (f"?{parsed.query}" if parsed.query else "")
        request = (
            f"GET {request_path} HTTP/1.1\r\n"
            f"Host: {parsed.hostname}:{parsed.port}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            f"Sec-WebSocket-Key: {key}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        )
        self.socket.sendall(request.encode("ascii"))
        response = b""
        while b"\r\n\r\n" not in response:
            response += self.socket.recv(4096)
        if b"101" not in response.split(b"\r\n", 1)[0]:
            raise RuntimeError(response.decode("utf-8", "replace"))
        self.next_id = 1
        self.events: list[dict] = []

    def send_json(self, payload: dict) -> None:
        data = json.dumps(payload).encode("utf-8")
        mask = b"\x01\x02\x03\x04"
        length = len(data)
        header = bytearray([0x81])
        if length < 126:
            header.append(0x80 | length)
        elif length < 65536:
            header.append(0x80 | 126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(0x80 | 127)
            header.extend(struct.pack("!Q", length))
        masked = bytes(byte ^ mask[index % 4] for index, byte in enumerate(data))
        self.socket.sendall(header + mask + masked)

    def read_json(self) -> dict:
        first = self.socket.recv(2)
        if not first:
            raise ConnectionError("DevTools socket closed")
        length = first[1] & 0x7F
        if length == 126:
            length = struct.unpack("!H", self.socket.recv(2))[0]
        elif length == 127:
            length = struct.unpack("!Q", self.socket.recv(8))[0]
        data = b""
        while len(data) < length:
            data += self.socket.recv(length - len(data))
        return json.loads(data.decode("utf-8"))

    def call(self, method: str, params: dict | None = None) -> dict:
        request_id = self.next_id
        self.next_id += 1
        self.send_json({"id": request_id, "method": method, "params": params or {}})
        while True:
            message = self.read_json()
            if message.get("id") == request_id:
                if "error" in message:
                    raise RuntimeError(message["error"])
                return message.get("result", {})
            self.events.append(message)

    def evaluate(self, expression: str) -> dict:
        return self.call("Runtime.evaluate", {
            "expression": expression,
            "awaitPromise": True,
            "returnByValue": True,
        })


def screenshot(devtools: DevToolsSocket, path: str) -> None:
    result = devtools.call("Page.captureScreenshot", {
        "format": "png",
        "captureBeyondViewport": False,
    })
    Path(path).write_bytes(base64.b64decode(result["data"]))


def wait(milliseconds: int) -> None:
    time.sleep(milliseconds / 1000)


def main() -> None:
    targets = json.load(urllib.request.urlopen("http://127.0.0.1:9222/json", timeout=5))
    target = next(item for item in targets if item["type"] == "page")
    devtools = DevToolsSocket(target["webSocketDebuggerUrl"])
    devtools.call("Page.enable")
    devtools.call("Runtime.enable")
    devtools.call("Log.enable")
    wait(600)
    devtools.call("Page.navigate", {"url": "http://127.0.0.1:8000/?debug=1"})
    wait(700)
    devtools.evaluate("localStorage.setItem('class-break-clash:tutorial-seen', 'true'); location.reload()")
    wait(900)
    screenshot(devtools, "/tmp/class-break-title-desktop.png")

    devtools.call("Emulation.setDeviceMetricsOverride", {
        "width": 390,
        "height": 844,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    devtools.call("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    wait(450)
    screenshot(devtools, "/tmp/class-break-title-portrait.png")

    devtools.call("Emulation.setDeviceMetricsOverride", {
        "width": 844,
        "height": 390,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    wait(350)
    screenshot(devtools, "/tmp/class-break-title-landscape.png")
    devtools.evaluate("document.querySelector('#btn-start').click()")
    wait(350)
    screenshot(devtools, "/tmp/class-break-menu-landscape.png")

    devtools.call("Emulation.setDeviceMetricsOverride", {
        "width": 1440,
        "height": 900,
        "deviceScaleFactor": 1,
        "mobile": False,
    })
    devtools.call("Page.reload", {"ignoreCache": True})
    wait(900)

    steps = [
        ("document.querySelector('#btn-start').click()", "/tmp/class-break-menu.png", 450),
        ("document.querySelector('[data-mode=\"boss\"]').click()", "/tmp/class-break-characters.png", 450),
        ("document.querySelector('[data-character-id=\"xiaoli\"]').click()", "/tmp/class-break-character-selected.png", 250),
        ("document.querySelector('#btn-character-confirm').click()", "/tmp/class-break-map.png", 450),
        ("document.querySelector('.fight-boss[data-stage=\"math\"]').click()", "/tmp/class-break-battle.png", 4200),
    ]
    for expression, output, delay in steps:
        result = devtools.evaluate(expression)
        if result.get("exceptionDetails"):
            raise RuntimeError(result["exceptionDetails"])
        wait(delay)
        screenshot(devtools, output)

    devtools.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyD'}))")
    wait(400)
    devtools.evaluate("window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyD'}))")
    devtools.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', {code:'KeyJ'}))")
    wait(120)
    devtools.evaluate("window.dispatchEvent(new KeyboardEvent('keyup', {code:'KeyJ'}))")
    wait(300)
    screenshot(devtools, "/tmp/class-break-combat.png")

    devtools.evaluate("""
      (() => {
        const game = window.__classBreak.game;
        game.fighters[0].x = 310;
        game.fighters[1].x = 342;
        game.fighters[0].facing = 1;
        game.fighters[0].state = 'idle';
        game.fighters[1].state = 'idle';
        game.fighters[1].health = 1;
        game.fighters[1].invulnerable = 0;
        game.hitFighter(game.fighters[0], game.fighters[1], {
          kind: 'light',
          damage: 10,
          guardDamage: 10,
          stun: 0.2,
          knockback: 40,
          launch: 0
        }, 'smoke-test');
      })()
    """)
    wait(3200)
    screenshot(devtools, "/tmp/class-break-result.png")
    result_state = devtools.evaluate("""
      ({
        modalOpen: document.querySelector('#modal-root').classList.contains('open'),
        title: document.querySelector('.modal-card h2')?.textContent,
        progress: JSON.parse(localStorage.getItem('class-break-clash:progress') || '{}')
      })
    """)
    print(json.dumps(result_state.get("result", {}).get("value", {}), ensure_ascii=False))

    devtools.call("Emulation.setDeviceMetricsOverride", {
        "width": 844,
        "height": 390,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    devtools.call("Emulation.setTouchEmulationEnabled", {"enabled": True, "maxTouchPoints": 5})
    wait(450)
    screenshot(devtools, "/tmp/class-break-mobile-landscape.png")

    devtools.call("Emulation.setDeviceMetricsOverride", {
        "width": 390,
        "height": 844,
        "deviceScaleFactor": 2,
        "mobile": True,
    })
    wait(350)
    screenshot(devtools, "/tmp/class-break-mobile-portrait.png")

    status = devtools.evaluate("({screen: window.location.href, active: document.querySelector('.screen.active')?.id, errors: window.__smokeErrors || []})")
    print(json.dumps(status.get("result", {}).get("value", {}), ensure_ascii=False))
    exceptions = [
        event for event in devtools.events
        if event.get("method") in {"Runtime.exceptionThrown", "Log.entryAdded"}
    ]
    if exceptions:
        print(json.dumps(exceptions[-10:], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
