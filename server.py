#!/usr/bin/env python3
"""Static server plus a dependency-free WebSocket room service for Class Break Clash."""

from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import json
import mimetypes
import os
import secrets
import socket
import struct
import webbrowser
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent
WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_PAYLOAD = 1_000_000
GAME_VERSION = "1.1.2"


class WebSocketClient:
    def __init__(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self.reader = reader
        self.writer = writer
        self.role = -1
        self.room_code = ""
        self.player: dict[str, Any] = {}
        self.write_lock = asyncio.Lock()
        self.closed = False

    async def send_json(self, payload: dict[str, Any]) -> None:
        if self.closed:
            return
        data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        header = bytearray([0x81])
        length = len(data)
        if length < 126:
            header.append(length)
        elif length < 65536:
            header.append(126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(127)
            header.extend(struct.pack("!Q", length))
        async with self.write_lock:
            try:
                self.writer.write(header + data)
                await self.writer.drain()
            except (ConnectionError, BrokenPipeError):
                self.closed = True

    async def close(self) -> None:
        if self.closed:
            return
        self.closed = True
        try:
            async with self.write_lock:
                self.writer.write(b"\x88\x00")
                await self.writer.drain()
        except (ConnectionError, BrokenPipeError):
            pass
        self.writer.close()


class Room:
    def __init__(self, code: str, settings: dict[str, Any] | None = None) -> None:
        self.code = code
        self.clients: list[WebSocketClient | None] = [None, None]
        self.players: list[dict[str, Any] | None] = [None, None]
        self.ready = [False, False]
        self.settings = {"matchTime": 90, **(settings or {})}


ROOMS: dict[str, Room] = {}


async def read_websocket_frame(client: WebSocketClient) -> tuple[int, bytes]:
    first = await client.reader.readexactly(2)
    opcode = first[0] & 0x0F
    masked = bool(first[1] & 0x80)
    length = first[1] & 0x7F
    if length == 126:
        length = struct.unpack("!H", await client.reader.readexactly(2))[0]
    elif length == 127:
        length = struct.unpack("!Q", await client.reader.readexactly(8))[0]
    if length > MAX_PAYLOAD:
        raise ValueError("Frame too large")
    mask = await client.reader.readexactly(4) if masked else b""
    payload = await client.reader.readexactly(length) if length else b""
    if masked:
        payload = bytes(byte ^ mask[index % 4] for index, byte in enumerate(payload))
    return opcode, payload


async def other_in_room(client: WebSocketClient) -> WebSocketClient | None:
    room = ROOMS.get(client.room_code)
    if not room:
        return None
    for candidate in room.clients:
        if candidate is not None and candidate is not client:
            return candidate
    return None


async def broadcast_room(room: Room, payload: dict[str, Any], except_client: WebSocketClient | None = None) -> None:
    for client in list(room.clients):
        if client is not None and client is not except_client:
            await client.send_json(payload)


async def leave_room(client: WebSocketClient) -> None:
    code = client.room_code
    if not code:
        return
    room = ROOMS.get(code)
    client.room_code = ""
    client.role = -1
    client.player = {}
    if not room:
        return
    for index, member in enumerate(room.clients):
        if member is client:
            room.clients[index] = None
            room.players[index] = None
            room.ready[index] = False
    await broadcast_room(room, {"type": "room_closed", "message": "对手离开了房间"})
    for member in room.clients:
        if member is not None:
            member.room_code = ""
            member.role = -1
            member.player = {}
    ROOMS.pop(code, None)


async def handle_room_message(client: WebSocketClient, message: dict[str, Any]) -> None:
    kind = message.get("type")

    if kind == "create":
        await leave_room(client)
        code = ""
        for _ in range(30):
            candidate = f"{secrets.randbelow(10000):04d}"
            if candidate not in ROOMS:
                code = candidate
                break
        if not code:
            await client.send_json({"type": "error", "message": "房间已满，请稍后再试"})
            return
        raw_settings = message.get("settings") or {}
        try:
            match_time = int(raw_settings.get("matchTime", 90))
        except (TypeError, ValueError):
            match_time = 90
        if match_time not in {60, 90, 120}:
            match_time = 90
        room = Room(code, {"matchTime": match_time})
        room.clients[0] = client
        room.players[0] = message.get("player") or {}
        ROOMS[code] = room
        client.room_code = code
        client.role = 0
        client.player = room.players[0] or {}
        await client.send_json({
            "type": "room_created",
            "code": code,
            "player": 0,
            "settings": room.settings,
        })
        return

    if kind == "join":
        code = str(message.get("code", "")).strip()
        room = ROOMS.get(code)
        if not room:
            await client.send_json({"type": "error", "message": "找不到这个房间，请检查房间号"})
            return
        if room.clients[1] is not None:
            await client.send_json({"type": "error", "message": "房间已经满了"})
            return
        await leave_room(client)
        room.clients[1] = client
        room.players[1] = message.get("player") or {}
        room.ready[1] = False
        client.room_code = code
        client.role = 1
        client.player = room.players[1] or {}
        host = room.clients[0]
        await client.send_json({
            "type": "room_joined",
            "code": code,
            "player": 1,
            "opponent": room.players[0],
            "settings": room.settings,
        })
        if host is not None:
            await host.send_json({
                "type": "opponent_joined",
                "opponent": room.players[1],
            })
        return

    if not client.room_code:
        await client.send_json({"type": "error", "message": "请先创建或加入房间"})
        return
    room = ROOMS.get(client.room_code)
    if not room:
        await client.send_json({"type": "error", "message": "房间已经关闭"})
        return

    if kind == "ready":
        room.players[client.role] = message.get("player") or room.players[client.role] or {}
        room.ready[client.role] = True
        opponent = await other_in_room(client)
        if opponent:
            await opponent.send_json({
                "type": "opponent_ready",
                "player": room.players[client.role],
            })
        if all(room.ready) and all(member is not None for member in room.clients):
            await broadcast_room(room, {
                "type": "start",
                "players": room.players,
                "roomCode": room.code,
                "settings": room.settings,
                "startedBy": "server",
            })
            room.ready = [False, False]
        return

    if kind == "settings":
        if client.role != 0:
            await client.send_json({"type": "error", "message": "只有房主可以调整回合时间"})
            return
        raw_settings = message.get("settings") or {}
        try:
            match_time = int(raw_settings.get("matchTime", room.settings.get("matchTime", 90)))
        except (TypeError, ValueError):
            match_time = 90
        if match_time not in {60, 90, 120}:
            await client.send_json({"type": "error", "message": "回合时间只能设置为 60、90 或 120 秒"})
            return
        room.settings["matchTime"] = match_time
        await broadcast_room(room, {"type": "room_settings", "settings": room.settings})
        return

    if kind in {"input", "snapshot"}:
        opponent = await other_in_room(client)
        if opponent:
            outgoing = dict(message)
            outgoing["player"] = client.role
            await opponent.send_json(outgoing)
        return

    if kind == "leave":
        await leave_room(client)
        return

    await client.send_json({"type": "error", "message": "未知的房间指令"})


async def websocket_loop(client: WebSocketClient) -> None:
    try:
        while not client.closed:
            opcode, payload = await read_websocket_frame(client)
            if opcode == 0x8:
                break
            if opcode == 0x9:
                continue
            if opcode != 0x1:
                continue
            try:
                message = json.loads(payload.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                await client.send_json({"type": "error", "message": "消息格式错误"})
                continue
            await handle_room_message(client, message)
    except (asyncio.IncompleteReadError, ConnectionError, BrokenPipeError, ValueError):
        pass
    finally:
        await leave_room(client)
        await client.close()


def http_response(status: str, content_type: str, body: bytes, extra_headers: dict[str, str] | None = None) -> bytes:
    headers = {
        "Content-Type": content_type,
        "Content-Length": str(len(body)),
        "Cache-Control": "no-cache",
        "Connection": "close",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; font-src 'self'; object-src 'none'; base-uri 'self'",
    }
    if extra_headers:
        headers.update(extra_headers)
    head = "".join(f"{key}: {value}\r\n" for key, value in headers.items())
    return f"HTTP/1.1 {status}\r\n{head}\r\n".encode("ascii") + body


async def serve_static(writer: asyncio.StreamWriter, raw_path: str) -> None:
    parsed = urlsplit(raw_path)
    relative = unquote(parsed.path).lstrip("/") or "index.html"
    requested = (ROOT / relative).resolve()
    try:
        requested.relative_to(ROOT)
    except ValueError:
        writer.write(http_response("403 Forbidden", "text/plain; charset=utf-8", b"Forbidden"))
        await writer.drain()
        return
    if requested.is_dir():
        requested = requested / "index.html"
    if not requested.exists() or not requested.is_file():
        writer.write(http_response("404 Not Found", "text/plain; charset=utf-8", b"Not Found"))
        await writer.drain()
        return
    content_type = mimetypes.guess_type(requested.name)[0] or "application/octet-stream"
    if requested.suffix in {".js", ".mjs"}:
        content_type = "text/javascript; charset=utf-8"
    elif requested.suffix == ".css":
        content_type = "text/css; charset=utf-8"
    elif requested.suffix == ".html":
        content_type = "text/html; charset=utf-8"
    elif requested.suffix == ".webmanifest":
        content_type = "application/manifest+json; charset=utf-8"
    elif requested.suffix == ".svg":
        content_type = "image/svg+xml"
    writer.write(http_response("200 OK", content_type, requested.read_bytes()))
    await writer.drain()


async def handle_client(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        request = await reader.readuntil(b"\r\n\r\n")
    except (asyncio.IncompleteReadError, asyncio.LimitOverrunError):
        writer.close()
        return

    lines = request.decode("iso-8859-1", errors="replace").split("\r\n")
    try:
        method, raw_path, _ = lines[0].split(" ", 2)
    except ValueError:
        writer.close()
        return
    headers: dict[str, str] = {}
    for line in lines[1:]:
        if ":" in line:
            key, value = line.split(":", 1)
            headers[key.strip().lower()] = value.strip()

    if headers.get("upgrade", "").lower() == "websocket" and urlsplit(raw_path).path == "/ws":
        key = headers.get("sec-websocket-key")
        if not key:
            writer.close()
            return
        accept = base64.b64encode(hashlib.sha1((key + WS_GUID).encode("ascii")).digest()).decode("ascii")
        writer.write(
            (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n\r\n"
            ).encode("ascii")
        )
        await writer.drain()
        await websocket_loop(WebSocketClient(reader, writer))
        return

    if method not in {"GET", "HEAD"}:
        writer.write(http_response("405 Method Not Allowed", "text/plain; charset=utf-8", b"Method Not Allowed"))
        await writer.drain()
        writer.close()
        return
    if urlsplit(raw_path).path == "/healthz":
        body = json.dumps({
            "status": "ok",
            "game": "2615谁做王？",
            "version": GAME_VERSION,
        }, ensure_ascii=False).encode("utf-8")
        writer.write(http_response("200 OK", "application/json; charset=utf-8", body))
        await writer.drain()
        writer.close()
        return
    await serve_static(writer, raw_path)
    writer.close()


def local_addresses() -> list[str]:
    addresses = {"127.0.0.1"}
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            addresses.add(info[4][0])
    except OSError:
        pass
    return sorted(addresses)


async def main() -> None:
    parser = argparse.ArgumentParser(description="Class Break Clash game and room server")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=int(os.getenv("PORT", "8000")))
    parser.add_argument("--open-browser", action="store_true")
    args = parser.parse_args()

    server = await asyncio.start_server(handle_client, args.host, args.port)
    print(f"2615谁做王？正式版 v{GAME_VERSION} 已启动：")
    for address in local_addresses():
        print(f"  http://{address}:{args.port}")
    print("同一局域网内的手机可打开上方局域网地址。按 Ctrl+C 停止。")
    if args.open_browser:
        asyncio.get_running_loop().call_later(
            0.5,
            lambda: webbrowser.open(f"http://127.0.0.1:{args.port}/")
        )
    async with server:
        await server.serve_forever()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n服务已停止。")
