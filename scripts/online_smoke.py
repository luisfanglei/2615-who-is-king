#!/usr/bin/env python3
"""Dependency-free smoke test for the room WebSocket server."""

from __future__ import annotations

import json

from cdp_smoke import DevToolsSocket


def receive_type(client: DevToolsSocket, message_type: str) -> dict:
    for _ in range(12):
        message = client.read_json()
        if message.get("type") == message_type:
            return message
    raise AssertionError(f"Did not receive {message_type}")


def main() -> None:
    host = DevToolsSocket("ws://127.0.0.1:8000/ws")
    guest = DevToolsSocket("ws://127.0.0.1:8000/ws")

    host.send_json({
        "type": "create",
        "player": {"name": "测试房主", "characterId": "xiaopan"},
        "settings": {"matchTime": 60},
    })
    created = receive_type(host, "room_created")
    code = created["code"]
    assert len(code) == 4 and code.isdigit()
    assert created["settings"]["matchTime"] == 60

    guest.send_json({
        "type": "join",
        "code": code,
        "player": {"name": "测试挑战者", "characterId": "xiaoli"},
    })
    joined = receive_type(guest, "room_joined")
    assert joined["player"] == 1
    assert joined["settings"]["matchTime"] == 60
    opponent = receive_type(host, "opponent_joined")
    assert opponent["opponent"]["characterId"] == "xiaoli"

    host.send_json({"type": "settings", "settings": {"matchTime": 120}})
    host_settings = receive_type(host, "room_settings")
    guest_settings = receive_type(guest, "room_settings")
    assert host_settings["settings"]["matchTime"] == 120
    assert guest_settings["settings"]["matchTime"] == 120

    host.send_json({
        "type": "ready",
        "player": {"name": "测试房主", "characterId": "xiaopan"},
    })
    guest.send_json({
        "type": "ready",
        "player": {"name": "测试挑战者", "characterId": "xiaoli"},
    })
    started = receive_type(host, "start")
    assert len(started["players"]) == 2
    assert started["settings"]["matchTime"] == 120
    assert [player["characterId"] for player in started["players"]] == ["xiaopan", "xiaoli"]

    guest.send_json({
        "type": "input",
        "input": {"left": False, "right": True, "heavyPressed": True},
    })
    relayed_input = receive_type(host, "input")
    assert relayed_input["player"] == 1
    assert relayed_input["input"]["right"] is True

    host.send_json({"type": "snapshot", "snapshot": {"phase": "fight", "timer": 59.5}})
    relayed_snapshot = receive_type(guest, "snapshot")
    assert relayed_snapshot["snapshot"]["timer"] == 59.5

    print(json.dumps({
        "room": code,
        "players": started["players"],
        "inputRelay": True,
        "snapshotRelay": True,
    }, ensure_ascii=False))
    host.send_json({"type": "leave"})
    guest.send_json({"type": "leave"})


if __name__ == "__main__":
    main()
