import {
  BOSSES,
  CHARACTERS,
  CHARACTER_SLOTS,
  DEFAULT_PROGRESS,
  STAGE_CONFIG,
  getBoss,
  getCharacter
} from "./characters.js?v=1.0.9";
import { GameEngine } from "./engine.js?v=1.0.9";
import { drawBackdrop, drawPortrait, drawStudent } from "./sprites.js?v=1.0.9";
import { RoomClient } from "./network.js?v=1.0.9";

const STORAGE = {
  selected: "class-break-clash:selected",
  progress: "class-break-clash:progress",
  settings: "class-break-clash:settings",
  tutorialSeen: "class-break-clash:tutorial-seen"
};
const GAME_VERSION = "1.0.9";

const DEFAULT_SETTINGS = {
  sound: true,
  music: true
};

function readStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Local storage can be unavailable in private browsing.
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function shuffle(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.context = null;
    this.lastSoundAt = new Map();
    this.musicTimer = 0;
    this.musicStep = 0;
  }

  ensure() {
    if (!this.settings.sound && !this.settings.music) return null;
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      this.context = new AudioContext();
    }
    if (this.context.state === "suspended") {
      this.context.resume().catch(() => {});
    }
    return this.context;
  }

  tone(frequency, duration, type = "square", volume = 0.045, slide = 0) {
    if (!this.settings.sound) return;
    const context = this.ensure();
    if (!context) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slide) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  play(name) {
    const throttle = {
      hit: 44,
      heavyHit: 70,
      block: 60,
      jump: 60
    }[name] || 0;
    const now = performance.now();
    if (now - (this.lastSoundAt.get(name) || 0) < throttle) return;
    this.lastSoundAt.set(name, now);

    const sounds = {
      click: () => this.tone(660, 0.045, "square", 0.025, -100),
      select: () => this.tone(350, 0.08, "square", 0.03, 220),
      light: () => this.tone(210, 0.04, "square", 0.025, 80),
      heavy: () => this.tone(130, 0.08, "sawtooth", 0.04, -40),
      special: () => {
        this.tone(210, 0.1, "square", 0.03, 200);
        window.setTimeout(() => this.tone(430, 0.12, "square", 0.025, 180), 70);
      },
      hit: () => {
        this.tone(105, 0.045, "square", 0.05, -30);
        this.tone(310, 0.025, "sawtooth", 0.022, -80);
      },
      heavyHit: () => {
        this.tone(78, 0.11, "sawtooth", 0.065, -20);
        this.tone(190, 0.06, "square", 0.035, -50);
      },
      block: () => this.tone(770, 0.035, "square", 0.026, -220),
      break: () => {
        this.tone(520, 0.1, "square", 0.035, -380);
        this.tone(160, 0.13, "sawtooth", 0.035, -80);
      },
      jump: () => this.tone(310, 0.06, "square", 0.025, 210),
      dash: () => this.tone(170, 0.12, "sawtooth", 0.035, 270),
      wave: () => this.tone(250, 0.16, "sine", 0.03, 190),
      win: () => {
        [0, 100, 200, 340].forEach((delay, index) => {
          window.setTimeout(() => this.tone([392, 523, 659, 784][index], 0.18, "square", 0.035), delay);
        });
      },
      lose: () => {
        [0, 120, 270].forEach((delay, index) => {
          window.setTimeout(() => this.tone([330, 262, 196][index], 0.2, "triangle", 0.035), delay);
        });
      }
    };
    sounds[name]?.();
  }

  startMusic() {
    if (!this.settings.music) return;
    this.ensure();
    window.clearInterval(this.musicTimer);
    const notes = [196, 247, 294, 247, 220, 262, 330, 262];
    this.musicTimer = window.setInterval(() => {
      if (!this.settings.music || document.hidden) return;
      const context = this.ensure();
      if (!context) return;
      const note = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      const now = context.currentTime;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.value = note / 2;
      gain.gain.setValueAtTime(0.009, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.3);
    }, 310);
  }

  stopMusic() {
    window.clearInterval(this.musicTimer);
    this.musicTimer = 0;
  }
}

class Controls {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this.touchHeldByPlayer = [new Set(), new Set()];
    this.touchPressedByPlayer = [new Set(), new Set()];
    this.touchPointerReleases = new Map();
    this.onPause = null;
    this.players = [
      {
        KeyA: "left",
        KeyD: "right",
        KeyW: "jump",
        KeyS: "block",
        KeyJ: "light",
        KeyK: "heavy",
        KeyL: "special"
      },
      {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "jump",
        ArrowDown: "block",
        Comma: "light",
        Period: "heavy",
        Slash: "special"
      }
    ];
    this.bindKeyboard();
    this.bindTouch();
    this.bindJoystick();
    this.bindGlobalTouchRelease();
  }

  get touchHeld() {
    return this.touchHeldByPlayer[0];
  }

  get touchPressed() {
    return this.touchPressedByPlayer[0];
  }

  isTypingTarget(target) {
    return target instanceof HTMLElement &&
      (target.matches("input, textarea, select") || target.isContentEditable);
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      if (this.isTypingTarget(event.target)) return;
      const inGame = document.body.classList.contains("in-game");
      if (inGame && (event.code === "Escape" || event.code === "KeyP")) {
        event.preventDefault();
        if (!event.repeat) this.onPause?.();
        return;
      }
      const gameCodes = new Set([
        ...Object.keys(this.players[0]),
        ...Object.keys(this.players[1])
      ]);
      if (inGame && gameCodes.has(event.code)) {
        event.preventDefault();
        if (!this.held.has(event.code)) {
          this.pressed.add(event.code);
        }
        this.held.add(event.code);
      }
    });

    window.addEventListener("keyup", (event) => {
      this.held.delete(event.code);
    });

    window.addEventListener("blur", () => {
      this.held.clear();
      this.clearTouchInputs();
    });
  }

  clearTouchInputs() {
    this.touchPointerReleases.clear();
    this.touchHeldByPlayer.forEach((actions) => actions.clear());
    document.querySelectorAll("[data-touch].pressed").forEach((button) => {
      button.classList.remove("pressed");
    });
    document.querySelectorAll("[data-joystick]").forEach((stick) => {
      stick.classList.remove(
        "active",
        "direction-left",
        "direction-right",
        "direction-up",
        "direction-down"
      );
      const knob = stick.querySelector("[data-joystick-knob]");
      if (knob) knob.style.transform = "translate(0, 0)";
    });
  }

  bindGlobalTouchRelease() {
    const releasePointer = (event) => {
      const release = this.touchPointerReleases.get(event.pointerId);
      if (!release) return;
      event.preventDefault();
      release(event);
    };
    window.addEventListener("pointerup", releasePointer, { capture: true, passive: false });
    window.addEventListener("pointercancel", releasePointer, { capture: true, passive: false });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.clearTouchInputs();
    });
  }

  bindTouch() {
    document.querySelectorAll("[data-touch]").forEach((button) => {
      const action = button.dataset.touch;
      const player = Number(button.dataset.touchPlayer || 0);
      const held = this.touchHeldByPlayer[player];
      const pressed = this.touchPressedByPlayer[player];
      const press = (event) => {
        event.preventDefault();
        if (!held.has(action)) {
          pressed.add(action);
        }
        held.add(action);
        button.classList.add("pressed");
        this.touchPointerReleases.set(event.pointerId, release);
        try {
          button.setPointerCapture?.(event.pointerId);
        } catch {
          // Synthetic test events do not own a browser pointer capture.
        }
      };
      const release = (event) => {
        event?.preventDefault();
        if (event && this.touchPointerReleases.get(event.pointerId) === release) {
          this.touchPointerReleases.delete(event.pointerId);
        }
        held.delete(action);
        button.classList.remove("pressed");
      };
      button.addEventListener("pointerdown", press);
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
      button.addEventListener("pointerleave", (event) => {
        if (event.buttons === 0) release(event);
      });
      button.addEventListener("contextmenu", (event) => event.preventDefault());
    });
  }

  bindJoystick() {
    document.querySelectorAll("[data-joystick]").forEach((stick) => {
      const knob = stick.querySelector("[data-joystick-knob]");
      if (!knob) return;
      const player = Number(stick.dataset.player || 0);
      const held = this.touchHeldByPlayer[player];
      const pressed = this.touchPressedByPlayer[player];
      let pointerId = null;
      const joystickActions = ["left", "right", "jump", "block"];

      const updateStick = (event) => {
        if (pointerId !== null && event.pointerId !== pointerId) return;
        const rect = stick.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const maxDistance = rect.width * 0.31;
        let dx = event.clientX - centerX;
        let dy = event.clientY - centerY;
        const distance = Math.hypot(dx, dy);
        if (distance > maxDistance) {
          dx = (dx / distance) * maxDistance;
          dy = (dy / distance) * maxDistance;
        }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;

        const wasJumping = held.has("jump");
        const wasBlocking = held.has("block");
        for (const action of joystickActions) held.delete(action);
        if (dx < -12) held.add("left");
        if (dx > 12) held.add("right");
        if (dy < -maxDistance * 0.48) {
          held.add("jump");
          if (!wasJumping) pressed.add("jump");
        }
        if (dy > maxDistance * 0.48) {
          held.add("block");
          if (!wasBlocking) pressed.add("block");
        }
        stick.classList.toggle("direction-left", dx < -12);
        stick.classList.toggle("direction-right", dx > 12);
        stick.classList.toggle("direction-up", dy < -maxDistance * 0.48);
        stick.classList.toggle("direction-down", dy > maxDistance * 0.48);
        stick.classList.toggle(
          "active",
          held.has("left") || held.has("right") || held.has("jump") || held.has("block")
        );
      };

      const releaseStick = (event) => {
        if (pointerId !== null && event.pointerId !== pointerId) return;
        event?.preventDefault();
        if (event && this.touchPointerReleases.get(event.pointerId) === releaseStick) {
          this.touchPointerReleases.delete(event.pointerId);
        }
        pointerId = null;
        for (const action of joystickActions) held.delete(action);
        knob.style.transform = "translate(0, 0)";
        stick.classList.remove(
          "active",
          "direction-left",
          "direction-right",
          "direction-up",
          "direction-down"
        );
      };

      stick.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        pointerId = event.pointerId;
        this.touchPointerReleases.set(pointerId, releaseStick);
        try {
          stick.setPointerCapture?.(pointerId);
        } catch {
          // Synthetic test events do not own a browser pointer capture.
        }
        updateStick(event);
      });
      stick.addEventListener("pointermove", (event) => {
        if (pointerId === null) return;
        event.preventDefault();
        updateStick(event);
      });
      stick.addEventListener("pointerup", releaseStick);
      stick.addEventListener("pointercancel", releaseStick);
      stick.addEventListener("lostpointercapture", releaseStick);
      stick.addEventListener("contextmenu", (event) => event.preventDefault());
    });
  }

  getPlayer(index) {
    const result = {
      left: false,
      right: false,
      jump: false,
      block: false,
      light: false,
      heavy: false,
      special: false,
      jumpPressed: false,
      lightPressed: false,
      heavyPressed: false,
      specialPressed: false
    };
    const mapping = this.players[index];
    for (const [code, action] of Object.entries(mapping)) {
      if (this.held.has(code)) result[action] = true;
      if (this.pressed.has(code)) result[`${action}Pressed`] = true;
    }
    const touchHeld = this.touchHeldByPlayer[index] || new Set();
    const touchPressed = this.touchPressedByPlayer[index] || new Set();
    for (const action of touchHeld) result[action] = true;
    for (const action of touchPressed) result[`${action}Pressed`] = true;
    return result;
  }

  endFrame() {
    this.pressed.clear();
    this.touchPressedByPlayer.forEach((actions) => actions.clear());
  }
}

const dom = {
  screens: [...document.querySelectorAll(".screen")],
  characterGrid: document.querySelector("#character-grid"),
  characterTemplate: document.querySelector("#character-card-template"),
  modalRoot: document.querySelector("#modal-root"),
  toast: document.querySelector("#toast")
};

const selectedCharacterId = readStorage(STORAGE.selected, CHARACTERS[0]?.id || null);
const storedProgress = readStorage(STORAGE.progress, DEFAULT_PROGRESS);
const settings = { ...DEFAULT_SETTINGS, ...readStorage(STORAGE.settings, {}) };

const app = {
  screen: "title",
  flow: "versus",
  selectedCharacter: getCharacter(selectedCharacterId) || CHARACTERS[0] || null,
  designSlot: 1,
  aiDifficulty: "normal",
  aiOpponentId: null,
  progress: {
    completed: Array.isArray(storedProgress.completed)
      ? storedProgress.completed.filter((id) => BOSSES.some((boss) => boss.id === id))
      : [],
    bestTimes: storedProgress.bestTimes || {}
  },
  game: null,
  battleContext: null,
  online: {
    code: "",
    playerIndex: -1,
    opponent: null,
    ready: false,
    connected: false,
    matchTime: 90
  },
  settings
};

const audio = new AudioManager(settings);
const controls = new Controls();
const previewCanvases = new Map();
let toastTimer = 0;
let previewClock = 0;
let modalType = "";
let modalOnClose = null;

function inputFromSocket(raw) {
  return {
    left: Boolean(raw?.left),
    right: Boolean(raw?.right),
    jump: Boolean(raw?.jump),
    block: Boolean(raw?.block),
    light: Boolean(raw?.light),
    heavy: Boolean(raw?.heavy),
    special: Boolean(raw?.special),
    jumpPressed: Boolean(raw?.jumpPressed),
    lightPressed: Boolean(raw?.lightPressed),
    heavyPressed: Boolean(raw?.heavyPressed),
    specialPressed: Boolean(raw?.specialPressed)
  };
}

const room = new RoomClient({
  onStatus(status) {
    app.online.connected = status === "online";
    const statusElement = document.querySelector("#online-status");
    statusElement.classList.remove("offline", "online", "error");
    statusElement.classList.add(status === "online" ? "online" : status === "error" ? "error" : "offline");
    statusElement.innerHTML = `<span></span>${status === "online" ? "已连接" : status === "connecting" ? "连接中" : status === "error" ? "连接失败" : "未连接"}`;
    updateOnlineButtons();
  },
  onRoom(message) {
    app.online.code = message.code;
    app.online.playerIndex = message.player;
    app.online.opponent = message.opponent || null;
    app.online.ready = false;
    app.online.matchTime = Number(message.settings?.matchTime) || 90;
    document.querySelector("#active-room-code").textContent = message.code;
    document.querySelector("#lobby-role").textContent = message.player === 0 ? "房主 / PLAYER 1" : "挑战者 / PLAYER 2";
    document.querySelector("#btn-ready").disabled = !app.online.opponent;
    document.querySelector("#btn-ready").textContent = "准备开打";
    updateRoomTimeControls();
    const readyMessage = app.online.opponent
      ? "对手已加入，双方准备后自动开战。"
      : "房间已创建。把四位房间号发给朋友。";
    setOnlineMessage(readyMessage, "success");
  },
  onOpponent(opponent) {
    app.online.opponent = opponent;
    document.querySelector("#btn-ready").disabled = false;
    setOnlineMessage(`${opponent?.name || "对手"} 已加入房间，可以准备开打。`, "success");
  },
  onOpponentReady() {
    setOnlineMessage("对手已准备，等房主也准备后自动开始。", "success");
  },
  onSettings(settings) {
    app.online.matchTime = Number(settings.matchTime) || 90;
    updateRoomTimeControls();
    setOnlineMessage(`房主已把回合时间设置为 ${app.online.matchTime} 秒。`, "success");
  },
  onStart(message) {
    app.online.ready = false;
    const readyButton = document.querySelector("#btn-ready");
    readyButton.textContent = "准备开打";
    readyButton.disabled = !app.online.opponent;
    const players = message.players || [];
    if (players.length < 2) {
      setOnlineMessage("房间玩家信息不完整，请重新创建房间。", "error");
      return;
    }
    closeModal();
    startOnlineBattle(players, message);
  },
  onInput(raw) {
    if (app.game) {
      app.game.remoteInput = inputFromSocket(raw);
    }
  },
  onSnapshot(snapshot) {
    if (app.game) {
      app.game.snapshotBuffer = snapshot;
    }
  },
  onError(message) {
    setOnlineMessage(message || "联机发生错误", "error");
    showToast(message || "联机发生错误");
  },
  onOpponentLeft() {
    showToast("对手离开了房间");
    if (app.game && app.battleContext?.type === "online") {
      app.game.stop();
      leaveBattleUI();
      showScreen("online");
    }
    document.querySelector("#btn-ready").disabled = true;
  }
});

function setOnlineMessage(text, type = "") {
  const element = document.querySelector("#online-message");
  element.textContent = text;
  element.classList.remove("error", "success");
  if (type) element.classList.add(type);
}

function updateOnlineButtons() {
  const canConnect = room.available;
  const connected = room.connected;
  document.querySelector("#btn-create-room").disabled = !canConnect || !connected;
  document.querySelector("#btn-join-room").disabled = !canConnect || !connected;
  const note = document.querySelector(".server-note");
  if (!canConnect) {
    note.textContent = "当前为纯静态托管：单机闯关、训练营和 AI 对战可用，联机需要另外部署 server.py。";
  } else {
    note.innerHTML = '联机版使用 <code>server.py</code> 建立房间。双击运行服务后，用同一局域网地址让朋友加入。';
  }
}

function updateRoomTimeControls() {
  const canEdit = room.connected && room.roomCode && app.online.playerIndex === 0;
  document.querySelectorAll("[data-match-time]").forEach((button) => {
    const seconds = Number(button.dataset.matchTime);
    button.disabled = !canEdit;
    button.classList.toggle("active", seconds === app.online.matchTime);
  });
  const owner = document.querySelector("#room-time-owner");
  if (!room.roomCode) {
    owner.textContent = "创建房间后由房主设置";
  } else if (canEdit) {
    owner.textContent = "你是房主，可调整并同步给对手";
  } else {
    owner.textContent = "由房主设置";
  }
}

function showScreen(name) {
  const target = document.querySelector(`#screen-${name}`);
  if (!target) return;
  for (const screen of dom.screens) {
    screen.classList.toggle("active", screen === target);
  }
  app.screen = name;
  document.body.classList.toggle("in-game", name === "game");
  if (name === "boss-map") updateMap();
  if (name === "characters") updateCharacterScreen();
  if (name === "play-menu") updatePlayMenu();
  if (name === "online") {
    ensureOnlineConnection();
    updateOnlinePreview();
    updateRoomTimeControls();
    updateOnlineButtons();
  }
  if (name !== "game" && app.game && name !== "game") {
    // The battle engine is stopped explicitly when leaving a battle.
  }
  audio.play("click");
}

function showToast(message) {
  window.clearTimeout(toastTimer);
  dom.toast.textContent = message;
  dom.toast.classList.add("show");
  toastTimer = window.setTimeout(() => dom.toast.classList.remove("show"), 2300);
}

function tryFullscreen() {
  if (!matchMedia("(pointer: coarse)").matches) return;
  if (document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen()
      .then(() => screen.orientation?.lock?.("landscape"))
      .catch(() => {});
  }
}

function openModal({ kicker = "PAUSE", title, body, actions = [], closeable = true, type = "" }) {
  modalType = type;
  dom.modalRoot.innerHTML = "";
  const card = document.createElement("section");
  card.className = "modal-card";

  const kickerNode = document.createElement("p");
  kickerNode.className = "modal-kicker";
  kickerNode.textContent = kicker;

  const titleNode = document.createElement("h2");
  titleNode.textContent = title;

  card.append(kickerNode, titleNode);
  if (body instanceof Node) {
    card.append(body);
  } else if (body) {
    const bodyNode = document.createElement("div");
    bodyNode.innerHTML = body;
    card.append(bodyNode);
  }

  if (closeable) {
    const close = document.createElement("button");
    close.className = "modal-close";
    close.type = "button";
    close.textContent = "×";
    close.addEventListener("click", closeModal);
    card.appendChild(close);
  }

  if (actions.length) {
    const actionRow = document.createElement("div");
    actionRow.className = "modal-actions";
    for (const action of actions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `pixel-button${action.primary ? " primary" : ""}`;
      button.textContent = action.label;
      button.addEventListener("click", () => {
        audio.play("click");
        action.onClick?.();
      });
      actionRow.appendChild(button);
    }
    card.appendChild(actionRow);
  }

  dom.modalRoot.appendChild(card);
  dom.modalRoot.classList.add("open");
  dom.modalRoot.dataset.closeable = closeable ? "true" : "false";
}

function closeModal({ silent = false } = {}) {
  if (!dom.modalRoot.classList.contains("open")) return;
  dom.modalRoot.classList.remove("open");
  dom.modalRoot.innerHTML = "";
  const previousType = modalType;
  modalType = "";
  if (!silent) {
    if (previousType === "pause" && app.game?.paused) {
      app.game.togglePause(false);
    }
    modalOnClose?.();
  }
  modalOnClose = null;
}

dom.modalRoot.addEventListener("click", (event) => {
  if (event.target !== dom.modalRoot) return;
  if (dom.modalRoot.dataset.closeable !== "true") return;
  closeModal();
});

function showHelp() {
  openModal({
    kicker: "HOW TO PLAY",
    title: "课间格斗手册",
    type: "help",
    body: `
      <p>把对手血量打空，或时间结束时血更多的一方获胜。普通对战三局两胜；Boss 战只有一局。</p>
      <div class="help-grid">
        <div class="help-item"><b>A / D · ← / →</b>左右移动</div>
        <div class="help-item"><b>W / ↑</b>跳跃，空中可攻击一次</div>
        <div class="help-item"><b>S / ↓</b>按住防御，防御会消耗护盾</div>
        <div class="help-item"><b>J / ,</b>轻击：快、伤害低，可打掉飞行物</div>
        <div class="help-item"><b>K / .</b>重击：向前冲，破盾更多</div>
        <div class="help-item"><b>L / /</b>能量满时释放专属必杀</div>
      </div>
      <p>挨打、打中和挡招都会积攒能量。护盾被打破会短暂眩晕。连续命中会累积连击，但伤害会逐渐衰减。</p>
      <p><b>手机：</b>左下摇杆左右移动、向上推跳跃；右侧防御、轻击、重击和必杀。双人同屏时会显示左右两套独立摇杆和按钮。</p>
    `,
    actions: [{ label: "知道了", primary: true, onClick: closeModal }]
  });
}

function showTutorialWelcome() {
  openModal({
    kicker: "NEW STUDENT GUIDE",
    title: "先上节格斗课",
    type: "tutorial-welcome",
    closeable: false,
    body: `
      <p>不需要背复杂连招。新手训练会用 7 个小目标，从认识键位开始带你实际操作。</p>
      <div class="key-sheet">
        <div class="key-group">
          <b>电脑键盘</b>
          <span><kbd>A</kbd><kbd>D</kbd> 左右移动</span>
          <span><kbd>W</kbd> 跳跃</span>
          <span><kbd>S</kbd> 按住防御</span>
          <span><kbd>J</kbd> 轻击</span>
          <span><kbd>K</kbd> 重击</span>
          <span><kbd>L</kbd> 必杀</span>
        </div>
        <div class="key-group phone">
          <b>手机触控</b>
          <span><em>摇杆</em> 左右移动，向上推跳跃</span>
          <span><em>盾</em> 右侧按钮，按住防御</span>
          <span><em>轻</em> 轻击</span>
          <span><em>重</em> 重击</span>
          <span><em>必杀</em> 能量满后释放</span>
        </div>
      </div>
      <p><b>双人同屏 P2：</b>方向键移动/跳跃/防御，<b>,</b> 轻击、<b>.</b> 重击、<b>/</b> 必杀。</p>
      <p>教程第一关会要求你按一次 J 或“轻”来确认键位，之后每一步都有对应按键提示。</p>
    `,
    actions: [
      {
        label: "开始新手训练",
        primary: true,
        onClick: () => {
          writeStorage(STORAGE.tutorialSeen, true);
          startTutorial();
        }
      },
      {
        label: "我直接进校园",
        onClick: () => {
          writeStorage(STORAGE.tutorialSeen, true);
          closeModal();
        }
      }
    ]
  });
}

function showSettings() {
  const wrapper = document.createElement("div");
  const createSetting = (key, label, description) => {
    const row = document.createElement("div");
    row.className = "settings-row";
    const text = document.createElement("span");
    text.innerHTML = `${label}<br><small style="font-weight:500;color:#74798c">${description}</small>`;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = `toggle${app.settings[key] ? "" : " off"}`;
    toggle.textContent = app.settings[key] ? "开启" : "关闭";
    toggle.addEventListener("click", () => {
      app.settings[key] = !app.settings[key];
      toggle.classList.toggle("off", !app.settings[key]);
      toggle.textContent = app.settings[key] ? "开启" : "关闭";
      writeStorage(STORAGE.settings, app.settings);
      if (key === "music") {
        if (app.settings.music) audio.startMusic();
        else audio.stopMusic();
      }
      if (app.settings.sound) audio.play("select");
    });
    row.append(text, toggle);
    wrapper.appendChild(row);
  };
  createSetting("sound", "战斗音效", "攻击、命中与破防提示");
  createSetting("music", "8-bit 背景音乐", "低音量循环旋律");
  const tools = document.createElement("div");
  tools.className = "settings-tools";
  const fullscreen = document.createElement("button");
  fullscreen.type = "button";
  fullscreen.className = "pixel-button";
  fullscreen.textContent = document.fullscreenElement ? "退出全屏" : "进入全屏";
  fullscreen.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      fullscreen.textContent = document.fullscreenElement ? "退出全屏" : "进入全屏";
    } catch {
      showToast("当前浏览器不支持全屏");
    }
  });
  const reset = document.createElement("button");
  reset.type = "button";
  reset.className = "pixel-button";
  reset.textContent = "清除闯关进度";
  reset.addEventListener("click", () => {
    openModal({
      kicker: "RESET SAVE",
      title: "清除闯关进度？",
      body: "<p>会清除四关完成记录、最佳时间和新手教程状态。角色选择和声音设置不会删除。</p>",
      actions: [
        { label: "取消", onClick: showSettings },
        {
          label: "确认清除",
          primary: true,
          onClick: () => {
            app.progress = { completed: [], bestTimes: {} };
            writeStorage(STORAGE.progress, app.progress);
            localStorage.removeItem(STORAGE.tutorialSeen);
            updateMap();
            closeModal({ silent: true });
            showToast("闯关进度已清除");
          }
        }
      ]
    });
  });
  tools.append(fullscreen, reset);
  wrapper.appendChild(tools);
  const version = document.createElement("p");
  version.className = "settings-version";
  version.textContent = `2615谁做王？ · 正式版 v${GAME_VERSION}`;
  wrapper.appendChild(version);
  openModal({
    kicker: "OPTIONS",
    title: "声音设置",
    type: "settings",
    body: wrapper,
    actions: [{ label: "完成", primary: true, onClick: closeModal }]
  });
}

function populateCharacterCards() {
  dom.characterGrid.innerHTML = "";
  previewCanvases.clear();

  CHARACTERS.forEach((character, index) => {
    const fragment = dom.characterTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".character-card");
    const canvas = fragment.querySelector("canvas");
    card.dataset.characterId = character.id;
    card.classList.toggle("rainbow-card", character.cardStyle === "rainbow");
    card.classList.toggle("black-card", character.cardStyle === "black");
    card.classList.toggle("doodle-card", character.cardStyle === "doodle");
    card.style.setProperty("--character-color", character.color);
    card.setAttribute("aria-label", `${character.name}，${character.archetype}，${character.grade || ""}`);
    card.setAttribute("aria-selected", "false");
    fragment.querySelector(".character-index").textContent = character.cardCode;
    fragment.querySelector("strong").textContent = character.name;
    fragment.querySelector("small").textContent = `${character.archetype}${character.grade ? ` · ${character.grade}` : ""}`;
    card.addEventListener("click", () => selectCharacter(character.id));
    dom.characterGrid.appendChild(fragment);
    previewCanvases.set(character.id, canvas);
    drawPortrait(canvas.getContext("2d"), canvas.width, canvas.height, character, {
      time: index * 0.7
    });
  });

  CHARACTER_SLOTS.slice(CHARACTERS.length).forEach((slot, index) => {
    const fragment = dom.characterTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".character-card");
    const canvas = fragment.querySelector("canvas");
    card.dataset.slot = String(slot.number);
    card.classList.add("empty");
    card.style.setProperty("--character-color", "#d8cdb3");
    card.setAttribute("aria-label", `${slot.label}，等待角色设定`);
    card.setAttribute("aria-selected", "false");
    fragment.querySelector(".character-index").textContent = `SLOT 0${slot.number}`;
    fragment.querySelector("strong").textContent = slot.label;
    fragment.querySelector("small").textContent = "等待角色设定";
    card.addEventListener("click", () => selectCharacterSlot(slot.number));
    dom.characterGrid.appendChild(fragment);
    drawEmptyCharacterPreview(canvas.getContext("2d"), canvas.width, canvas.height, slot.number, CHARACTERS.length + index);
  });
}

function drawEmptyCharacterPreview(ctx, width, height, slotNumber, index = 0) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = ["#e8d9ba", "#cfdfe7", "#dfd4ea"][index % 3];
  ctx.fillRect(0, 0, width, height);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = "#18203a";
  for (let y = 13; y < height; y += 22) ctx.fillRect(0, y, width, 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#838797";
  ctx.fillRect(width / 2 - 24, height * 0.38, 48, 48);
  ctx.fillStyle = "#e8e2d3";
  ctx.fillRect(width / 2 - 15, height * 0.4, 30, 31);
  ctx.fillStyle = "#6f7383";
  ctx.font = "900 27px ui-monospace, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.fillText("?", width / 2, height * 0.38 + 34);
  ctx.fillStyle = "#5f6371";
  ctx.font = "900 10px ui-monospace, Menlo, monospace";
  ctx.fillText(`CHARACTER SLOT 0${slotNumber}`, width / 2, height - 15);
}

function selectCharacterSlot(number) {
  app.designSlot = number;
  app.selectedCharacter = null;
  audio.play("select");
  updateCharacterScreen();
}

function selectCharacter(id) {
  app.selectedCharacter = getCharacter(id);
  writeStorage(STORAGE.selected, id);
  audio.play("select");
  updateCharacterScreen();
  updatePlayMenu();
  updateMap();
  updateOnlinePreview();
}

function updateCharacterScreen() {
  const selected = app.selectedCharacter;
  const isRoster = app.flow === "roster";
  const isTraining = app.flow === "training";
  document.querySelector("#character-kicker").textContent = isRoster
    ? "STUDENT FILES"
    : isTraining
      ? "TRAINING CAMP"
      : "CHOOSE YOUR STUDENT";
  document.querySelector("#character-title").textContent = selected
    ? (isRoster ? "角色档案" : isTraining ? "选择训练角色" : "选择出战角色")
    : "设计你的三名角色";
  const confirmButton = document.querySelector("#btn-character-confirm");
  confirmButton.textContent = selected
    ? (isRoster ? "使用这名角色" : isTraining ? "进入训练场" : "就选 TA")
    : "等待角色设定";
  confirmButton.disabled = !selected;

  for (const card of dom.characterGrid.querySelectorAll(".character-card")) {
    const active = selected
      ? card.dataset.characterId === selected.id
      : Number(card.dataset.slot) === app.designSlot;
    card.classList.toggle("active", active);
    card.setAttribute("aria-selected", active ? "true" : "false");
  }

  const detailPanel = document.querySelector(".character-detail");
  detailPanel.classList.toggle("rainbow-detail", selected?.cardStyle === "rainbow");
  detailPanel.classList.toggle("black-detail", selected?.cardStyle === "black");
  detailPanel.classList.toggle("doodle-detail", selected?.cardStyle === "doodle");
  const preview = document.querySelector("#detail-preview");
  if (!selected) {
    detailPanel.style.setProperty("--character-color", "#d8cdb3");
    document.querySelector("#detail-name").textContent = `角色位 0${app.designSlot}`;
    document.querySelector("#detail-archetype").textContent = "等待设计";
    document.querySelector("#detail-quote").textContent = "这个位置会换成你设计的姓名、性格和校服造型。";
    document.querySelector("#detail-special-name").textContent = "由你决定战斗方式";
    document.querySelector("#detail-special-copy").textContent = "请提供定位、外观、轻击、重击、被动能力和专属必杀；我来实现成可玩的像素角色。";
    document.querySelector("#detail-special-input").textContent = "尚未配置";
    for (const stat of ["speed", "power", "stamina"]) {
      document.querySelector(`#stat-${stat}`).style.width = "0%";
    }
    drawEmptyCharacterPreview(preview.getContext("2d"), preview.width, preview.height, app.designSlot, app.designSlot - 1);
    return;
  }

  detailPanel.style.setProperty("--character-color", selected.color);
  document.querySelector("#detail-name").textContent = selected.name;
  document.querySelector("#detail-archetype").textContent = `${selected.archetype}${selected.grade ? ` · ${selected.grade}` : ""}`;
  document.querySelector("#detail-quote").textContent = selected.personality
    ? `性格：${selected.personality}　“${selected.quote}”`
    : selected.quote;
  document.querySelector("#detail-special-name").textContent = selected.specialName;
  document.querySelector("#detail-special-copy").textContent = `${selected.specialCopy} 被动：${selected.passive}`;
  document.querySelector("#detail-special-input").textContent = "L / 必杀按钮";
  document.querySelector("#stat-speed").style.width = `${selected.stats.speed * 20}%`;
  document.querySelector("#stat-power").style.width = `${selected.stats.power * 20}%`;
  document.querySelector("#stat-stamina").style.width = `${selected.stats.stamina * 20}%`;
  drawPortrait(preview.getContext("2d"), preview.width, preview.height, selected, { time: previewClock });
}

function updateMap() {
  const completed = new Set(app.progress.completed);
  document.querySelector("#boss-progress").textContent = `${completed.size} / ${BOSSES.length}`;
  BOSSES.forEach((boss, index) => {
    const node = document.querySelector(`.boss-node[data-stage="${boss.id}"]`);
    const unlocked = index === 0 || completed.has(BOSSES[index - 1].id) || completed.has(boss.id);
    node.classList.toggle("locked", !unlocked);
    node.classList.toggle("unlocked", unlocked);
    const button = node.querySelector(".fight-boss");
    button.disabled = !unlocked;
    button.textContent = completed.has(boss.id) ? "重打" : unlocked ? "开打" : "未解锁";
    if (completed.has(boss.id)) {
      node.dataset.cleared = "true";
    }
  });
  const mapCanvas = document.querySelector("#map-player-preview");
  document.querySelector("#map-player-name").textContent = app.selectedCharacter?.name || "角色待设计";
  if (app.selectedCharacter) {
    drawPortrait(mapCanvas.getContext("2d"), mapCanvas.width, mapCanvas.height, app.selectedCharacter, {
      time: previewClock,
      background: false
    });
  } else {
    drawEmptyCharacterPreview(mapCanvas.getContext("2d"), mapCanvas.width, mapCanvas.height, app.designSlot);
  }
}

function updatePlayMenu() {
  const name = app.selectedCharacter?.name || "尚未选择角色";
  document.querySelector("#play-player-name").textContent = name;
  const aiOpponent = resolveAIOpponent();
  document.querySelector("#ai-opponent-name").textContent = aiOpponent
    ? `${aiOpponent.name} · ${aiOpponent.archetype}`
    : "暂无可用角色";
  const preview = document.querySelector("#play-preview");
  if (app.selectedCharacter) {
    drawPortrait(preview.getContext("2d"), preview.width, preview.height, app.selectedCharacter, {
      time: previewClock,
      background: false
    });
  } else {
    drawEmptyCharacterPreview(preview.getContext("2d"), preview.width, preview.height, app.designSlot);
  }
  const hints = {
    ai: "单局 60 秒，三局两胜。能量满后按 L 或右下必杀键。",
    local: "P1 用 WASD + JKL；P2 用方向键 + , . /。",
    online: "创建房间后把四位房间号发给朋友。双方准备后自动开战。"
  };
  document.querySelector("#play-mode-hint").textContent = hints[app.flow === "online" ? "online" : "ai"];
  document.querySelectorAll("[data-ai]").forEach((button) => {
    button.classList.toggle("active", button.dataset.ai === app.aiDifficulty);
  });
}

function updateOnlinePreview() {
  const preview = document.querySelector("#online-preview");
  document.querySelector("#online-player-label").textContent = app.selectedCharacter?.name || "角色待设计";
  if (app.selectedCharacter) {
    drawPortrait(preview.getContext("2d"), preview.width, preview.height, app.selectedCharacter, {
      time: previewClock,
      background: false
    });
  } else {
    drawEmptyCharacterPreview(preview.getContext("2d"), preview.width, preview.height, app.designSlot);
  }
}

function beginCharacterFlow(flow) {
  app.flow = flow;
  showScreen("characters");
}

function confirmCharacter() {
  if (!app.selectedCharacter) {
    showToast("请先提供角色设定，制作完成后再出战");
    return;
  }
  if (app.flow === "roster") {
    showScreen("menu");
    return;
  }
  if (app.flow === "training") {
    startTrainingCamp();
    return;
  }
  if (app.flow === "boss") {
    showScreen("boss-map");
    return;
  }
  showScreen("play-menu");
}

function chooseOpponent(characterId) {
  return CHARACTERS.find((character) => character.id !== characterId) || null;
}

function launchBattle(config) {
  tryFullscreen();
  closeModal({ silent: true });
  document.querySelector("#touch-controls").classList.toggle(
    "local-pvp",
    config.engine.playType === "local"
  );
  document.body.classList.toggle(
    "local-pvp-active",
    config.engine.playType === "local"
  );
  const canvas = document.querySelector("#game-canvas");
  if (app.game) {
    app.game.stop();
    app.game = null;
  }
  app.battleContext = config;
  showScreen("game");
  app.game = new GameEngine(canvas, config.engine, controls, {
    onPauseChange(paused) {
      if (paused && modalType !== "pause") {
        openModal({
          kicker: "PAUSED",
          title: "课间暂停",
          type: "pause",
          body: "<p>喝口水再回来。离开当前对战不会扣除已通关进度。</p>",
          actions: [
            { label: "继续", primary: true, onClick: () => app.game?.togglePause(false) },
            {
              label: "重新开始",
              onClick: () => {
                closeModal({ silent: true });
                app.game?.restart();
              }
            },
            {
              label: "退出对战",
              onClick: () => {
                closeModal({ silent: true });
                quitBattle();
              }
            }
          ]
        });
      } else if (!paused && modalType === "pause") {
        closeModal({ silent: true });
      }
    },
    onSound(name) {
      audio.play(name);
    },
    onMatchEnd(result) {
      window.setTimeout(() => finishBattle(result), 250);
    },
    onTutorialStep(step) {
      audio.play(step.id === "complete" ? "win" : "select");
    },
    onNetworkInput(input) {
      room.sendInput(input);
    },
    onSnapshot(snapshot) {
      room.sendSnapshot(snapshot);
    }
  });
  app.game.start();
  if (matchMedia("(orientation: portrait)").matches) {
    showToast("手机建议横屏游玩");
  }
}

function startBossBattle(stageId) {
  if (!app.selectedCharacter) {
    showToast("角色尚未设计，暂时不能挑战 Boss");
    return;
  }
  const index = BOSSES.findIndex((boss) => boss.id === stageId);
  if (index < 0) return;
  const boss = BOSSES[index];
  const previous = BOSSES[index - 1];
  const unlocked = index === 0 || app.progress.completed.includes(previous.id) || app.progress.completed.includes(boss.id);
  if (!unlocked) {
    showToast("先通关上一间教室");
    return;
  }

  app.flow = "boss";
  const battleStageId = boss.stageId || boss.id;
  const bossHealthScale = { easy: 1.08, normal: 1.14, hard: 1.22 }[boss.aiDifficulty] || 1.12;
  const bossPlayerHealth = (boss.playerHealth || app.selectedCharacter.health + 15) +
    Math.max(0, app.selectedCharacter.health - 100);
  launchBattle({
    type: "boss",
    stageId: battleStageId,
    bossId: boss.id,
    engine: {
      mode: "boss",
      stageId: battleStageId,
      playType: "ai",
      difficulty: boss.aiDifficulty || "normal",
      bossPhaseTwo: boss.phaseTwo || null,
      players: [
        {
          character: app.selectedCharacter,
          isBoss: false,
          health: bossPlayerHealth
        },
        {
          character: boss,
          isBoss: true,
          health: Math.round(boss.health * bossHealthScale)
        }
      ]
    }
  });
}

function startTutorial() {
  if (!app.selectedCharacter) {
    showToast("请先提供三名角色设定，再开始实战教程");
    app.flow = "roster";
    showScreen("characters");
    return;
  }
  const trainingDummy = {
    id: "training-dummy",
    name: "训练木桩",
    archetype: "不会还手",
    color: "#9ea4b8",
    jacket: "#5a6075",
    accent: "#c7ccd8",
    skin: "#d9b08d",
    hair: "#6a5360",
    health: 999,
    speed: 0,
    jump: 0,
    damage: 0
  };
  writeStorage(STORAGE.tutorialSeen, true);
  app.flow = "tutorial";
  launchBattle({
    type: "tutorial",
    stageId: "tutorial",
    engine: {
      mode: "tutorial",
      tutorial: true,
      stageId: "tutorial",
      playType: "ai",
      difficulty: "easy",
      players: [
        { character: app.selectedCharacter, isBoss: false },
        { character: trainingDummy, isBoss: false, isTrainingDummy: true, health: 999 }
      ]
    }
  });
}

function startTrainingCamp() {
  if (!app.selectedCharacter) {
    showToast("请先完成至少一名角色");
    return;
  }
  const trainingDummy = {
    id: "training-dummy-camp",
    name: "训练木偶",
    archetype: "不会移动",
    color: "#a28b73",
    jacket: "#795d46",
    accent: "#f2ca6c",
    skin: "#dcc19a",
    hair: "#6b5240",
    health: 360,
    speed: 0,
    jump: 0,
    damage: 0
  };
  app.flow = "training";
  launchBattle({
    type: "training",
    stageId: "training",
    engine: {
      mode: "training",
      stageId: "training",
      playType: "training",
      difficulty: "easy",
      players: [
        { character: app.selectedCharacter, isBoss: false },
        {
          character: trainingDummy,
          isBoss: false,
          isTrainingDummy: true,
          health: trainingDummy.health
        }
      ]
    }
  });
}

function startAIBattle() {
  if (!app.selectedCharacter) {
    showToast("角色尚未设计，暂时不能开始对战");
    return;
  }
  const opponent = resolveAIOpponent();
  if (!opponent) {
    showToast("至少需要两名已完成角色才能挑战 AI");
    return;
  }
  const aiHealthScale = { easy: 1.05, normal: 1.14, hard: 1.25 }[app.aiDifficulty] || 1.14;
  launchBattle({
    type: "ai",
    stageId: "arena",
    engine: {
      mode: "versus",
      stageId: "arena",
      playType: "ai",
      difficulty: app.aiDifficulty,
      players: [
        { character: app.selectedCharacter, isBoss: false },
        {
          character: opponent,
          isBoss: false,
          health: Math.round(opponent.health * aiHealthScale)
        }
      ]
    }
  });
}

function resolveAIOpponent() {
  const selected = getCharacter(app.aiOpponentId);
  if (selected) return selected;
  const fallback = chooseOpponent(app.selectedCharacter?.id);
  app.aiOpponentId = fallback?.id || null;
  return fallback;
}

function showAIOpponentPicker() {
  if (!app.selectedCharacter) {
    showToast("角色尚未设计，暂时不能开始对战");
    return;
  }
  if (CHARACTERS.length < 2) {
    showToast("至少需要两名已完成角色才能挑战 AI");
    return;
  }

  const current = resolveAIOpponent();
  const options = CHARACTERS.map((character) => {
    return `
      <button
        class="ai-character-choice${character.id === current?.id ? " selected" : ""}"
        style="--character-color:${character.color}"
        type="button"
        data-ai-character="${character.id}"
      >
        <i aria-hidden="true"></i>
        <strong>${character.name}</strong>
        <small>${character.archetype} · ${character.grade}</small>
      </button>
    `;
  }).join("");

  const wrapper = document.createElement("div");
  wrapper.innerHTML = `
    <p>选择电脑接下来操控的角色，再按当前“${app.aiDifficulty === "easy" ? "轻松" : app.aiDifficulty === "hard" ? "卷王" : "认真"}”难度开战。</p>
    <div class="ai-picker-grid">${options}</div>
  `;
  wrapper.querySelectorAll("[data-ai-character]").forEach((button) => {
    button.addEventListener("click", () => {
      const opponent = getCharacter(button.dataset.aiCharacter);
      if (!opponent) return;
      app.aiOpponentId = opponent.id;
      closeModal({ silent: true });
      updatePlayMenu();
      startAIBattle();
    });
  });
  openModal({
    kicker: "CPU OPPONENT",
    title: "选择 AI 角色",
    type: "ai-picker",
    body: wrapper
  });
}

function showLocalOpponentPicker() {
  if (!app.selectedCharacter) {
    showToast("角色尚未设计，暂时不能开始双人对战");
    return;
  }
  if (CHARACTERS.length < 2) {
    showToast("至少需要两名已完成角色才能双人对战");
    return;
  }
  const options = CHARACTERS.map((character) => {
    return `<button class="pixel-button local-character-choice" type="button" data-character="${character.id}">${character.name} · ${character.archetype}</button>`;
  }).join("");
  const wrapper = document.createElement("div");
  wrapper.innerHTML = `<p>电脑 P2 使用方向键和逗号、句号、斜杠。手机双人同屏时，P2 使用右下方的独立摇杆和按钮。</p><div class="local-picker-grid">${options}</div>`;
  wrapper.querySelectorAll("[data-character]").forEach((button) => {
    button.addEventListener("click", () => {
      const opponent = getCharacter(button.dataset.character);
      closeModal({ silent: true });
      launchBattle({
        type: "local",
        stageId: "arena",
        engine: {
          mode: "versus",
          stageId: "arena",
          playType: "local",
          difficulty: "normal",
          players: [
            { character: app.selectedCharacter, isBoss: false },
            { character: opponent, isBoss: false }
          ]
        }
      });
    });
  });
  openModal({
    kicker: "PLAYER 2",
    title: "P2 选择角色",
    type: "local-picker",
    body: wrapper
  });
}

function startOnlineBattle(players, message) {
  const localIndex = room.playerIndex;
  const opponentIndex = 1 - localIndex;
  const localPlayer = players[localIndex] || {};
  const opponentPlayer = players[opponentIndex] || {};
  const localCharacter = getCharacter(localPlayer.characterId || app.selectedCharacter.id);
  const fallbackOpponent = chooseOpponent(app.selectedCharacter.id);
  const remoteCharacter = getCharacter(opponentPlayer.characterId || fallbackOpponent?.id);
  if (!localCharacter || !remoteCharacter) {
    setOnlineMessage("双方都需要选择已完成设计的角色。", "error");
    return;
  }
  app.selectedCharacter = localCharacter;
  launchBattle({
    type: "online",
    stageId: "arena",
    engine: {
      mode: "versus",
      stageId: "arena",
      playType: "online",
      onlineRole: localIndex === 0 ? "host" : "guest",
      localIndex,
      matchTime: Number(message?.settings?.matchTime) || app.online.matchTime || 90,
      difficulty: "normal",
      roomCode: room.roomCode,
      players: players.map((player, index) => ({
        character: index === 0 ? getCharacter(players[0]?.characterId || localCharacter.id) : getCharacter(players[1]?.characterId || remoteCharacter.id),
        isBoss: false
      }))
    }
  });
  showToast(message?.startedBy === "host" ? "房主已开局" : "对战开始");
}

function quitBattle() {
  if (app.game) {
    app.game.stop();
    app.game = null;
  }
  const type = app.battleContext?.type;
  app.battleContext = null;
  document.querySelector("#touch-controls").classList.remove("local-pvp");
  document.body.classList.remove("local-pvp-active");
  document.body.classList.remove("in-game");
  closeModal({ silent: true });
  if (type === "online") showScreen("online");
  else if (type === "boss") showScreen("boss-map");
  else if (type === "tutorial") showScreen("menu");
  else if (type === "training") showScreen("menu");
  else showScreen("play-menu");
}

function leaveBattleUI() {
  if (app.game) {
    app.game.stop();
    app.game = null;
  }
  app.battleContext = null;
  document.querySelector("#touch-controls").classList.remove("local-pvp");
  document.body.classList.remove("local-pvp-active");
  document.body.classList.remove("in-game");
  closeModal({ silent: true });
}

function formatTime(seconds) {
  const value = Math.max(0, seconds);
  const minutes = Math.floor(value / 60);
  const rest = Math.floor(value % 60);
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function finishBattle(result) {
  if (!app.battleContext) return;
  if (app.battleContext.type === "online") {
    const localIndex = app.game?.localIndex ?? room.playerIndex;
    if (localIndex === 1) {
      result = {
        ...result,
        win: result.winner === 1,
        draw: result.winner < 0,
        wins: [result.wins[1], result.wins[0]],
        playerCharacter: result.opponentCharacter,
        opponentCharacter: result.playerCharacter
      };
    } else {
      result = {
        ...result,
        win: result.winner === 0,
        draw: result.winner < 0
      };
    }
  }
  if (app.battleContext.type === "boss" && result.win) {
    const stageId = app.battleContext.bossId || app.battleContext.stageId;
    if (!app.progress.completed.includes(stageId)) {
      app.progress.completed.push(stageId);
    }
    const previousBest = app.progress.bestTimes[stageId];
    if (!previousBest || result.elapsed < previousBest) {
      app.progress.bestTimes[stageId] = result.elapsed;
    }
    writeStorage(STORAGE.progress, app.progress);
    updateMap();
    audio.play("win");
  } else {
    audio.play(result.win ? "win" : "lose");
  }

  const isBoss = app.battleContext.type === "boss";
  const isTutorial = app.battleContext.type === "tutorial";
  const lost = !result.win && !result.draw;
  const nextBoss = isBoss
    ? BOSSES[BOSSES.findIndex((boss) => boss.id === app.battleContext.bossId) + 1]
    : null;
  const completedRun = isBoss && result.win && !nextBoss;
  const title = isTutorial
    ? "训练完成！"
    : result.win
      ? (completedRun ? "全关制霸！" : isBoss ? "Boss 击破！" : "本场胜利")
      : result.draw
        ? "平局"
        : result.reason === "time"
          ? "本场落败"
          : "你被击倒了";
  const badge = isTutorial ? "PASS" : result.win ? "WIN" : result.draw ? "DRAW" : result.reason === "time" ? "LOSE" : "KO";
  const score = `${result.wins[0]} : ${result.wins[1]}`;
  const completedCount = app.progress.completed.length;
  const bestLabel = completedRun
    ? `<p class="completion-note"><b>四关全部完成。</b>你已经成为 2615 班的课间王者。</p>`
    : isBoss && result.win
      ? `<p>用时 ${formatTime(result.elapsed)} · 当前通关进度 ${completedCount} / ${BOSSES.length}</p>`
    : lost
      ? `<p class="death-tip"><b>角色已被击倒。</b>${result.roundSubtitle || "先按住 S / 盾观察对手起手，再用 J 轻击反击。"}</p>`
      : `<p>${isBoss ? "调整节奏，注意对方第二阶段的必杀。" : "按 J 轻击起手，再按 K 重击破盾更稳。"}</p>`;

  const actions = [];
  if (isTutorial) {
    actions.push({
      label: "挑战第一关",
      primary: true,
      onClick: () => {
        closeModal({ silent: true });
        leaveBattleUI();
        startBossBattle("math");
      }
    });
    actions.push({
      label: "返回主菜单",
      onClick: () => {
        closeModal({ silent: true });
        leaveBattleUI();
        showScreen("menu");
      }
    });
  } else if (app.battleContext.type === "online") {
    actions.push({
      label: "回到联机大厅",
      primary: true,
      onClick: () => {
        closeModal({ silent: true });
        leaveBattleUI();
        showScreen("online");
      }
    });
  } else {
    if (completedRun) {
      actions.push({
        label: "返回闯关地图",
        primary: true,
        onClick: () => {
          closeModal({ silent: true });
          leaveBattleUI();
          showScreen("boss-map");
        }
      });
    } else if (lost) {
      actions.push({
        label: "查看新手教程",
        primary: true,
        onClick: () => {
          closeModal({ silent: true });
          leaveBattleUI();
          startTutorial();
        }
      });
      actions.push({
        label: "立即重试",
        onClick: () => {
          closeModal({ silent: true });
          app.game?.restart();
        }
      });
    } else if (result.win && nextBoss) {
      actions.push({
        label: `挑战 ${nextBoss.title}`,
        primary: true,
        onClick: () => {
          closeModal({ silent: true });
          leaveBattleUI();
          startBossBattle(nextBoss.id);
        }
      });
    } else {
      actions.push({
        label: "再来一局",
        primary: true,
        onClick: () => {
          closeModal({ silent: true });
          app.game?.restart();
        }
      });
    }
    if (!completedRun) {
      actions.push({
        label: isBoss ? "返回地图" : "返回选择",
        onClick: () => {
          closeModal({ silent: true });
          leaveBattleUI();
          showScreen(isBoss ? "boss-map" : "play-menu");
        }
      });
    }
  }

  openModal({
    kicker: isTutorial ? "ROOKIE TRAINING" : isBoss ? (result.win ? "STAGE CLEAR" : "STAGE FAILED") : "MATCH RESULT",
    title,
    type: "result",
    closeable: false,
    body: isTutorial
      ? `
        <div class="result-badge">${badge}</div>
        <p><b>你已经掌握全部基础操作：</b>移动、跳跃、防御、轻击、重击和专属必杀。</p>
        <p class="death-tip">第一关 Boss 已调整为入门难度，角色血量更高、Boss 攻击更轻。紧张时先按住 S / 盾，观察后再反击。</p>
      `
      : `
        <div class="result-badge ${result.win ? "" : "loss"}">${badge}</div>
        <div class="result-score">
          <div><small>${result.playerCharacter.name}</small><strong>${result.wins[0]}</strong></div>
          <span>VS</span>
          <div><small>${result.opponentCharacter.name}</small><strong>${result.wins[1]}</strong></div>
        </div>
        <p>比分 ${score} · 用时 ${formatTime(result.elapsed)}${result.reason === "time" ? " · 时间到，按剩余血量判定" : ""}</p>
        ${bestLabel}
      `,
    actions
  });
}

async function ensureOnlineConnection() {
  if (!room.available) {
    app.online.connected = false;
    document.querySelector("#online-status").className = "online-status offline";
    document.querySelector("#online-status").innerHTML = "<span></span>静态模式";
    setOnlineMessage("GitHub Pages 只能托管前端。联机需要将 server.py 部署到支持 WebSocket 的服务器，并在 config.js 中填写 onlineWsUrl。", "error");
    updateOnlineButtons();
    return;
  }
  if (room.connected) return;
  setOnlineMessage("正在连接房间服务……");
  try {
    await room.connect();
    setOnlineMessage("房间服务已连接。可以创建房间或输入房间号加入。", "success");
  } catch (error) {
    setOnlineMessage(`${error.message}。先在本目录运行 python3 server.py。`, "error");
  }
}

async function createRoom() {
  if (!room.available) {
    await ensureOnlineConnection();
    return;
  }
  await ensureOnlineConnection();
  if (!room.connected) return;
  const name = document.querySelector("#player-name").value.trim() || "神秘同学";
  room.createRoom(
    { name, characterId: app.selectedCharacter.id },
    { matchTime: app.online.matchTime || 90 }
  );
  setOnlineMessage("正在创建房间……");
}

async function joinRoom() {
  if (!room.available) {
    await ensureOnlineConnection();
    return;
  }
  await ensureOnlineConnection();
  if (!room.connected) return;
  const code = document.querySelector("#room-code").value.trim();
  if (!/^\d{4}$/.test(code)) {
    setOnlineMessage("请输入四位数字房间号。", "error");
    return;
  }
  const name = document.querySelector("#player-name").value.trim() || "神秘同学";
  room.joinRoom(code, { name, characterId: app.selectedCharacter.id });
  setOnlineMessage("正在加入房间……");
}

function readyOnline() {
  if (!room.connected || !room.roomCode) {
    setOnlineMessage("请先创建或加入房间。", "error");
    return;
  }
  const name = document.querySelector("#player-name").value.trim() || "神秘同学";
  room.ready({ name, characterId: app.selectedCharacter.id });
  app.online.ready = true;
  const button = document.querySelector("#btn-ready");
  button.disabled = true;
  button.textContent = "已准备";
  setOnlineMessage("已准备，等待双方就绪。", "success");
}

function drawQuestionFighter(ctx, x, time) {
  const bob = Math.sin(time * 2.2 + x) * 2;
  ctx.fillStyle = "rgba(238, 221, 183, 0.22)";
  ctx.fillRect(x - 19, 142 + bob, 38, 42);
  ctx.fillRect(x - 25, 186 + bob, 50, 27);
  ctx.fillRect(x - 16, 211 + bob, 10, 8);
  ctx.fillRect(x + 6, 211 + bob, 10, 8);
  ctx.fillStyle = "rgba(255, 243, 201, 0.7)";
  ctx.font = "900 28px ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText("?", x, 173 + bob);
}

function drawTitle(time) {
  const canvas = document.querySelector("#title-canvas");
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const pulse = 0.5 + Math.sin(time * 1.7) * 0.5;

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const glow = ctx.createRadialGradient(385, 298, 40, 430, 330, 360);
  glow.addColorStop(0, `rgba(229, 82, 119, ${0.1 + pulse * 0.035})`);
  glow.addColorStop(0.54, "rgba(201, 52, 89, 0.045)");
  glow.addColorStop(1, "rgba(201, 52, 89, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.globalAlpha = 0.38;
  ctx.fillStyle = "#fffdf4";
  ctx.beginPath();
  ctx.moveTo(244, 0);
  ctx.lineTo(376, 0);
  ctx.lineTo(277, 520);
  ctx.lineTo(126, 520);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#b8244d";
  ctx.globalAlpha = 0.055;
  ctx.beginPath();
  ctx.moveTo(504, 0);
  ctx.lineTo(652, 0);
  ctx.lineTo(535, 520);
  ctx.lineTo(368, 520);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(58, 52, 61, 0.09)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 7; i += 1) {
    ctx.beginPath();
    ctx.moveTo(185 + i * 64, 520);
    ctx.lineTo(330 + i * 18, 430);
    ctx.stroke();
  }
  ctx.restore();

  for (let i = 0; i < 22; i += 1) {
    const depth = 0.48 + (i % 6) * 0.1;
    const px = (i * 83 + time * (12 + depth * 23)) % (canvas.width + 90) - 45;
    const py = (i * 41 + time * (22 + depth * 18)) % 490;
    const size = 2.8 + depth * 4.6;
    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));
    ctx.rotate(time * (0.35 + depth * 0.6) + i);
    ctx.globalAlpha = 0.18 + depth * 0.35;
    ctx.fillStyle = i % 4 === 0 ? "#ff9eb2" : i % 3 === 0 ? "#e15b7d" : "#aa274c";
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.72);
    ctx.bezierCurveTo(size * 0.88, -size * 0.35, size * 0.7, size * 0.5, 0, size * 0.75);
    ctx.bezierCurveTo(-size * 0.7, size * 0.5, -size * 0.88, -size * 0.35, 0, -size * 0.72);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = 0.12 + pulse * 0.06;
  ctx.strokeStyle = "#b3294f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(414, 318, 245 + pulse * 10, 88 + pulse * 4, -0.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function animateUI(timestamp) {
  const time = timestamp / 1000;
  if (document.querySelector("#screen-title").classList.contains("active")) {
    drawTitle(time);
  }
  if (time - previewClock > 0.09) {
    previewClock = time;
    if (document.querySelector("#screen-characters").classList.contains("active")) {
      const preview = document.querySelector("#detail-preview");
      if (app.selectedCharacter) {
        drawPortrait(preview.getContext("2d"), preview.width, preview.height, app.selectedCharacter, { time });
      } else {
        drawEmptyCharacterPreview(preview.getContext("2d"), preview.width, preview.height, app.designSlot, app.designSlot - 1);
      }
    }
    if (document.querySelector("#screen-play-menu").classList.contains("active")) {
      updatePlayMenu();
    }
    if (document.querySelector("#screen-online").classList.contains("active")) {
      updateOnlinePreview();
    }
  }
  requestAnimationFrame(animateUI);
}

document.querySelector("#btn-start").addEventListener("click", () => {
  audio.ensure();
  audio.startMusic();
  showScreen("menu");
  if (CHARACTERS.length > 0 && !readStorage(STORAGE.tutorialSeen, false)) {
    window.setTimeout(showTutorialWelcome, 180);
  }
});

document.querySelectorAll("[data-open]").forEach((button) => {
  button.addEventListener("click", () => {
    audio.play("click");
    if (button.dataset.open === "help") showHelp();
    if (button.dataset.open === "settings") showSettings();
  });
});

document.querySelectorAll("[data-tutorial]").forEach((button) => {
  button.addEventListener("click", () => {
    audio.play("click");
    startTutorial();
  });
});

document.querySelectorAll("[data-nav]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.nav === "play-menu") room.leaveRoom();
    showScreen(button.dataset.nav);
  });
});

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    beginCharacterFlow(button.dataset.mode);
  });
});

document.querySelector("[data-character-back]").addEventListener("click", () => showScreen("menu"));
document.querySelector("#btn-character-confirm").addEventListener("click", confirmCharacter);
document.querySelector("[data-vs-back]").addEventListener("click", () => showScreen("characters"));

document.querySelectorAll(".fight-boss").forEach((button) => {
  button.addEventListener("click", () => startBossBattle(button.dataset.stage));
});

document.querySelectorAll("[data-play]").forEach((button) => {
  button.addEventListener("click", () => {
    audio.play("click");
    const type = button.dataset.play;
    if (type === "ai") showAIOpponentPicker();
    if (type === "local") showLocalOpponentPicker();
    if (type === "online") {
      app.flow = "online";
      showScreen("online");
    }
  });
});

document.querySelector("#btn-pick-ai").addEventListener("click", showAIOpponentPicker);

document.querySelectorAll("[data-ai]").forEach((button) => {
  button.addEventListener("click", () => {
    app.aiDifficulty = button.dataset.ai;
    updatePlayMenu();
  });
});

document.querySelector("#btn-pause").addEventListener("click", () => {
  app.game?.togglePause();
});

document.querySelector("#btn-create-room").addEventListener("click", createRoom);
document.querySelector("#btn-join-room").addEventListener("click", joinRoom);
document.querySelector("#btn-ready").addEventListener("click", readyOnline);
document.querySelector("#room-code").addEventListener("keydown", (event) => {
  if (event.key === "Enter") joinRoom();
});
document.querySelectorAll("[data-match-time]").forEach((button) => {
  button.addEventListener("click", () => {
    if (app.online.playerIndex !== 0 || !room.roomCode || !room.connected) return;
    const matchTime = Number(button.dataset.matchTime);
    app.online.matchTime = matchTime;
    updateRoomTimeControls();
    room.updateSettings({ matchTime });
  });
});

controls.onPause = () => {
  if (app.screen === "game") app.game?.togglePause();
};

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

window.addEventListener("beforeunload", () => {
  room.leaveRoom();
  room.disconnect();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden && app.screen === "game" && app.game && !app.game.paused) {
    app.game.togglePause(true);
  }
});

if (new URLSearchParams(location.search).has("debug")) {
  window.__classBreak = {
    app,
    controls,
    characters: CHARACTERS,
    bosses: BOSSES,
    get game() {
      return app.game;
    }
  };
}

populateCharacterCards();
updateCharacterScreen();
updateMap();
updatePlayMenu();
updateOnlinePreview();
updateRoomTimeControls();
updateOnlineButtons();
requestAnimationFrame(animateUI);
