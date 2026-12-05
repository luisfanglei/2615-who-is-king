export class RoomClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.socket = null;
    this.roomCode = "";
    this.playerIndex = -1;
    this.opponent = null;
    this.readyState = "idle";
    this.reconnectTimer = 0;
    this.closedByUser = false;
  }

  get connected() {
    return this.socket?.readyState === WebSocket.OPEN;
  }

  get socketUrl() {
    const configured = window.CLASS_BREAK_CONFIG?.onlineWsUrl?.trim();
    if (configured) return configured;
    if (location.hostname.endsWith(".github.io")) return null;
    if (!location.host) return null;
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${location.host}/ws`;
  }

  get available() {
    return Boolean(this.socketUrl);
  }

  connect() {
    if (this.connected || this.readyState === "connecting") {
      return Promise.resolve();
    }
    if (!this.socketUrl) {
      return Promise.reject(new Error("STATIC_PAGES_NO_ONLINE"));
    }

    this.closedByUser = false;
    this.readyState = "connecting";
    this.handlers.onStatus?.("connecting");

    const socketUrl = this.socketUrl;

    return new Promise((resolve, reject) => {
      let settled = false;
      const socket = new WebSocket(socketUrl);
      this.socket = socket;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error("连接超时，请先运行 server.py"));
          socket.close();
        }
      }, 5000);

      socket.addEventListener("open", () => {
        window.clearTimeout(timeout);
        this.readyState = "connected";
        this.handlers.onStatus?.("online");
        if (!settled) {
          settled = true;
          resolve();
        }
      });

      socket.addEventListener("message", (event) => {
        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        this.handleMessage(message);
      });

      socket.addEventListener("close", () => {
        window.clearTimeout(timeout);
        this.readyState = "offline";
        this.handlers.onStatus?.("offline");
        if (!settled) {
          settled = true;
          reject(new Error("房间服务未启动"));
        }
        if (!this.closedByUser) {
          this.scheduleReconnect();
        }
      });

      socket.addEventListener("error", () => {
        this.handlers.onStatus?.("error");
        if (!settled) {
          settled = true;
          reject(new Error("连接失败，请检查房间服务"));
        }
      });
    });
  }

  scheduleReconnect() {
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = window.setTimeout(() => {
      if (!this.closedByUser) {
        this.connect().catch(() => {});
      }
    }, 2500);
  }

  handleMessage(message) {
    if (message.type === "room_created") {
      this.roomCode = message.code;
      this.playerIndex = message.player;
      this.handlers.onRoom?.({ ...message, code: message.code });
      return;
    }
    if (message.type === "room_joined") {
      this.roomCode = message.code;
      this.playerIndex = message.player;
      this.opponent = message.opponent || null;
      this.handlers.onRoom?.({ ...message, code: message.code });
      return;
    }
    if (message.type === "opponent_joined") {
      this.opponent = message.opponent || null;
      this.handlers.onOpponent?.(this.opponent);
      return;
    }
    if (message.type === "opponent_ready") {
      this.handlers.onOpponentReady?.(message);
      return;
    }
    if (message.type === "room_settings") {
      this.handlers.onSettings?.(message.settings || {});
      return;
    }
    if (message.type === "start") {
      this.handlers.onStart?.(message);
      return;
    }
    if (message.type === "input") {
      this.handlers.onInput?.(message.input, message.player);
      return;
    }
    if (message.type === "snapshot") {
      this.handlers.onSnapshot?.(message.snapshot);
      return;
    }
    if (message.type === "opponent_left" || message.type === "room_closed") {
      this.opponent = null;
      this.handlers.onOpponentLeft?.(message);
      return;
    }
    if (message.type === "error") {
      this.handlers.onError?.(message.message || "联机发生错误");
    }
  }

  send(payload) {
    if (!this.connected) {
      throw new Error("尚未连接房间服务");
    }
    this.socket.send(JSON.stringify(payload));
  }

  createRoom(player, settings = {}) {
    this.send({ type: "create", player, settings });
  }

  joinRoom(code, player) {
    this.send({ type: "join", code: String(code).trim(), player });
  }

  ready(player) {
    this.send({ type: "ready", player });
  }

  updateSettings(settings) {
    this.send({ type: "settings", settings });
  }

  sendInput(input) {
    if (!this.roomCode || this.playerIndex < 0) return;
    this.send({ type: "input", input });
  }

  sendSnapshot(snapshot) {
    if (!this.roomCode || this.playerIndex !== 0) return;
    this.send({ type: "snapshot", snapshot });
  }

  leaveRoom() {
    if (this.connected && this.roomCode) {
      this.send({ type: "leave" });
    }
    this.roomCode = "";
    this.playerIndex = -1;
    this.opponent = null;
  }

  disconnect() {
    this.closedByUser = true;
    window.clearTimeout(this.reconnectTimer);
    if (this.socket) {
      this.socket.close();
    }
    this.socket = null;
    this.roomCode = "";
    this.playerIndex = -1;
    this.opponent = null;
    this.readyState = "idle";
  }
}
