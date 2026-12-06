import { STAGE_CONFIG } from "./characters.js?v=1.1.2";
import { drawBackdrop, drawBoss, drawStudent } from "./sprites.js?v=1.1.2";

const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 360;
const GROUND_Y = 292;
const ARENA_LEFT = 34;
const ARENA_RIGHT = 606;
const GRAVITY = 1050;
const MAX_ENERGY = 100;
const MAX_GUARD = 100;
const JUMP_BUFFER_TIME = 0.13;
const ATTACK_BUFFER_TIME = 0.13;
const COYOTE_TIME = 0.085;
const GROUND_ACCELERATION = 1050;
const AIR_ACCELERATION = 780;
const GROUND_DECELERATION = 1800;
const AIR_DRAG = 95;
const POISON_COLORS = ["#ff76ad", "#ffd55f", "#63dfb0", "#63c9ff", "#b88cff"];
const TUTORIAL_STEPS = [
  {
    id: "keys",
    title: "先认识操作键",
    instruction: "左边控移动，右边管攻击；现在按 J 确认键位。",
    mobile: "手机按右下角“轻”确认",
    action: "按 J 确认",
    keyLabel: "J / 轻"
  },
  {
    id: "move",
    title: "靠近训练木桩",
    instruction: "按 A / D 移动，站在合适的攻击距离。",
    mobile: "手机向左或向右拖动摇杆",
    action: "向木桩走近",
    keyLabel: "A / D"
  },
  {
    id: "jump",
    title: "跳过障碍",
    instruction: "按 W 或 ↑ 跳起来，空中只能攻击一次。",
    mobile: "手机把摇杆向上推",
    action: "完成跳跃",
    keyLabel: "W / ↑"
  },
  {
    id: "guard",
    title: "按住防御",
    instruction: "按住 S 或 ↓ 防御。防御会消耗蓝色护盾。",
    mobile: "手机按住右下角“盾”",
    action: "按住防御",
    keyLabel: "S / 盾"
  },
  {
    id: "light",
    title: "轻击试探",
    instruction: "靠近后按 J 轻击。轻击很快，还能打掉飞行物。",
    mobile: "手机按右下角“轻”",
    action: "用轻击命中",
    keyLabel: "J / 轻"
  },
  {
    id: "heavy",
    title: "重击破防",
    instruction: "按 K 重击。重击更慢，但伤害和破盾能力更强。",
    mobile: "手机按右下角“重”",
    action: "用重击命中",
    keyLabel: "K / 重"
  },
  {
    id: "special",
    title: "释放必杀",
    instruction: "能量已满！按 L 释放你的角色必杀。",
    mobile: "手机按右下角“必杀”",
    action: "释放一次必杀",
    keyLabel: "L / 必杀"
  }
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const lerp = (from, to, amount) => from + (to - from) * amount;
const random = (min, max) => min + Math.random() * (max - min);
const moveTowards = (value, target, delta) => {
  if (value < target) return Math.min(value + delta, target);
  if (value > target) return Math.max(value - delta, target);
  return target;
};

function blankInput() {
  return {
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
}

function inputFrom(actions, pressedActions = []) {
  const input = blankInput();
  for (const action of actions) {
    if (action in input) input[action] = true;
  }
  for (const action of pressedActions) {
    if (action in input) input[`${action}Pressed`] = true;
  }
  return input;
}

class Fighter {
  constructor(config) {
    this.slot = config.slot;
    this.key = config.key;
    this.character = config.character;
    this.isBoss = Boolean(config.isBoss);
    this.isTrainingDummy = Boolean(config.isTrainingDummy);
    this.startX = config.x;
    this.startFacing = config.facing;
    this.maxHealth = config.health;
    this.maxEnergy = MAX_ENERGY;
    this.maxGuard = MAX_GUARD * (config.character.guardMultiplier || 1);
    this.ai = {
      think: random(0.05, 0.25),
      block: 0,
      move: 0,
      direction: 0,
      aggression: 0.5
    };
    this.resetRound();
  }

  resetRound() {
    this.x = this.startX;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = this.startFacing;
    this.health = this.maxHealth;
    this.ghostHealth = this.maxHealth;
    this.energy = 0;
    this.guard = this.maxGuard;
    this.state = "idle";
    this.stateTimer = 0;
    this.attack = null;
    this.hitstun = 0;
    this.invulnerable = 0;
    this.flash = 0;
    this.grounded = true;
    this.airAttackUsed = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.lastHitAt = -10;
    this.specialStep = 0;
    this.guardDrain = 0;
    this.stealthTimer = 0;
    this.charmTimer = 0;
    this.charmMaxTimer = 0;
    this.charmTarget = -1;
    this.counterTimer = 0;
    this.armorUsed = false;
    this.ridingMoto = false;
    this.motoTimer = 0;
    this.motoHitCooldown = 0;
    this.slowTimer = 0;
    this.slowMaxTimer = 0;
    this.slowFactor = 1;
    this.hasteTimer = 0;
    this.hasteMaxTimer = 0;
    this.hasteFactor = 1;
    this.rageTimer = 0;
    this.rageMaxTimer = 0;
    this.rageSpeedFactor = 1;
    this.rageDamageFactor = 1;
    this.poisonTimer = 0;
    this.poisonMaxTimer = 0;
    this.poisonParticleTimer = 0;
    this.poisonTick = 0;
    this.poisonDamage = 0;
    this.poisonInterval = 0.5;
    this.poisonSource = -1;
    this.freezeGauge = 0;
    this.freezeTimer = 0;
    this.freezeMaxTimer = 0;
    this.freezeImmunity = 0;
    this.freezeParticleTimer = 0;
    this.damageReductionTimer = 0;
    this.damageReduction = 0;
    this.wetStacks = 0;
    this.trainingRefillTimer = 0;
    this.hitFrom = null;
    this.jumpBuffer = 0;
    this.lightBuffer = 0;
    this.heavyBuffer = 0;
    this.specialBuffer = 0;
    this.coyoteTimer = COYOTE_TIME;
    this.landingTimer = 0;
    this.airTime = 0;
    this.local = false;
  }

  get healthRatio() {
    return clamp(this.health / this.maxHealth, 0, 1);
  }

  get height() {
    return this.isBoss ? 82 : 70;
  }

  get width() {
    return this.isBoss ? 38 : 28;
  }

  canAct() {
    return !["hurt", "stunned", "frozen", "ko"].includes(this.state);
  }

  isAttacking() {
    return ["light", "heavy", "special", "dash"].includes(this.state);
  }

  setIdle() {
    this.state = this.grounded ? "idle" : "jump";
    this.attack = null;
    this.stateTimer = 0;
    this.vx *= 0.4;
    this.ridingMoto = false;
    this.motoTimer = 0;
    this.motoHitCooldown = 0;
  }
}

export class GameEngine {
  constructor(canvas, config, controls, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ctx.imageSmoothingEnabled = false;
    this.config = config;
    this.controls = controls;
    this.callbacks = callbacks;
    this.bossPhaseTwo = config.bossPhaseTwo || null;
    this.bossPhaseTwoActive = false;
    this.initialOpponentCharacter = config.players?.[1]?.character || null;
    this.stage = STAGE_CONFIG[config.stageId] || STAGE_CONFIG.arena;
    this.backdropCanvas = document.createElement("canvas");
    this.backdropCanvas.width = VIEW_WIDTH;
    this.backdropCanvas.height = VIEW_HEIGHT;
    drawBackdrop(
      this.backdropCanvas.getContext("2d"),
      VIEW_WIDTH,
      VIEW_HEIGHT,
      this.stage,
      0
    );
    this.mode = config.mode || "versus";
    this.tutorial = Boolean(config.tutorial);
    this.playType = config.playType || "ai";
    this.difficulty = config.difficulty || "normal";
    this.onlineRole = config.onlineRole || null;
    this.localIndex = config.localIndex ?? 0;
    this.remoteInput = blankInput();
    this.lastNetworkInput = "";
    this.snapshotClock = 0;
    this.paused = false;
    this.stopped = false;
    this.phase = "intro";
    this.phaseTimer = this.tutorial ? 1.15 : 1.65;
    this.round = 1;
    this.wins = [0, 0];
    this.matchTime = Number(config.matchTime) || (this.mode === "boss" || this.tutorial ? 90 : 60);
    this.timer = this.matchTime;
    this.timeElapsed = 0;
    this.roundsToWin = this.mode === "boss" || this.tutorial ? 1 : 2;
    this.maxRounds = this.mode === "boss" || this.tutorial ? 1 : 5;
    this.result = null;
    this.resultSent = false;
    this.projectiles = [];
    this.explosions = [];
    this.roseField = null;
    this.doodleLeash = null;
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.hitStop = 0;
    this.slowMo = 0;
    this.now = 0;
    this.lastTime = 0;
    this.raf = 0;
    this.snapshotBuffer = null;
    this.lastSnapshotAt = performance.now();
    this.startedAt = performance.now();
    this.fighters = this.createFighters(config.players);
    if (this.mode === "training") {
      this.fighters[0].energy = MAX_ENERGY;
    }
    this.tutorialStep = 0;
    this.tutorialStepHealth = this.fighters[1].health;
    this.tutorialEndTimer = 0;
    this.tutorialSpecialStarted = false;
    this.roundSubtitle = "";
    this.bossPhaseTwoActive = false;
    this.announcer = "READY";
    this.boundFrame = this.frame.bind(this);
    this.draw();
  }

  createFighters(players) {
    return players.map((player, index) => new Fighter({
      slot: index,
      key: index === 0 ? "p1" : "p2",
      character: player.character,
      isBoss: player.isBoss,
      isTrainingDummy: player.isTrainingDummy,
      x: index === 0 ? 205 : 435,
      facing: index === 0 ? 1 : -1,
      health: player.health || player.character.health || 100
    }));
  }

  start() {
    this.startedAt = performance.now();
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.boundFrame);
  }

  stop() {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
  }

  restart() {
    this.stopped = false;
    this.phase = "intro";
    this.phaseTimer = 1.65;
    this.round = 1;
    this.wins = [0, 0];
    this.timer = this.matchTime;
    this.timeElapsed = 0;
    this.result = null;
    this.resultSent = false;
    this.projectiles.length = 0;
    this.explosions.length = 0;
    this.roseField = null;
    this.doodleLeash = null;
    this.particles.length = 0;
    this.floaters.length = 0;
    this.paused = false;
    this.tutorialStep = 0;
    this.tutorialEndTimer = 0;
    this.tutorialSpecialStarted = false;
    this.roundSubtitle = "";
    for (const fighter of this.fighters) {
      fighter.resetRound();
    }
    if (this.initialOpponentCharacter) {
      const opponent = this.fighters[1];
      opponent.character = this.initialOpponentCharacter;
      opponent.maxHealth = this.config.players[1].health || this.initialOpponentCharacter.health;
      opponent.maxGuard = MAX_GUARD * (this.initialOpponentCharacter.guardMultiplier || 1);
      opponent.resetRound();
    }
    this.stage = STAGE_CONFIG[this.config.stageId] || STAGE_CONFIG.arena;
    drawBackdrop(this.backdropCanvas.getContext("2d"), VIEW_WIDTH, VIEW_HEIGHT, this.stage, 0);
    if (this.mode === "training" && this.fighters[0]) {
      this.fighters[0].energy = MAX_ENERGY;
    }
    this.tutorialStepHealth = this.fighters[1].health;
    this.announcer = "READY";
    this.callbacks.onPauseChange?.(false);
    this.startedAt = performance.now();
    this.lastTime = performance.now();
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.boundFrame);
  }

  togglePause(force) {
    if (this.phase === "matchEnd") return;
    this.paused = typeof force === "boolean" ? force : !this.paused;
    this.callbacks.onPauseChange?.(this.paused);
    if (!this.paused) {
      this.lastTime = performance.now();
    }
  }

  frame(timestamp) {
    if (this.stopped) return;
    const dt = Math.min((timestamp - this.lastTime) / 1000, 1 / 20);
    this.lastTime = timestamp;
    this.now += dt;

    if (!this.paused) {
      if (this.playType === "online" && this.onlineRole === "guest") {
        this.updateGuest(dt);
      } else {
        this.update(dt);
      }
      if (
        this.playType === "online" &&
        this.onlineRole === "host"
      ) {
        this.snapshotClock += dt;
        if (this.snapshotClock >= 1 / 30) {
          this.snapshotClock = 0;
          this.callbacks.onSnapshot?.(this.createSnapshot());
        }
      }
    }
    this.draw();
    this.controls.endFrame();
    this.raf = requestAnimationFrame(this.boundFrame);
  }

  updateGuest(dt) {
    const localInput = this.controls.getPlayer(0);
    this.sendNetworkInput(localInput);
    this.phaseTimer = Math.max(0, this.phaseTimer - dt);
    if (this.snapshotBuffer) {
      this.applySnapshot(this.snapshotBuffer, dt);
      this.snapshotBuffer = null;
    }
    this.updateAmbient(dt);
  }

  update(dt) {
    this.updateAmbient(dt);
    if (this.mode === "training" && this.fighters[0]) {
      this.fighters[0].energy = MAX_ENERGY;
    }

    if (this.phase === "intro") {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = "ready";
        this.phaseTimer = 2.45;
        this.announcer = "READY";
      }
      return;
    }

    if (this.phase === "ready") {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = "fight";
        this.announcer = "FIGHT!";
        this.floaters.push({
          text: "开始！",
          x: VIEW_WIDTH / 2,
          y: 135,
          vy: -22,
          life: 0.8,
          maxLife: 0.8,
          color: "#ffe173",
          size: 22
        });
      }
      return;
    }

    if (this.phase === "bossPhase") {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.phase = "fight";
        this.fighters[0].invulnerable = 0.5;
        this.fighters[1].invulnerable = 0.8;
        this.addFloater(`${this.fighters[1].character.name} 入场！`, VIEW_WIDTH / 2, 154, "#ffe28a", 17);
      }
      return;
    }

    if (this.phase === "ko") {
      this.slowMo = Math.max(0, this.slowMo - dt);
      const timeScale = this.slowMo > 0 ? 0.45 : 1;
      this.phaseTimer -= dt * timeScale;
      for (const fighter of this.fighters) {
        this.applyPhysics(fighter, dt * timeScale);
      }
      if (this.phaseTimer <= 0) {
        if (this.result && !this.resultSent) {
          this.finishMatch();
        } else if (this.maxRounds > 0 && this.round >= this.maxRounds) {
          this.finishMatch();
        } else {
          this.round += 1;
          this.beginRound();
        }
      }
      return;
    }

    if (this.phase === "matchEnd") {
      this.updateParticles(dt);
      return;
    }

    if (this.phase !== "fight") return;

    this.timeElapsed += dt;
    if (this.mode !== "training") {
      this.timer = Math.max(0, this.timer - dt);
    }
    const scaledDt = this.hitStop > 0 ? dt * 0.14 : dt;
    this.hitStop = Math.max(0, this.hitStop - dt);

    for (let index = 0; index < this.fighters.length; index += 1) {
      const fighter = this.fighters[index];
      const opponent = this.fighters[1 - index];
      const wasSlowed = fighter.slowTimer > 0;
      const wasHasted = fighter.hasteTimer > 0;
      const wasRaging = fighter.rageTimer > 0;
      fighter.slowTimer = Math.max(0, fighter.slowTimer - scaledDt);
      fighter.hasteTimer = Math.max(0, fighter.hasteTimer - scaledDt);
      fighter.rageTimer = Math.max(0, fighter.rageTimer - scaledDt);
      const actorDt = scaledDt *
        (wasSlowed ? fighter.slowFactor || 0.48 : 1) *
        (wasHasted ? fighter.hasteFactor || 1.48 : 1) *
        (wasRaging ? fighter.rageSpeedFactor || 1.28 : 1);
      const input = this.getInputForFighter(index, fighter, opponent, actorDt);
      if (this.mode === "training" && index === 0) {
        fighter.energy = MAX_ENERGY;
      }
      this.updateFighter(fighter, opponent, input, actorDt);
    }

    this.updateDoodleLeash(scaledDt);
    this.separateFighters();
    this.updateProjectiles(scaledDt);
    this.updateExplosions(scaledDt);
    this.updateRoseField(scaledDt);
    if (this.tutorial) {
      this.updateTutorial(scaledDt);
    }

    if (this.timer <= 0 && this.phase === "fight") {
      const leftRatio = this.fighters[0].healthRatio;
      const rightRatio = this.fighters[1].healthRatio;
      const winner = leftRatio === rightRatio ? -1 : leftRatio > rightRatio ? 0 : 1;
      this.finishRound(winner, "time");
    }
  }

  getInputForFighter(index, fighter, opponent, dt) {
    if (this.playType === "training") {
      return index === 0 ? this.controls.getPlayer(0) : blankInput();
    }
    if (this.playType === "online") {
      if (index === this.localIndex) {
        const localInput = this.controls.getPlayer(0);
        this.sendNetworkInput(localInput);
        return localInput;
      }
      return this.remoteInput || blankInput();
    }
    if (this.playType === "local") {
      return this.controls.getPlayer(index);
    }
    if (this.tutorial && index === 1) {
      return blankInput();
    }
    if (index === 0) {
      return this.controls.getPlayer(0);
    }
    return this.getAIInput(fighter, opponent, dt);
  }

  sendNetworkInput(input) {
    const packed = [
      input.left ? 1 : 0,
      input.right ? 1 : 0,
      input.jump ? 1 : 0,
      input.block ? 1 : 0,
      input.lightPressed ? 1 : 0,
      input.heavyPressed ? 1 : 0,
      input.specialPressed ? 1 : 0
    ].join("");
    if (packed !== this.lastNetworkInput) {
      this.lastNetworkInput = packed;
      this.callbacks.onNetworkInput?.(input);
    }
  }

  getAIInput(fighter, opponent, dt) {
    const ai = fighter.ai;
    const input = blankInput();
    if (!fighter.canAct()) return input;

    const distance = Math.abs(fighter.x - opponent.x);
    const direction = opponent.x > fighter.x ? 1 : -1;
    const bossRank = this.mode === "boss" ? fighter.character.difficulty || 1 : 1;
    const difficulty = clamp(
      (this.mode === "boss"
        ? { easy: 0.66, normal: 0.86, hard: 0.99 }[this.difficulty]
        : { easy: 0.56, normal: 0.78, hard: 0.96 }[this.difficulty]) +
        (bossRank - 1) * 0.03,
      0.2,
      1
    );
    const baseReaction = clamp(
      { easy: 0.27, normal: 0.14, hard: 0.07 }[this.difficulty] - (bossRank - 1) * 0.009,
      0.045,
      0.36
    );
    const reaction = baseReaction + (opponent.stealthTimer > 0 ? 0.07 : 0);

    if (fighter.isAttacking()) {
      const attack = fighter.attack;
      if (
        attack &&
        attack.hit &&
        fighter.stateTimer >= (attack.cancelAt || attack.activeEnd)
      ) {
        const chainChance = this.mode === "boss" ? difficulty * 0.72 : difficulty * 0.54;
        if (fighter.energy >= MAX_ENERGY && Math.random() < chainChance * 0.28) {
          input.specialPressed = true;
          input.special = true;
        } else if (attack.kind === "light" && Math.random() < chainChance) {
          const followHeavy = Math.random() < 0.62;
          input[followHeavy ? "heavyPressed" : "lightPressed"] = true;
          input[followHeavy ? "heavy" : "light"] = true;
        }
      }
      return input;
    }

    if (opponent.stealthTimer > 0) {
      ai.think -= dt;
      if (ai.think <= 0) {
        ai.think = reaction * 0.72 + random(0.01, 0.08);
        if (Math.random() < 0.62) input.block = true;
        else if (Math.random() < 0.32) {
          const blindHeavy = Math.random() < 0.36;
          input[blindHeavy ? "heavyPressed" : "lightPressed"] = true;
          input[blindHeavy ? "heavy" : "light"] = true;
        }
      }
      return input;
    }

    ai.think -= dt;
    ai.block = Math.max(0, ai.block - dt);
    ai.move = Math.max(0, ai.move - dt);

    if (ai.block > 0) {
      input.block = true;
      if (distance > 90) input.right = direction > 0;
      if (distance > 90) input.left = direction < 0;
      return input;
    }

    const incoming = this.projectiles.find((projectile) => {
      if (projectile.owner === fighter.slot || projectile.kind === "paper") return false;
      return Math.sign(projectile.vx) === direction && Math.abs(projectile.x - fighter.x) < 120;
    });
    if (incoming && fighter.grounded) {
      const defenseRoll = Math.random() < difficulty * 1.4 * dt;
      if (defenseRoll) {
        if (Math.abs(incoming.x - fighter.x) < 78 && fighter.guard > 18) {
          input.block = true;
          ai.block = 0.12 + reaction * 0.5;
        } else {
          input.jumpPressed = true;
          input.jump = true;
        }
        return input;
      }
    }

    if (opponent.isAttacking() && distance < 88 && Math.random() < difficulty * 2.6 * dt) {
      ai.block = reaction * random(1, 2.1);
      input.block = true;
      return input;
    }

    if (
      opponent.isAttacking() &&
      !opponent.attack?.hit &&
      opponent.stateTimer >= (opponent.attack?.activeEnd || 0) &&
      distance < 108 &&
      Math.random() < difficulty * 0.12
    ) {
      input.heavyPressed = true;
      input.heavy = true;
      return input;
    }

    if (
      !opponent.grounded &&
      opponent.y < GROUND_Y - 25 &&
      distance < 105 &&
      fighter.grounded &&
      Math.random() < difficulty * 0.18
    ) {
      input.block = true;
      ai.block = 0.16 + reaction * 0.5;
      return input;
    }

    if (ai.think > 0) {
      if (ai.move > 0) {
        if (ai.direction < 0) input.left = true;
        if (ai.direction > 0) input.right = true;
      }
      return input;
    }

    ai.think = reaction + random(0.01, 0.085);
    ai.aggression = clamp(difficulty + 0.1 + random(-0.04, 0.06), 0.32, 1);

    const canSpecial = fighter.energy >= MAX_ENERGY;
    const specialChance = this.mode === "boss"
      ? clamp((fighter.character.specialChance ?? 0.36) + 0.2, 0.42, 0.72)
      : 0.68;
    if (canSpecial && Math.random() < specialChance) {
      input.specialPressed = true;
      input.special = true;
      return input;
    }

    if (
      ["hurt", "stunned"].includes(opponent.state) &&
      distance < 92 &&
      Math.random() < difficulty
    ) {
      if (distance < 67) {
        input.heavyPressed = true;
        input.heavy = true;
      } else {
        input.right = direction > 0;
        input.left = direction < 0;
      }
      return input;
    }

    if (this.mode === "boss" && fighter.isBoss) {
      const bossId = fighter.character.id;
      if ((bossId === "english" || bossId === "chinese") && distance > 145) {
        if (fighter.energy >= 64 && Math.random() < specialChance * 0.82) {
          input.specialPressed = true;
          input.special = true;
          return input;
        }
        ai.move = 0.32;
        ai.direction = -direction;
        input.left = direction > 0;
        input.right = direction < 0;
        return input;
      }
      if (
        (bossId === "math" || bossId === "director") &&
        distance < 128 &&
        Math.random() < difficulty * 0.64
      ) {
        input.heavyPressed = true;
        input.heavy = true;
        return input;
      }
    }

    if (distance > 77) {
      ai.move = random(0.12, 0.32);
      ai.direction = direction;
      if (Math.random() < ai.aggression * (0.3 + difficulty * 0.14) && distance < 132) {
        input.heavyPressed = true;
        input.heavy = true;
      } else {
        input.right = direction > 0;
        input.left = direction < 0;
      }
      return input;
    }

    if (distance < 48) {
      if (Math.random() < 0.18 + difficulty * 0.16 && fighter.grounded) {
        input.block = true;
        ai.block = random(0.1, 0.28);
        return input;
      }
      if (Math.random() < clamp(ai.aggression + 0.08, 0, 1)) {
        const heavyChance = this.difficulty === "hard"
          ? 0.55
          : 0.25 + difficulty * 0.28;
        const heavy = Math.random() < heavyChance;
        if (heavy) {
          input.heavyPressed = true;
          input.heavy = true;
        } else {
          input.lightPressed = true;
          input.light = true;
        }
      } else if (Math.random() < 0.42 && fighter.grounded) {
        input.jumpPressed = true;
        input.jump = true;
      }
      return input;
    }

    ai.move = random(0.08, 0.22);
    ai.direction = direction;
    input.right = direction > 0;
    input.left = direction < 0;
    return input;
  }

  updateFighter(fighter, opponent, input, dt) {
    fighter.stateTimer += dt;
    fighter.jumpBuffer = Math.max(0, fighter.jumpBuffer - dt);
    fighter.lightBuffer = Math.max(0, fighter.lightBuffer - dt);
    fighter.heavyBuffer = Math.max(0, fighter.heavyBuffer - dt);
    fighter.specialBuffer = Math.max(0, fighter.specialBuffer - dt);
    fighter.landingTimer = Math.max(0, fighter.landingTimer - dt);
    if (fighter.grounded) {
      fighter.coyoteTimer = COYOTE_TIME;
      fighter.airTime = 0;
    } else {
      fighter.coyoteTimer = Math.max(0, fighter.coyoteTimer - dt);
      fighter.airTime += dt;
    }
    if (input.jumpPressed) fighter.jumpBuffer = JUMP_BUFFER_TIME;
    if (input.lightPressed) fighter.lightBuffer = ATTACK_BUFFER_TIME;
    if (input.heavyPressed) fighter.heavyBuffer = ATTACK_BUFFER_TIME;
    if (input.specialPressed) fighter.specialBuffer = ATTACK_BUFFER_TIME;
    fighter.flash = Math.max(0, fighter.flash - dt);
    fighter.invulnerable = Math.max(0, fighter.invulnerable - dt);
    fighter.stealthTimer = Math.max(0, fighter.stealthTimer - dt);
    fighter.charmTimer = Math.max(0, fighter.charmTimer - dt);
    fighter.counterTimer = Math.max(0, fighter.counterTimer - dt);
    fighter.damageReductionTimer = Math.max(0, fighter.damageReductionTimer - dt);
    fighter.comboTimer = Math.max(0, fighter.comboTimer - dt);
    fighter.freezeImmunity = Math.max(0, fighter.freezeImmunity - dt);
    fighter.freezeTimer = Math.max(0, fighter.freezeTimer - dt);
    if (fighter.freezeTimer > 0) {
      fighter.freezeGauge = 100;
      fighter.freezeParticleTimer -= dt;
      if (fighter.freezeParticleTimer <= 0) {
        fighter.freezeParticleTimer = 0.1;
        for (let i = 0; i < 2; i += 1) {
          this.particles.push({
            x: fighter.x + random(-20, 20),
            y: fighter.y - random(18, 72),
            vx: random(-18, 18),
            vy: random(-28, -8),
            life: random(0.2, 0.38),
            maxLife: 0.38,
            size: random(2, 4),
            color: Math.random() > 0.5 ? "#dffcff" : "#7edcff",
            gravity: -8
          });
        }
      }
    } else if (fighter.state === "frozen") {
      fighter.freezeGauge = 0;
      fighter.freezeImmunity = 0.9;
      fighter.setIdle();
      this.addFloater("解冻", fighter.x, fighter.y - 82, "#b9f3ff", 10);
    } else if (fighter.freezeGauge > 0) {
      fighter.freezeGauge = Math.max(0, fighter.freezeGauge - dt * 3.2);
    }
    if (fighter.comboTimer <= 0 && !fighter.isAttacking()) {
      fighter.comboCount = 0;
    }
    fighter.ghostHealth = lerp(fighter.ghostHealth, fighter.health, 1 - Math.exp(-2.8 * dt));

    if (fighter.isTrainingDummy && fighter.trainingRefillTimer > 0) {
      fighter.trainingRefillTimer = Math.max(0, fighter.trainingRefillTimer - dt);
      fighter.state = "idle";
      fighter.attack = null;
      fighter.vx = 0;
      fighter.vy = 0;
      if (fighter.trainingRefillTimer <= 0) {
        fighter.health = fighter.maxHealth;
        fighter.ghostHealth = fighter.maxHealth;
        fighter.invulnerable = 0.35;
        this.addFloater("木偶血量回满", fighter.x, fighter.y - 90, "#7ce79a", 13);
      }
      return;
    }

    if (fighter.poisonTimer > 0 && fighter.state !== "ko") {
      fighter.poisonTimer = Math.max(0, fighter.poisonTimer - dt);
      fighter.poisonParticleTimer -= dt;
      if (fighter.poisonParticleTimer <= 0) {
        fighter.poisonParticleTimer = 0.09;
        for (let i = 0; i < 3; i += 1) {
          this.particles.push({
            x: fighter.x + random(-18, 18),
            y: fighter.y - random(18, 68),
            vx: random(-24, 24),
            vy: random(-38, -12),
            life: random(0.28, 0.55),
            maxLife: 0.55,
            size: random(2, 5),
            color: POISON_COLORS[Math.floor(Math.random() * POISON_COLORS.length)],
            gravity: -12
          });
        }
      }
      fighter.poisonTick -= dt;
      if (fighter.poisonTick <= 0) {
        fighter.poisonTick = fighter.poisonInterval;
        const poisonMitigation =
          (fighter.damageReductionTimer > 0 ? 1 - fighter.damageReduction : 1) *
          (fighter.rageTimer > 0 ? 1 - (fighter.character.rageDamageReduction || 0) : 1);
        fighter.health = Math.max(0, fighter.health - fighter.poisonDamage * poisonMitigation);
        if (fighter.health <= 0) {
          const source = this.fighters[fighter.poisonSource] || this.fighters[1 - fighter.slot];
          this.knockOut(fighter, source);
          return;
        }
      }
    }

    if (fighter.state === "frozen") {
      fighter.attack = null;
      fighter.vx = fighter.grounded ? moveTowards(fighter.vx, 0, 1300 * dt) : fighter.vx * 0.94;
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.state === "ko") {
      if (fighter.grounded) {
        fighter.vx = moveTowards(fighter.vx, 0, 520 * dt);
      }
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.state === "stunned") {
      if (fighter.stateTimer >= fighter.hitstun) {
        fighter.setIdle();
      }
      if (fighter.grounded) {
        fighter.vx = moveTowards(fighter.vx, 0, 760 * dt);
      }
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.state === "hurt") {
      if (fighter.stateTimer >= fighter.hitstun) {
        fighter.setIdle();
      }
      if (fighter.grounded) {
        fighter.vx = moveTowards(fighter.vx, 0, 820 * dt);
      }
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.counterTimer > 0) {
      fighter.state = "guard";
      fighter.vx *= Math.exp(-16 * dt);
      fighter.guard = Math.min(fighter.maxGuard, fighter.guard + dt * 28);
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.charmTimer > 0) {
      const target = this.fighters[fighter.charmTarget];
      fighter.attack = null;
      if (target && target.state !== "ko") {
        fighter.facing = target.x >= fighter.x ? 1 : -1;
        const distance = Math.abs(target.x - fighter.x);
        const charmedSpeed = (fighter.character.speed || 120) * (fighter.isBoss ? 0.3 : 0.52);
        fighter.vx = distance > 28 ? -fighter.facing * charmedSpeed : 0;
        fighter.state = distance > 28 ? "walk" : "idle";
        if (Math.floor(this.now * 9) % 3 === 0) {
          this.particles.push({
            x: fighter.x + random(-12, 12),
            y: fighter.y - random(24, 62),
            vx: random(-12, 12),
            vy: random(-30, -8),
            life: 0.42,
            maxLife: 0.42,
            size: random(2, 4),
            color: "#ff9dc7",
            gravity: -8
          });
        }
      } else {
        fighter.charmTimer = 0;
        fighter.state = "idle";
      }
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.isAttacking()) {
      this.updateAttack(fighter, opponent, dt, input);
      this.tryChainAttack(fighter);
      if (
        fighter.state === "special" &&
        fighter.character.moveDuringSpecial &&
        fighter.grounded
      ) {
        let direction = 0;
        if (input.left) direction -= 1;
        if (input.right) direction += 1;
        const moveSpeed = (fighter.character.speed || 140) *
          (fighter.character.specialMoveFactor || 0.55);
        fighter.vx = direction === 0 ? fighter.vx * Math.exp(-12 * dt) : direction * moveSpeed;
      }
      this.applyPhysics(fighter, dt);
      return;
    }

    if (fighter.grounded && !fighter.isAttacking()) {
      fighter.facing = opponent.x >= fighter.x ? 1 : -1;
    }

    if (fighter.grounded && input.block) {
      if (fighter.state !== "guard") {
        fighter.state = "guard";
        fighter.stateTimer = 0;
      }
      fighter.guardDrain += dt;
      if (fighter.guardDrain > 0.25) {
        fighter.guard = Math.max(0, fighter.guard - dt * 2.4);
      }
      fighter.vx *= Math.exp(-10 * dt);
    } else if (fighter.state === "guard") {
      fighter.setIdle();
      fighter.guardDrain = 0;
    } else {
      fighter.guardDrain = Math.max(0, fighter.guardDrain - dt);
      fighter.guard = Math.min(fighter.maxGuard, fighter.guard + dt * 16);
    }

    if (!input.block && fighter.canAct()) {
      if (fighter.jumpBuffer > 0 && (fighter.grounded || fighter.coyoteTimer > 0)) {
        fighter.jumpBuffer = 0;
        fighter.coyoteTimer = 0;
        fighter.vy = -(fighter.character.jump || 400);
        fighter.grounded = false;
        fighter.airAttackUsed = false;
        fighter.landingTimer = 0;
        fighter.state = "jump";
        fighter.stateTimer = 0;
        this.spawnDust(fighter.x, fighter.y, 4);
        this.callbacks.onSound?.("jump");
      }
      if (fighter.lightBuffer > 0) {
        if (!fighter.grounded && fighter.airAttackUsed) {
          // Only one aerial attack per jump.
        } else {
          this.startAttack(fighter, "light");
          if (!fighter.grounded) fighter.airAttackUsed = true;
        }
      } else if (fighter.heavyBuffer > 0) {
        if (!fighter.grounded && fighter.airAttackUsed) {
          // Only one aerial attack per jump.
        } else {
          this.startAttack(fighter, "heavy");
          if (!fighter.grounded) fighter.airAttackUsed = true;
        }
      } else if (fighter.specialBuffer > 0 && fighter.energy >= MAX_ENERGY) {
        this.startAttack(fighter, "special");
      }
    }

    if (!fighter.isAttacking() && fighter.state !== "guard") {
      let direction = 0;
      if (input.left) direction -= 1;
      if (input.right) direction += 1;
      if (direction !== 0) {
        const moveSpeed = (fighter.character.speed || 140) * (fighter.stealthTimer > 0 ? 1.22 : 1);
        const targetVelocity = direction * moveSpeed * (fighter.grounded ? 1 : 0.72);
        const turning = fighter.vx !== 0 && Math.sign(fighter.vx) !== Math.sign(targetVelocity);
        const acceleration = (fighter.grounded ? GROUND_ACCELERATION : AIR_ACCELERATION) *
          (turning ? 1.55 : 1);
        fighter.vx = moveTowards(fighter.vx, targetVelocity, acceleration * dt);
        if (fighter.grounded) {
          if (fighter.state !== "walk") fighter.stateTimer = 0;
          fighter.state = "walk";
        }
      } else if (fighter.grounded) {
        fighter.vx = moveTowards(fighter.vx, 0, GROUND_DECELERATION * dt);
        if (fighter.state === "walk") {
          fighter.state = "idle";
          fighter.stateTimer = 0;
        }
      } else {
        fighter.vx = moveTowards(fighter.vx, 0, AIR_DRAG * dt);
      }
    }

    this.applyPhysics(fighter, dt);
  }

  startAttack(fighter, kind) {
    if (
      fighter.stealthTimer > 0 &&
      kind !== "special" &&
      !fighter.character.stealthPersistsWhileAttacking
    ) {
      fighter.stealthTimer = 0;
      this.addFloater("显形！", fighter.x, fighter.y - 82, "#a8e8ff", 11);
    }
    fighter.state = kind;
    fighter.stateTimer = 0;
    fighter.specialStep = 0;
    fighter.guardDrain = 0;
    fighter.jumpBuffer = 0;
    fighter.lightBuffer = 0;
    fighter.heavyBuffer = 0;
    fighter.specialBuffer = 0;
    const isBossSpecial = kind === "special" && fighter.isBoss;
    if (kind === "special") {
      fighter.energy = 0;
      if (isBossSpecial) {
        fighter.energy = 0;
      }
    }

    const definitions = {
      light: {
        duration: fighter.isBoss ? 0.34 : 0.29,
        activeStart: 0.055,
        activeEnd: 0.14,
        reach: fighter.isBoss ? 44 : 36,
        damage: 7,
        guardDamage: 12,
        stun: 0.18,
        knockback: 85,
        launch: 0,
        cancelAt: 0.18
      },
      heavy: {
        duration: fighter.isBoss ? 0.64 : 0.55,
        activeStart: 0.16,
        activeEnd: 0.3,
        reach: fighter.isBoss ? 65 : 55,
        damage: 14,
        guardDamage: 30,
        stun: 0.31,
        knockback: 215,
        launch: fighter.grounded ? 50 : 120,
        cancelAt: 0.36
      },
      special: {
        duration: 0.9,
        activeStart: 0.16,
        activeEnd: 0.56,
        reach: 68,
        damage: 26,
        guardDamage: 40,
        stun: 0.62,
        knockback: 270,
        launch: 170,
        cancelAt: 0.7
      }
    };
    const definition = { ...definitions[kind] };
    if (fighter.character.damage) {
      definition.damage *= fighter.character.damage;
    }
    if (fighter.rageTimer > 0) {
      definition.damage *= fighter.rageDamageFactor || 1.32;
    }
    if (
      fighter.character.lowHealthDamageBonus &&
      fighter.healthRatio < 0.4
    ) {
      definition.damage *= 1 + fighter.character.lowHealthDamageBonus;
    }
    if (kind === "special") {
      definition.damage *= fighter.isBoss ? 1.08 : 1.18;
      if (fighter.character.specialDuration) {
        definition.duration = fighter.character.specialDuration;
      }
    }
    fighter.attack = {
      kind,
      ...definition,
      hit: false,
      rangedSpawned: false,
      id: `${fighter.slot}-${Math.round(this.now * 1000)}-${Math.random()}`
    };

    if (kind === "heavy") {
      fighter.vx = fighter.facing * (fighter.isBoss ? 130 : 180);
      if (fighter.character.armorOnHeavy) {
        fighter.armorUsed = false;
      }
    }
    if (kind === "light") {
      fighter.vx += fighter.facing * 28;
    }
    if (kind === "special") {
      this.callbacks.onSound?.("special");
      if (this.tutorial && fighter.slot === 0) {
        this.tutorialSpecialStarted = true;
      }
    } else {
      this.callbacks.onSound?.(kind);
    }
  }

  tryChainAttack(fighter) {
    const attack = fighter.attack;
    if (
      !attack ||
      !attack.hit ||
      !fighter.isAttacking() ||
      fighter.stateTimer < (attack.cancelAt || attack.activeEnd)
    ) {
      return false;
    }

    if (fighter.specialBuffer > 0 && fighter.energy >= MAX_ENERGY) {
      this.startAttack(fighter, "special");
      return true;
    }
    if (attack.kind !== "light") return false;
    if (fighter.heavyBuffer > 0) {
      this.startAttack(fighter, "heavy");
      return true;
    }
    if (fighter.lightBuffer > 0) {
      this.startAttack(fighter, "light");
      return true;
    }
    return false;
  }

  updateAttack(fighter, opponent, dt, input = blankInput()) {
    const attack = fighter.attack;
    if (!attack) {
      fighter.setIdle();
      return;
    }

    const t = fighter.stateTimer;
    const projectileProfile = fighter.character.projectileAttacks?.[attack.kind];
    if (
      fighter.character.heavyTrail === "rosePetal" &&
      attack.kind === "heavy" &&
      t > 0.04 &&
      Math.floor(this.now * 30) % 3 === 0
    ) {
      this.particles.push({
        x: fighter.x - fighter.facing * random(5, 25),
        y: fighter.y - random(30, 66),
        vx: -fighter.facing * random(5, 22),
        vy: random(12, 38),
        life: 0.55,
        maxLife: 0.55,
        size: random(2, 4),
        color: Math.random() > 0.45 ? "#d84f76" : "#ff8eac",
        gravity: 24
      });
    }
    if (fighter.character.rangedLight && attack.kind === "light" && !attack.rangedSpawned) {
      if (t >= 0.075) {
        attack.rangedSpawned = true;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 23,
          y: fighter.y - 42,
          vx: fighter.facing * 265,
          vy: -4,
          damage: 7,
          guardDamage: 10,
          kind: "heart",
          width: 21,
          height: 18,
          ttl: 1.65,
          gravity: 0,
          stun: 0.17
        });
        this.callbacks.onSound?.("light");
      }
    }
    if (projectileProfile && !attack.rangedSpawned) {
      const throwAt = attack.kind === "light" ? 0.075 : 0.16;
      if (t >= throwAt) {
        attack.rangedSpawned = true;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - 43,
          vx: fighter.facing * projectileProfile.speed,
          vy: 0,
          damage: projectileProfile.damage,
          guardDamage: projectileProfile.guardDamage,
          kind: projectileProfile.kind,
          width: projectileProfile.width,
          height: projectileProfile.height,
          ttl: 1.7,
          gravity: 0,
          stun: attack.kind === "heavy" ? 0.28 : 0.17,
          wet: projectileProfile.wet || 0,
          freeze: projectileProfile.freeze || 0,
          slow: projectileProfile.slow || 0
        });
        if (projectileProfile.kind === "bubble" || projectileProfile.kind === "bigbubble") {
          const burstCount = projectileProfile.kind === "bigbubble" ? 8 : 5;
          for (let i = 0; i < burstCount; i += 1) {
            this.particles.push({
              x: fighter.x + fighter.facing * random(18, 32),
              y: fighter.y - random(34, 53),
              vx: fighter.facing * random(25, 95),
              vy: random(-48, 18),
              life: random(0.2, 0.42),
              maxLife: 0.42,
              size: random(2, projectileProfile.kind === "bigbubble" ? 6 : 4),
              color: Math.random() > 0.45 ? "#c8fbff" : "#5bcbd5",
              gravity: 20
            });
          }
        }
        this.callbacks.onSound?.("light");
      }
    }
    if (attack.kind === "special") {
      this.updateSpecial(fighter, opponent, t, input, dt);
      if (fighter.state === "dash") {
        attack.activeStart = 0.03;
        attack.activeEnd = attack.duration;
      }
    }

    const throwsProjectile = (fighter.character.rangedLight && attack.kind === "light") ||
      Boolean(projectileProfile) ||
      Boolean(attack.projectileOnly);
    if (!throwsProjectile && !attack.hit && t >= attack.activeStart && t <= attack.activeEnd) {
      const distance = Math.abs(opponent.x - fighter.x);
      const inFront = (opponent.x - fighter.x) * fighter.facing > -12;
      const vertical = Math.abs(fighter.y - opponent.y) < 52;
      if (inFront && distance <= attack.reach + opponent.width * 0.35 && vertical) {
        attack.hit = true;
        this.hitFighter(fighter, opponent, attack, "melee");
      }
    }

    if (t >= attack.duration) {
      fighter.setIdle();
    }
  }

  updateSpecial(fighter, opponent, t, input = blankInput(), dt = 1 / 60) {
    const type = fighter.character.special;
    if (fighter.isBoss) {
      if (type === "ruler") {
        if (fighter.specialStep === 0 && t > 0.18) {
          fighter.specialStep = 1;
          fighter.vx = fighter.facing * 285;
          fighter.state = "dash";
          this.callbacks.onSound?.("dash");
        }
        if (fighter.specialStep <= 1 && t > 0.46) {
          fighter.specialStep = 2;
          this.spawnProjectile(fighter, {
            x: fighter.x + fighter.facing * 38,
            y: fighter.y - 10,
            vx: fighter.facing * 245,
            vy: 0,
            damage: 20,
            guardDamage: 32,
            kind: "ruler",
            width: 38,
            height: 18,
            ttl: 1.3,
            gravity: 0
          });
        }
        return;
      }
      if (type === "loudspeaker") {
        if (fighter.specialStep === 0 && t > 0.16) {
          fighter.specialStep = 1;
          for (let i = 0; i < 3; i += 1) {
            const direction = i === 1 ? -1 : 1;
            this.spawnProjectile(fighter, {
              x: fighter.x + direction * 24,
              y: fighter.y - 48 - i * 11,
              vx: direction * (58 + i * 22),
              vy: random(-16, 8),
              damage: 8,
              guardDamage: 14,
              kind: "sound",
              width: 30 + i * 5,
              height: 20,
              ttl: 2.4,
              gravity: 0
            });
          }
          this.shake = 4;
          this.callbacks.onSound?.("wave");
        }
        if (fighter.specialStep === 1 && t > 0.56) {
          fighter.specialStep = 2;
          for (let i = 0; i < 2; i += 1) {
            this.spawnProjectile(fighter, {
              x: fighter.x + fighter.facing * 15,
              y: fighter.y - 30 - i * 35,
              vx: fighter.facing * (170 + i * 24),
              vy: 0,
              damage: 10,
              guardDamage: 18,
              kind: "sound",
              width: 34,
              height: 22,
              ttl: 1.4,
              gravity: 0
            });
          }
        }
        return;
      }
      if (type === "papers") {
        const marks = [0.16, 0.33, 0.5, 0.67];
        for (let i = fighter.specialStep; i < marks.length; i += 1) {
          if (t >= marks[i]) {
            fighter.specialStep = i + 1;
            this.spawnProjectile(fighter, {
              x: fighter.x + fighter.facing * random(5, 30),
              y: fighter.y - random(28, 66),
              vx: fighter.facing * random(130, 205),
              vy: random(-115, 25),
              damage: 9,
              guardDamage: 15,
              kind: "paper",
              width: 25,
              height: 19,
              ttl: 2.1,
              gravity: 175
            });
          }
        }
        return;
      }
    }

    if (type === "chalk") {
      const marks = [0.18, 0.3, 0.42];
      for (let i = fighter.specialStep; i < marks.length; i += 1) {
        if (t >= marks[i]) {
          fighter.specialStep = i + 1;
          this.spawnProjectile(fighter, {
            x: fighter.x + fighter.facing * 22,
            y: fighter.y - 38 - i * 5,
            vx: fighter.facing * (255 + i * 18),
            vy: (i - 1) * 27,
            damage: 11,
            guardDamage: 15,
            kind: "chalk",
            width: 23,
            height: 8,
            ttl: 1.5,
            gravity: 0,
            color: i === 1 ? "#ff7b8c" : i === 2 ? "#6dddf2" : "#ffe16f"
          });
        }
      }
      return;
    }

    if (type === "penguin") {
      if (fighter.specialStep === 0 && t >= 0.2) {
        fighter.specialStep = 1;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 24,
          y: GROUND_Y - 18,
          vx: fighter.facing * 145,
          vy: 0,
          damage: 20,
          guardDamage: 34,
          kind: "penguin",
          width: 36,
          height: 38,
          ttl: 4.2,
          gravity: 0,
          stun: 0.42
        });
        this.spawnDust(fighter.x + fighter.facing * 20, GROUND_Y, 7);
        this.addFloater("qq！", fighter.x + fighter.facing * 35, fighter.y - 70, "#bfefff", 13);
        this.callbacks.onSound?.("wave");
      }
      return;
    }

    if (type === "laugh") {
      const marks = [0.2, 0.39, 0.58];
      for (let i = fighter.specialStep; i < marks.length; i += 1) {
        if (t >= marks[i]) {
          fighter.specialStep = i + 1;
          this.spawnProjectile(fighter, {
            x: fighter.x + fighter.facing * 30,
            y: GROUND_Y - 37,
            vx: fighter.facing * [126, 148, 205][i],
            vy: 0,
            damage: i === 2 ? 15 : i === 1 ? 9 : 8,
            guardDamage: i === 2 ? 29 : 14,
            kind: "laugh",
            width: 28 + i * 9,
            height: 24 + i * 8,
            ttl: 2.3,
            gravity: 0,
            stun: i === 2 ? 0.42 : 0.16
          });
          this.addFloater("哈哈哈！", fighter.x + fighter.facing * 28, fighter.y - 70 - i * 5, "#efb3ff", 11);
        }
      }
      return;
    }

    if (type === "stealth") {
      if (fighter.specialStep === 0 && t >= 0.16) {
        fighter.specialStep = 1;
        fighter.stealthTimer = fighter.character.stealthDuration || 2.6;
        this.spawnDust(fighter.x, fighter.y, 9);
        this.spawnHitSparks(fighter.x, fighter.y - 34, "#82dfff", 7);
        this.addFloater("棍母·潜行", fighter.x, fighter.y - 84, "#a9edff", 13);
        this.callbacks.onSound?.("dash");
      }
      return;
    }

    if (type === "charmheart") {
      if (fighter.specialStep === 0 && t >= 0.28) {
        fighter.specialStep = 1;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 34,
          y: GROUND_Y - 48,
          vx: fighter.facing * 102,
          vy: 0,
          damage: 13,
          guardDamage: 28,
          kind: "charmheart",
          width: 58,
          height: 48,
          ttl: 3.3,
          gravity: 0,
          stun: 0.34,
          charm: 2.25
        });
        this.spawnHitSparks(fighter.x + fighter.facing * 32, fighter.y - 45, "#ff9bc5", 8);
        this.addFloater("mua！", fighter.x + fighter.facing * 40, fighter.y - 82, "#ffd2e6", 14);
        this.callbacks.onSound?.("special");
      }
      return;
    }

    if (type === "fullheal") {
      if (fighter.specialStep === 0 && t >= 0.18) {
        fighter.specialStep = 1;
        fighter.health = fighter.maxHealth;
        fighter.ghostHealth = fighter.maxHealth;
        fighter.guard = fighter.maxGuard;
        fighter.damageReductionTimer = fighter.character.damageReductionDuration || 2.8;
        fighter.damageReduction = fighter.character.damageReduction || 0.25;
        fighter.vx = 0;
        this.spawnHitSparks(fighter.x, fighter.y - 43, "#f6dc7d", 13);
        this.addFloater("满血复苏！", fighter.x, fighter.y - 88, "#fff0a2", 15);
        this.addFloater("减伤 25%", fighter.x, fighter.y - 72, "#f6d68f", 10);
        this.callbacks.onSound?.("win");
      }
      return;
    }

    if (type === "moonhaste") {
      if (fighter.specialStep === 0 && t >= 0.16) {
        fighter.specialStep = 1;
        fighter.hasteTimer = fighter.character.hasteDuration || 3.8;
        fighter.hasteMaxTimer = fighter.hasteTimer;
        fighter.hasteFactor = fighter.character.hasteFactor || 1.48;
        this.spawnHitSparks(fighter.x, fighter.y - 44, "#fff09c", 11);
        this.addFloater("圆月加速！", fighter.x, fighter.y - 90, "#fff09c", 14);
        this.callbacks.onSound?.("dash");
      }
      return;
    }

    if (type === "rage") {
      if (fighter.specialStep === 0 && t >= 0.18) {
        fighter.specialStep = 1;
        fighter.rageTimer = fighter.character.rageDuration || 4;
        fighter.rageMaxTimer = fighter.rageTimer;
        fighter.rageSpeedFactor = fighter.character.rageSpeedFactor || 1.28;
        fighter.rageDamageFactor = fighter.character.rageDamageFactor || 1.32;
        this.spawnHitSparks(fighter.x, fighter.y - 43, "#ff8c3f", 12);
        this.addFloater("怒火燃烧！", fighter.x, fighter.y - 92, "#ff9a3e", 14);
        this.callbacks.onSound?.("heavy");
      }
      return;
    }

    if (type === "doodleleash") {
      if (fighter.specialStep === 0 && t >= 0.28) {
        fighter.specialStep = 1;
        if (fighter.attack) fighter.attack.projectileOnly = true;
        const target = this.fighters[1 - fighter.slot];
        const distance = Math.abs(target.x - fighter.x);
        if (distance > 360 || target.state === "ko" || target.invulnerable > 0) {
          this.addFloater("牵空了！", fighter.x + fighter.facing * 34, fighter.y - 86, "#a6edf0", 13);
          this.callbacks.onSound?.("block");
          return;
        }

        const direction = Math.sign(target.x - fighter.x) || fighter.facing;
        const blocked = target.state === "guard" &&
          target.grounded &&
          (fighter.x - target.x) * target.facing > 0;
        this.doodleLeash = {
          owner: fighter.slot,
          target: target.slot,
          direction,
          blocked,
          phase: "pull",
          timer: 0,
          pullTime: blocked ? 0.24 : 0.48,
          pushTime: blocked ? 0.13 : 0.38,
          finished: false
        };
        target.state = "stunned";
        target.stateTimer = 0;
        target.hitstun = 0.2;
        target.attack = null;
        target.vx = 0;
        target.vy = 0;
        target.y = GROUND_Y;
        target.grounded = true;
        this.addFloater(blocked ? "牵住了…" : "拉近！", fighter.x, fighter.y - 92, "#8cecef", 14);
        this.spawnHitSparks(target.x, target.y - 42, "#63d9dc", 9);
        this.callbacks.onSound?.("special");
      }
      return;
    }

    if (type === "timeslow") {
      if (fighter.specialStep === 0 && t >= 0.24) {
        fighter.specialStep = 1;
        const opponent = this.fighters[1 - fighter.slot];
        opponent.slowTimer = Math.max(opponent.slowTimer, fighter.character.slowDuration || 3.2);
        opponent.slowMaxTimer = Math.max(opponent.slowMaxTimer, opponent.slowTimer);
        opponent.slowFactor = opponent.isBoss ? 0.62 : 0.48;
        this.spawnHitSparks(opponent.x, opponent.y - 42, "#d9bd89", 10);
        this.addFloater("时间放慢！", opponent.x, opponent.y - 88, "#ffe3a3", 13);
        this.callbacks.onSound?.("wave");
      }
      return;
    }

    if (type === "whiteink") {
      if (fighter.specialStep === 0 && t >= 0.24) {
        fighter.specialStep = 1;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 24,
          y: fighter.y - 42,
          vx: fighter.facing * 275,
          vy: 0,
          damage: 8,
          guardDamage: 14,
          kind: "whiteink",
          width: 29,
          height: 17,
          ttl: 1.8,
          gravity: 0,
          stun: 0.2,
          poison: { duration: 4.2, damage: 2.15, interval: 0.44 }
        });
        this.callbacks.onSound?.("light");
      }
      return;
    }

    if (type === "icewave") {
      if (fighter.specialStep === 0 && t >= 0.32) {
        fighter.specialStep = 1;
        if (fighter.attack) fighter.attack.projectileOnly = true;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 38,
          y: GROUND_Y - 21,
          vx: fighter.facing * 178,
          vy: 0,
          damage: 18,
          guardDamage: 29,
          kind: "icewave",
          width: 56,
          height: 42,
          ttl: 2.15,
          gravity: 0,
          stun: 0.46,
          freeze: 48
        });
        for (let i = 0; i < 12; i += 1) {
          this.particles.push({
            x: fighter.x + fighter.facing * random(18, 48),
            y: GROUND_Y - random(2, 34),
            vx: fighter.facing * random(25, 125),
            vy: random(-72, -18),
            life: random(0.32, 0.62),
            maxLife: 0.62,
            size: random(2, 6),
            color: Math.random() > 0.45 ? "#d9fbff" : "#72d9f6",
            gravity: 95
          });
        }
        this.addFloater("冰冰冰！", fighter.x + fighter.facing * 42, fighter.y - 84, "#dffcff", 14);
        this.shake = Math.max(this.shake, 5);
        this.callbacks.onSound?.("wave");
      }
      return;
    }

    if (type === "basscannon") {
      if (fighter.specialStep === 0 && t >= 0.34) {
        fighter.specialStep = 1;
        if (fighter.attack) fighter.attack.projectileOnly = true;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 42,
          y: GROUND_Y - 25,
          vx: fighter.facing * 142,
          vy: 0,
          damage: 16,
          guardDamage: 34,
          kind: "basswave",
          width: 66,
          height: 48,
          ttl: 2.45,
          gravity: 0,
          stun: 0.48,
          slow: 2
        });
        for (let i = 0; i < 14; i += 1) {
          this.particles.push({
            x: fighter.x + fighter.facing * random(20, 55),
            y: fighter.y - random(18, 72),
            vx: fighter.facing * random(35, 145),
            vy: random(-44, 28),
            life: random(0.28, 0.55),
            maxLife: 0.55,
            size: random(2, 5),
            color: i % 3 === 0 ? "#d5dbe6" : "#858e9e",
            gravity: 42
          });
        }
        this.addFloater("低音炮", fighter.x + fighter.facing * 46, fighter.y - 88, "#dce2ed", 16);
        this.shake = Math.max(this.shake, 6);
        this.callbacks.onSound?.("wave");
      }
      return;
    }

    if (type === "motorcycle") {
      if (fighter.specialStep === 0 && t >= 0.16) {
        fighter.specialStep = 1;
        fighter.state = "dash";
        fighter.ridingMoto = true;
        fighter.motoTimer = 2.08;
        fighter.motoHitCooldown = 0.05;
        if (fighter.attack) fighter.attack.motoHits = 0;
        fighter.vx = fighter.facing * (fighter.character.motorcycleSpeed || 350);
        fighter.invulnerable = 0.12;
        if (fighter.attack) fighter.attack.projectileOnly = true;
        this.spawnHitSparks(fighter.x, fighter.y - 45, "#d15b63", 10);
        this.addFloater("狂野摩托！", fighter.x, fighter.y - 96, "#ffaaa8", 15);
        this.spawnDust(fighter.x, fighter.y, 8);
        this.callbacks.onSound?.("dash");
        return;
      }

      if (fighter.specialStep === 1 && fighter.ridingMoto) {
        let steer = fighter.facing;
        if (input.left) steer = -1;
        if (input.right) steer = 1;
        fighter.facing = steer;
        fighter.state = "dash";
        fighter.vx = steer * (fighter.character.motorcycleSpeed || 350);
        fighter.motoTimer = Math.max(0, fighter.motoTimer - dt);
        fighter.motoHitCooldown = Math.max(0, fighter.motoHitCooldown - dt);
        if (
          fighter.attack &&
          fighter.motoHitCooldown <= 0 &&
          Math.abs(opponent.x - fighter.x) < 52 &&
          Math.abs(opponent.y - fighter.y) < 58
        ) {
          fighter.attack.hit = true;
          fighter.attack.motoHits = (fighter.attack.motoHits || 0) + 1;
          const repeated = fighter.attack.motoHits > 1;
          const wasBlocking = opponent.state === "guard" &&
            opponent.grounded &&
            (fighter.x - opponent.x) * opponent.facing > 0;
          this.hitFighter(fighter, opponent, {
            kind: "special",
            damage: repeated ? 14 : 22,
            guardDamage: 38,
            stun: repeated ? 0.46 : 0.58,
            knockback: repeated ? 225 : 265,
            launch: repeated ? 95 : 125
          }, "motorcycle");
          this.addFloater(
            fighter.attack.motoHits > 1 ? `反复撞 x${fighter.attack.motoHits}` : "撞飞！",
            opponent.x,
            opponent.y - 104,
            "#ffb2a8",
            repeated ? 13 : 14
          );
          fighter.motoHitCooldown = 0.42;
          this.shake = Math.max(this.shake, 9);
          if (wasBlocking) {
            fighter.vx *= -0.3;
            fighter.motoTimer = Math.min(fighter.motoTimer, 0.18);
          }
        }
        if (fighter.motoTimer <= 0) {
          fighter.ridingMoto = false;
          fighter.vx *= 0.2;
        }
      }
      return;
    }

    if (type === "rosefield") {
      if (fighter.specialStep === 0 && t >= 0.48) {
        fighter.specialStep = 1;
        this.roseField = {
          owner: fighter.slot,
          delay: 0.62,
          life: 2.35,
          burst: false
        };
        this.shake = 5;
        this.addFloater("玫瑰探刺！", VIEW_WIDTH / 2, 144, "#ff85a5", 18);
        this.callbacks.onSound?.("special");
      }
      return;
    }

    if (type === "spray") {
      if (!fighter.attack) return;
      if (fighter.attack.nextSpray === undefined) {
        fighter.attack.nextSpray = 0.2;
      }
      if (t >= fighter.attack.nextSpray && t <= 1.42) {
        fighter.attack.nextSpray += 0.115;
        this.spawnProjectile(fighter, {
          x: fighter.x + fighter.facing * 28,
          y: fighter.y - 45 + random(-5, 5),
          vx: fighter.facing * (255 + random(-18, 18)),
          vy: random(-12, 12),
          damage: 3.5,
          guardDamage: 5,
          kind: "water",
          width: 18,
          height: 10,
          ttl: 1.05,
          gravity: 0,
          stun: 0.08,
          wet: 1
        });
        for (let i = 0; i < 2; i += 1) {
          this.particles.push({
            x: fighter.x + fighter.facing * random(20, 38),
            y: fighter.y - random(36, 54),
            vx: fighter.facing * random(45, 120),
            vy: random(-20, 20),
            life: 0.25,
            maxLife: 0.25,
            size: random(2, 4),
            color: Math.random() > 0.5 ? "#9ce8eb" : "#fff7ae",
            gravity: 30
          });
        }
        this.callbacks.onSound?.("jump");
      }
      return;
    }

    if (type === "dash") {
      if (fighter.specialStep === 0 && t >= 0.11) {
        fighter.specialStep = 1;
        fighter.state = "dash";
        fighter.vx = fighter.facing * 420;
        fighter.invulnerable = 0.23;
        this.callbacks.onSound?.("dash");
      }
      return;
    }

    if (type === "wave") {
      const marks = [0.18, 0.36, 0.54];
      for (let i = fighter.specialStep; i < marks.length; i += 1) {
        if (t >= marks[i]) {
          fighter.specialStep = i + 1;
          this.spawnProjectile(fighter, {
            x: fighter.x + fighter.facing * 28,
            y: fighter.y - 40,
            vx: fighter.facing * (135 + i * 18),
            vy: 0,
            damage: i === 2 ? 12 : 8,
            guardDamage: i === 2 ? 20 : 12,
            kind: "wave",
            width: 28 + i * 6,
            height: 28 + i * 4,
            ttl: 2.2,
            gravity: 0,
            stun: i === 2 ? 0.65 : 0.18
          });
        }
      }
    }
  }

  spawnProjectile(owner, options) {
    this.projectiles.push({
      owner: owner.slot,
      x: options.x,
      y: options.y,
      vx: options.vx,
      vy: options.vy,
      damage: options.damage,
      guardDamage: options.guardDamage,
      kind: options.kind,
      width: options.width,
      height: options.height,
      ttl: options.ttl,
      gravity: options.gravity || 0,
      stun: options.stun || 0,
      color: options.color || null,
      charm: options.charm || 0,
      poison: options.poison || null,
      freeze: options.freeze || 0,
      slow: options.slow || 0,
      wet: options.wet || 0,
      dead: false,
      age: 0
    });
  }

  hitFighter(attacker, defender, attack, source) {
    if (defender.invulnerable > 0 || defender.state === "ko") return;
    if (defender.isTrainingDummy && defender.trainingRefillTimer > 0) return;
    const isBlocking = defender.state === "guard" && defender.grounded;
    const facingAttacker = (attacker.x - defender.x) * defender.facing > 0;
    if (defender.counterTimer > 0 && facingAttacker) {
      const counterDamage = defender.character.counterDamage || 11;
      this.applyDamageReflection(attacker, defender, attack.damage, 1);
      attacker.health = Math.max(0, attacker.health - counterDamage);
      attacker.flash = 0.12;
      attacker.state = "hurt";
      attacker.stateTimer = 0;
      attacker.hitstun = 0.34;
      attacker.vx = Math.sign(attacker.x - defender.x) * 170;
      defender.energy = Math.min(MAX_ENERGY, defender.energy + 8);
      this.spawnHitSparks(attacker.x, attacker.y - 44, "#ffe18a", 10);
      this.addFloater(
        defender.character.id === "xiaodong" ? "你完了！" : "反击！",
        attacker.x,
        attacker.y - 88,
        "#ffe18a",
        13
      );
      this.hitStop = 0.08;
      this.shake = Math.max(this.shake, 7);
      this.callbacks.onSound?.("heavyHit");
      if (attacker.health <= 0) this.knockOut(attacker, defender);
      return;
    }
    const blocked = isBlocking && facingAttacker;
    if (defender.ridingMoto) {
      defender.ridingMoto = false;
      defender.motoTimer = 0;
    }
    const cpuDamageMultiplier = attacker.slot === 1 && this.playType === "ai"
      ? this.mode === "boss"
        ? { easy: 1.1, normal: 1.18, hard: 1.26 }[this.difficulty]
        : { easy: 1.06, normal: 1.14, hard: 1.24 }[this.difficulty]
      : 1;
    let absoluteDamage = Math.max(1, attack.damage * cpuDamageMultiplier);
    if (defender.damageReductionTimer > 0) {
      absoluteDamage *= Math.max(0.1, 1 - defender.damageReduction);
    }
    if (defender.rageTimer > 0) {
      absoluteDamage *= Math.max(0.1, 1 - (defender.character.rageDamageReduction || 0));
    }

    if (blocked) {
      defender.health = Math.max(0, defender.health - absoluteDamage * 0.12);
      defender.guard = Math.max(0, defender.guard - attack.guardDamage);
      defender.vx = Math.sign(attacker.x - defender.x) * -55;
      defender.flash = 0.08;
      attacker.energy = Math.min(MAX_ENERGY, attacker.energy + 4);
      defender.energy = Math.min(
        MAX_ENERGY,
        defender.energy + (defender.character.guardEnergyBonus ?? 5)
      );
      this.spawnHitSparks(defender.x, defender.y - 42, "#77dcff", 5);
      this.addFloater("BLOCK", defender.x, defender.y - 82, "#78dcff", 10);
      this.shake = Math.max(this.shake, 2.5);
      this.hitStop = 0.025;
      this.callbacks.onSound?.("block");
      if (defender.guard <= 0) {
        this.breakGuard(defender);
      }
      this.applyFreeze(attacker, defender, attack, 0.42);
      this.applySlow(attacker, defender, attack, 0.35);
      this.applyDamageReflection(attacker, defender, attack.damage, 0.35);
      if (defender.health <= 0) this.knockOut(defender, attacker);
      else if (attacker.health <= 0) this.knockOut(attacker, defender);
      return;
    }

    const poison = attack.poison ||
      (attacker.character.poisonOnNormal && attack.kind !== "special"
        ? attacker.character.poisonOnNormal
        : null);
    if (poison) {
      defender.poisonTimer = Math.max(defender.poisonTimer, poison.duration);
      defender.poisonMaxTimer = Math.max(defender.poisonMaxTimer, poison.duration);
      defender.poisonTick = Math.min(defender.poisonTick || poison.interval, 0.16);
      defender.poisonDamage = Math.max(defender.poisonDamage, poison.damage);
      defender.poisonInterval = poison.interval || 0.48;
      defender.poisonSource = attacker.slot;
      this.addFloater("中毒", defender.x, defender.y - 96, POISON_COLORS[Math.floor(this.now * 7) % POISON_COLORS.length], 10);
    }
    if (attack.wet) {
      defender.wetStacks = Math.min(3, defender.wetStacks + attack.wet);
      this.addFloater(`潮湿 ${defender.wetStacks}/3`, defender.x, defender.y - 104, "#8ce9ef", 9);
      if (defender.wetStacks >= 3) {
        defender.wetStacks = 0;
        defender.slowTimer = Math.max(defender.slowTimer, 0.95);
        defender.slowMaxTimer = Math.max(defender.slowMaxTimer, 0.95);
        defender.slowFactor = Math.min(defender.slowFactor || 1, 0.55);
        this.addFloater("湿透了！", defender.x, defender.y - 118, "#b9fbff", 13);
      }
    }

    if (
      defender.state === "heavy" &&
      (defender.character.armorOnHeavy || defender.attack?.armor) &&
      !defender.armorUsed &&
      defender.grounded
    ) {
      defender.armorUsed = true;
      defender.health = Math.max(0, defender.health - absoluteDamage * 0.82);
      defender.flash = 0.12;
      defender.energy = Math.min(MAX_ENERGY, defender.energy + 6);
      this.spawnHitSparks(defender.x, defender.y - 48, "#ffd26f", 7);
      this.addFloater("霸体！", defender.x, defender.y - 84, "#ffd26f", 12);
      this.hitStop = 0.035;
      this.applyFreeze(attacker, defender, attack, 0.68);
      this.applySlow(attacker, defender, attack, 0.65);
      this.applyDamageReflection(attacker, defender, attack.damage, 0.7);
      if (defender.health <= 0) this.knockOut(defender, attacker);
      else if (attacker.health <= 0) this.knockOut(attacker, defender);
      return;
    }

    const nowCombo = attacker.comboTimer > 0 ? attacker.comboCount + 1 : 1;
    attacker.comboCount = Math.min(nowCombo, 10);
    attacker.comboTimer = 1.15;
    const comboScale = attacker.comboCount > 5 ? 1 - (attacker.comboCount - 5) * 0.08 : 1;
    const damage = Math.max(1, absoluteDamage * comboScale);
    this.applyDamageReflection(attacker, defender, damage, 1);
    const hitFromLeft = attacker.x < defender.x;
    defender.health = Math.max(0, defender.health - damage);
    defender.state = "hurt";
    defender.stealthTimer = 0;
    defender.stateTimer = 0;
    defender.hitstun = Math.min(0.72, attack.stun || 0.2) * (defender.character.hitstunResistance || 1);
    if (attacker.comboCount >= 7) {
      defender.hitstun *= clamp(1 - (attacker.comboCount - 6) * 0.15, 0.45, 1);
    }
    defender.facing = hitFromLeft ? -1 : 1;
    defender.hitFrom = attacker.slot;
    defender.vx = (hitFromLeft ? 1 : -1) * attack.knockback;
    if ((attack.launch || 0) > 0) {
      defender.vy = -attack.launch;
      defender.grounded = false;
    }
    defender.flash = 0.11;
    attacker.energy = Math.min(
      MAX_ENERGY,
      attacker.energy +
        (attack.kind === "special" ? 2 : attack.kind === "heavy" ? 9 : 6) +
        (attacker.character.hitEnergyBonus || 0)
    );
    if (attacker.character.lifeSteal && attacker.health > 0) {
      attacker.health = Math.min(attacker.maxHealth, attacker.health + attacker.character.lifeSteal);
      this.addFloater(`+${attacker.character.lifeSteal}`, attacker.x, attacker.y - 93, "#ffb2d0", 9);
    }
    if (attack.charm) {
      defender.charmTimer = attack.charm * (defender.isBoss ? 0.42 : 1);
      defender.charmMaxTimer = defender.charmTimer;
      defender.charmTarget = attacker.slot;
      defender.state = "hurt";
      defender.stateTimer = 0;
      defender.hitstun = Math.max(defender.hitstun, 0.28);
      this.addFloater("心动失控！", defender.x, defender.y - 105, "#ff9cc8", 12);
    }
    defender.energy = Math.min(
      MAX_ENERGY,
      defender.energy + 4 + (defender.character.damageEnergyBonus || 0)
    );
    if (attacker.comboCount >= 10) {
      defender.state = "hurt";
      defender.hitstun = 0.52;
      defender.vy = -210;
      defender.grounded = false;
    }
    this.spawnHitSparks(
      defender.x,
      defender.y - 45,
      attack.kind === "special" ? "#ffd36d" : "#ffe066",
      attack.kind === "special" ? 14 : 8
    );
    this.addFloater(String(Math.round(damage)), defender.x, defender.y - 79, "#fff4c4", 12);
    if (attacker.comboCount >= 2) {
      this.addFloater(`${attacker.comboCount} HIT`, defender.x, defender.y - 100, "#ff8b5f", 11);
    }
    this.shake = Math.max(
      this.shake,
      attack.kind === "special" ? 9 : attack.kind === "heavy" ? 7 : 3.5
    );
    this.hitStop = attack.kind === "special" ? 0.095 : attack.kind === "heavy" ? 0.075 : 0.04;
    this.callbacks.onSound?.(attack.kind === "heavy" ? "heavyHit" : "hit");
    this.applyFreeze(attacker, defender, attack, 1);
    this.applySlow(attacker, defender, attack, 1);
    if (defender.health <= 0) this.knockOut(defender, attacker);
    else if (attacker.health <= 0) this.knockOut(attacker, defender);
  }

  applyDamageReflection(attacker, defender, damage, multiplier = 1) {
    const ratio = defender.character.damageReflect || 0;
    if (ratio <= 0 || attacker.state === "ko") return;
    const reflected = Math.max(1, Math.round(damage * ratio * multiplier));
    attacker.health = Math.max(0, attacker.health - reflected);
    attacker.flash = Math.max(attacker.flash, 0.08);
    this.addFloater(`反伤 ${reflected}`, attacker.x, attacker.y - 108, "#ff9a92", 10);
    this.spawnHitSparks(attacker.x, attacker.y - 42, "#d15b63", 5);
  }

  applySlow(attacker, defender, attack, multiplier = 1) {
    if (defender.state === "ko") return;
    const passiveDuration = attacker.character.slowOnNormal?.[attack.kind] || 0;
    const requestedDuration = attack.slow ?? passiveDuration;
    if (requestedDuration <= 0) return;

    const duration = Math.min(
      2.2,
      requestedDuration * multiplier * (defender.isBoss ? 0.7 : 1)
    );
    const wasSlowed = defender.slowTimer > 0;
    defender.slowTimer = Math.max(defender.slowTimer, duration);
    defender.slowMaxTimer = Math.max(defender.slowMaxTimer || 0, duration);
    defender.slowFactor = Math.min(defender.slowFactor || 1, defender.isBoss ? 0.68 : 0.72);
    if (!wasSlowed) {
      this.addFloater("低音减速", defender.x, defender.y - 106, "#c8d5e8", 10);
    }
  }

  applyFreeze(attacker, defender, attack, multiplier = 1) {
    if (
      defender.state === "ko" ||
      defender.freezeTimer > 0 ||
      defender.freezeImmunity > 0
    ) {
      return;
    }
    const passiveAmount = attacker.character.freezeOnNormal?.[attack.kind] || 0;
    const freezeAmount = attack.freeze ?? passiveAmount;
    if (freezeAmount <= 0) return;

    const resistance = defender.isBoss ? 0.55 : 1;
    defender.freezeGauge = Math.min(100, defender.freezeGauge + freezeAmount * multiplier * resistance);
    for (let i = 0; i < Math.max(2, Math.round(freezeAmount / 5)); i += 1) {
      this.particles.push({
        x: defender.x + random(-16, 16),
        y: defender.y - random(22, 68),
        vx: random(-28, 28),
        vy: random(-42, -10),
        life: random(0.2, 0.42),
        maxLife: 0.42,
        size: random(2, 4),
        color: Math.random() > 0.45 ? "#dffcff" : "#71d8f2",
        gravity: -10
      });
    }
    if (defender.freezeGauge < 100) return;

    const duration = defender.isBoss ? 0.58 : 1.15;
    defender.freezeGauge = 100;
    defender.freezeTimer = duration;
    defender.freezeMaxTimer = duration;
    defender.freezeParticleTimer = 0;
    defender.state = "frozen";
    defender.stateTimer = 0;
    defender.attack = null;
    defender.vx = 0;
    defender.charmTimer = 0;
    defender.hitstun = 0;
    this.spawnHitSparks(defender.x, defender.y - 42, "#c8f7ff", 14);
    this.addFloater("冻住啦！", defender.x, defender.y - 100, "#e7fdff", 15);
    this.shake = Math.max(this.shake, defender.isBoss ? 4 : 7);
    this.hitStop = Math.max(this.hitStop, 0.055);
    this.callbacks.onSound?.("wave");
  }

  breakGuard(fighter) {
    fighter.guard = 0;
    fighter.guardDrain = 0;
    fighter.state = "stunned";
    fighter.stateTimer = 0;
    fighter.hitstun = fighter.isBoss ? 0.65 : 0.88;
    fighter.vx = 0;
    this.addFloater("破防！", fighter.x, fighter.y - 86, "#ff7b7f", 14);
    this.callbacks.onSound?.("break");
    this.shake = Math.max(this.shake, 8);
  }

  knockOut(fighter, attacker) {
    if (
      fighter.slot === 1 &&
      this.bossPhaseTwo &&
      !this.bossPhaseTwoActive
    ) {
      this.beginBossSecondPhase();
      return;
    }
    if (fighter.isTrainingDummy) {
      fighter.health = 0;
      fighter.ghostHealth = 0;
      fighter.state = "idle";
      fighter.stateTimer = 0;
      fighter.vx = 0;
      fighter.vy = 0;
      fighter.grounded = true;
      fighter.attack = null;
      fighter.invulnerable = 0;
      fighter.trainingRefillTimer = 0.8;
      this.addFloater("木偶重置中…", fighter.x, fighter.y - 94, "#ffe28a", 11);
      return;
    }
    fighter.health = 0;
    fighter.state = "ko";
    fighter.stateTimer = 0;
    fighter.vx = Math.sign(fighter.x - attacker.x) * 190;
    fighter.vy = -240;
    fighter.grounded = false;
    fighter.attack = null;
    this.slowMo = 1.25;
    this.finishRound(1 - fighter.slot, "ko");
  }

  beginBossSecondPhase() {
    const boss = this.fighters[1];
    const player = this.fighters[0];
    const next = this.bossPhaseTwo;
    this.bossPhaseTwoActive = true;
    boss.character = next;
    boss.maxHealth = next.health;
    boss.health = next.health;
    boss.ghostHealth = next.health;
    boss.maxGuard = MAX_GUARD * (next.guardMultiplier || 1);
    boss.guard = boss.maxGuard;
    boss.startX = 440;
    boss.x = 440;
    boss.y = GROUND_Y;
    boss.vx = 0;
    boss.vy = 0;
    boss.grounded = true;
    boss.state = "idle";
    boss.attack = null;
    boss.invulnerable = 2;
    boss.energy = 0;
    player.x = 200;
    player.y = GROUND_Y;
    player.vx = 0;
    player.vy = 0;
    player.state = "idle";
    player.attack = null;
    player.invulnerable = 2;
    this.projectiles.length = 0;
    this.explosions.length = 0;
    this.roseField = null;
    this.doodleLeash = null;
    this.stage = STAGE_CONFIG[next.stageId] || this.stage;
    drawBackdrop(this.backdropCanvas.getContext("2d"), VIEW_WIDTH, VIEW_HEIGHT, this.stage, 0);
    this.phase = "bossPhase";
    this.phaseTimer = 1.9;
    this.announcer = "第二阶段";
    this.roundSubtitle = `${next.name} · ${next.title}`;
    this.shake = 7;
    this.callbacks.onSound?.("special");
  }

  updateProjectiles(dt) {
    for (const projectile of this.projectiles) {
      projectile.age += dt;
      projectile.ttl -= dt;
      if (["bubble", "bigbubble", "water"].includes(projectile.kind)) {
        projectile.trailTimer = (projectile.trailTimer ?? 0) - dt;
        if (projectile.trailTimer <= 0 && projectile.ttl > 0) {
          projectile.trailTimer = projectile.kind === "bigbubble" ? 0.035 : 0.055;
          const large = projectile.kind === "bigbubble";
          const direction = Math.sign(projectile.vx) || 1;
          for (let i = 0; i < (large ? 3 : 2); i += 1) {
            this.particles.push({
              x: projectile.x - direction * random(4, large ? 24 : 16),
              y: projectile.y + random(-large ? 11 : 7, large ? 11 : 7),
              vx: -direction * random(6, 28),
              vy: random(-18, 18),
              life: random(0.18, 0.36),
              maxLife: 0.36,
              size: random(2, large ? 6 : 4),
              color: Math.random() > 0.42 ? "#c8fcff" : "#58cbd5",
              gravity: -6
            });
          }
        }
      }
      projectile.vy += projectile.gravity * dt;
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      if (projectile.y >= GROUND_Y - projectile.height / 2 && projectile.gravity > 0) {
        projectile.y = GROUND_Y - projectile.height / 2;
        projectile.vy *= -0.35;
        projectile.vx *= 0.82;
        if (Math.abs(projectile.vy) < 20) projectile.vy = 0;
      }
      if (
        projectile.ttl <= 0 ||
        projectile.x < ARENA_LEFT - 60 ||
        projectile.x > ARENA_RIGHT + 60
      ) {
        projectile.dead = true;
        continue;
      }

      const opponent = this.fighters[1 - projectile.owner];
      const verticalDistance = Math.abs(projectile.y - (opponent.y - opponent.height * 0.48));
      const horizontalDistance = Math.abs(projectile.x - opponent.x);
      if (
        !projectile.dead &&
        verticalDistance < opponent.height * 0.45 + projectile.height / 2 &&
        horizontalDistance < opponent.width * 0.55 + projectile.width / 2
      ) {
        projectile.dead = true;
        const owner = this.fighters[projectile.owner];
        this.hitFighter(owner, opponent, {
          kind: projectile.kind === "whiteink" ? "special" : projectile.damage > 16 ? "heavy" : "light",
          damage: projectile.damage,
          guardDamage: projectile.guardDamage,
          stun: projectile.stun || 0.2,
          knockback: projectile.damage > 16 ? 180 : 82,
          launch: projectile.damage > 16 ? 95 : 0,
          charm: projectile.charm || 0,
          poison: projectile.poison || null,
          freeze: projectile.freeze || 0,
          slow: projectile.slow || 0
        }, "projectile");
        if (["bubble", "bigbubble", "water"].includes(projectile.kind)) {
          this.spawnHitSparks(
            projectile.x,
            projectile.y,
            projectile.kind === "bigbubble" ? "#bffcff" : "#77e2e8",
            projectile.kind === "water" ? 4 : projectile.kind === "bigbubble" ? 12 : 7
          );
          if (projectile.kind === "bigbubble") {
            this.addFloater("哗啦！", projectile.x, projectile.y - 24, "#bffcff", 11);
            this.shake = Math.max(this.shake, 4);
          }
        }
        if (["iceshard", "frostorb", "icewave"].includes(projectile.kind)) {
          this.spawnHitSparks(
            projectile.x,
            projectile.y,
            projectile.kind === "icewave" ? "#e8feff" : "#9ceaff",
            projectile.kind === "icewave" ? 13 : 7
          );
        }
        if (projectile.kind === "doodle") {
          this.explosions.push({
            owner: projectile.owner,
            x: projectile.x,
            y: projectile.y,
            delay: 0.1,
            life: 0.42,
            radius: 58,
            damage: 8,
            guardDamage: 16,
            triggered: false
          });
        }
        continue;
      }

      const defender = opponent;
      if (
        defender.isAttacking() &&
        defender.state === "light" &&
        defender.attack &&
        !defender.attack.hit &&
        defender.stateTimer >= defender.attack.activeStart &&
        Math.abs(defender.x - projectile.x) < defender.attack.reach + 24 &&
        Math.abs(defender.y - projectile.y) < 70
      ) {
        projectile.dead = true;
        defender.energy = Math.min(MAX_ENERGY, defender.energy + 5);
        this.spawnHitSparks(projectile.x, projectile.y, "#fff1a8", 4);
        this.addFloater("CUT!", projectile.x, projectile.y - 12, "#fff1a8", 9);
      }
    }
    this.projectiles = this.projectiles.filter((projectile) => !projectile.dead);
  }

  updateExplosions(dt) {
    for (const explosion of this.explosions) {
      explosion.delay -= dt;
      explosion.life -= dt;
      if (!explosion.triggered && explosion.delay <= 0) {
        explosion.triggered = true;
        const owner = this.fighters[explosion.owner];
        const target = this.fighters[1 - explosion.owner];
        if (
          target &&
          target.state !== "ko" &&
          target.invulnerable <= 0 &&
          Math.abs(target.x - explosion.x) <= explosion.radius &&
          Math.abs(target.y - explosion.y) <= 68
        ) {
          this.hitFighter(owner, target, {
            kind: "heavy",
            damage: explosion.damage,
            guardDamage: explosion.guardDamage,
            stun: 0.34,
            knockback: 150,
            launch: 95
          }, "doodle-explosion");
        }
        this.spawnHitSparks(
          explosion.x,
          explosion.y,
          Math.random() > 0.5 ? "#54d7d5" : "#ef75ad",
          12
        );
        this.shake = Math.max(this.shake, 6);
        this.callbacks.onSound?.("heavyHit");
      }
    }
    this.explosions = this.explosions.filter((explosion) => explosion.life > 0);
  }

  updateDoodleLeash(dt) {
    const leash = this.doodleLeash;
    if (!leash) return;
    const owner = this.fighters[leash.owner];
    const target = this.fighters[leash.target];
    if (!owner || !target || owner.state === "ko" || target.state === "ko") {
      this.doodleLeash = null;
      return;
    }

    leash.timer += dt;
    target.state = "stunned";
    target.stateTimer = 0;
    target.hitstun = 0.2;
    target.attack = null;
    target.vx = 0;
    target.vy = 0;
    target.y = GROUND_Y;
    target.grounded = true;

    if (leash.phase === "pull") {
      const pullX = owner.x + leash.direction * 54;
      target.x = moveTowards(target.x, pullX, 640 * dt);
      if (leash.timer >= leash.pullTime) {
        leash.phase = "push";
        leash.timer = 0;
        this.addFloater("甩远！", target.x, target.y - 94, "#b4f7f8", 13);
        this.shake = Math.max(this.shake, 4);
      }
      return;
    }

    const pushX = clamp(
      owner.x + leash.direction * 220,
      ARENA_LEFT + 14,
      ARENA_RIGHT - 14
    );
    target.x = moveTowards(target.x, pushX, 760 * dt);
    if (leash.timer < leash.pushTime) return;

    const hitX = target.x;
    const hitY = target.y;
    this.hitFighter(owner, target, {
      kind: "special",
      damage: leash.blocked ? 7 : 16,
      guardDamage: leash.blocked ? 16 : 32,
      stun: 0.44,
      knockback: 0,
      launch: 0
    }, "doodle-leash");
    target.vx = 0;
    for (let i = 0; i < 12; i += 1) {
      this.particles.push({
        x: hitX + random(-20, 20),
        y: hitY - random(18, 70),
        vx: random(-90, 90),
        vy: random(-105, -30),
        life: random(0.25, 0.48),
        maxLife: 0.48,
        size: random(2, 5),
        color: i % 2 ? "#57d7d4" : "#ef79ad",
        gravity: 150
      });
    }
    this.addFloater("crazy club!", hitX, hitY - 112, "#dffbfb", 12);
    this.doodleLeash = null;
  }

  updateRoseField(dt) {
    if (!this.roseField) return;
    const field = this.roseField;
    field.delay -= dt;
    field.life -= dt;

    if (!field.burst && field.delay <= 0) {
      field.burst = true;
      const owner = this.fighters[field.owner];
      const opponent = this.fighters[1 - field.owner];
      this.shake = 13;
      this.hitStop = 0.09;
      for (let i = 0; i < 18; i += 1) {
        this.particles.push({
          x: random(44, VIEW_WIDTH - 44),
          y: GROUND_Y - random(0, 18),
          vx: random(-28, 28),
          vy: random(-150, -55),
          life: random(0.6, 1.2),
          maxLife: 1.2,
          size: random(2, 5),
          color: Math.random() > 0.5 ? "#d84f76" : "#bd324f",
          gravity: 130
        });
      }
      if (opponent.state !== "ko") {
        this.addFloater("致命玫瑰", opponent.x, opponent.y - 98, "#ff6e91", 15);
        opponent.health = 0;
        opponent.invulnerable = 0;
        this.knockOut(opponent, owner);
        this.callbacks.onSound?.("heavyHit");
      }
    }

    if (field.life <= 0) {
      this.roseField = null;
    }
  }

  applyPhysics(fighter, dt) {
    if (fighter.isTrainingDummy) {
      fighter.x = fighter.startX;
      fighter.y = GROUND_Y;
      fighter.vx = 0;
      fighter.vy = 0;
      fighter.grounded = true;
      return;
    }
    if (!fighter.grounded) {
      fighter.vy += GRAVITY * dt;
    }
    fighter.x += fighter.vx * dt;
    fighter.y += fighter.vy * dt;

    if (fighter.x < ARENA_LEFT) {
      fighter.x = ARENA_LEFT;
      fighter.vx = Math.max(0, fighter.vx);
    }
    if (fighter.x > ARENA_RIGHT) {
      fighter.x = ARENA_RIGHT;
      fighter.vx = Math.min(0, fighter.vx);
    }

    if (fighter.y >= GROUND_Y) {
      const impactVelocity = fighter.vy;
      fighter.y = GROUND_Y;
      fighter.vy = 0;
      if (!fighter.grounded) {
        fighter.grounded = true;
        fighter.airAttackUsed = false;
        fighter.landingTimer = clamp(impactVelocity / 1300, 0.05, 0.14);
        this.spawnDust(fighter.x, fighter.y, 5);
      }
      if (fighter.state === "jump") fighter.setIdle();
    } else {
      fighter.grounded = false;
      if (fighter.state === "walk") {
        fighter.state = "jump";
        fighter.stateTimer = 0;
      }
    }
  }

  separateFighters() {
    const [a, b] = this.fighters;
    if (a.state === "ko" || b.state === "ko") return;
    if (Math.abs(a.y - b.y) > 30) return;
    if (a.state === "dash" || b.state === "dash") return;
    const distance = b.x - a.x;
    const overlap = 28 - Math.abs(distance);
    if (overlap > 0) {
      const direction = distance >= 0 ? 1 : -1;
      a.x = clamp(a.x - direction * overlap * 0.5, ARENA_LEFT, ARENA_RIGHT);
      b.x = clamp(b.x + direction * overlap * 0.5, ARENA_LEFT, ARENA_RIGHT);
    }
  }

  updateTutorial(dt) {
    if (this.tutorialStep >= TUTORIAL_STEPS.length) {
      this.tutorialEndTimer -= dt;
      if (this.tutorialEndTimer <= 0 && this.phase === "fight") {
        this.result = {
          tutorial: true,
          win: true,
          draw: false,
          winner: 0,
          reason: "tutorial",
          round: 1,
          wins: [1, 0],
          timer: this.timer,
          elapsed: this.timeElapsed,
          mode: "tutorial",
          stageId: this.config.stageId,
          playerCharacter: this.config.players[0].character,
          opponentCharacter: this.config.players[1].character
        };
        this.finishMatch();
      }
      return;
    }

    const player = this.fighters[0];
    const dummy = this.fighters[1];
    const step = TUTORIAL_STEPS[this.tutorialStep];
    let complete = false;

    if (step.id === "keys") {
      complete = player.state === "light" && player.stateTimer <= 0.12;
    } else if (step.id === "move") {
      complete = Math.abs(player.x - dummy.x) < 68;
    } else if (step.id === "jump") {
      complete = !player.grounded && player.y < GROUND_Y - 6;
    } else if (step.id === "guard") {
      complete = player.state === "guard";
    } else if (step.id === "light" || step.id === "heavy") {
      complete = dummy.health < this.tutorialStepHealth - 0.01;
    } else if (step.id === "special") {
      complete = this.tutorialSpecialStarted && player.state === "special";
    }

    if (complete) {
      this.advanceTutorialStep();
    }
  }

  advanceTutorialStep() {
    this.tutorialStep += 1;
    const player = this.fighters[0];
    const dummy = this.fighters[1];
    dummy.health = dummy.maxHealth;
    dummy.ghostHealth = dummy.maxHealth;
    dummy.state = "idle";
    dummy.stateTimer = 0;
    dummy.vx = 0;
    this.tutorialSpecialStarted = false;

    if (this.tutorialStep < TUTORIAL_STEPS.length) {
      const next = TUTORIAL_STEPS[this.tutorialStep];
      if (next.id === "heavy" || next.id === "special") {
        dummy.x = clamp(player.x + player.facing * 54, ARENA_LEFT + 20, ARENA_RIGHT - 20);
      }
      if (next.id === "special") {
        player.energy = MAX_ENERGY;
        this.addFloater("能量已满！", player.x, player.y - 88, "#ffe16d", 13);
      }
      this.tutorialStepHealth = dummy.health;
      this.addFloater("完成！", player.x, player.y - 76, "#72e29a", 14);
      this.callbacks.onTutorialStep?.({
        index: this.tutorialStep,
        total: TUTORIAL_STEPS.length,
        ...next
      });
      return;
    }

    this.tutorialEndTimer = 1.55;
    this.announcer = "训练完成！";
    this.roundSubtitle = "移动、跳跃、防御、轻重击和必杀，你都会了。";
    this.addFloater("全部完成！", VIEW_WIDTH / 2, 142, "#ffe16d", 22);
    this.callbacks.onTutorialStep?.({
      index: TUTORIAL_STEPS.length,
      total: TUTORIAL_STEPS.length,
      id: "complete",
      title: "训练完成",
      instruction: "现在可以去挑战第一关 Boss 了。"
    });
  }

  finishRound(winner, reason) {
    if (this.phase !== "fight") return;
    this.phase = "ko";
    this.phaseTimer = 2.25;
    if (winner >= 0) {
      this.wins[winner] += 1;
    }
    const wonMatch = winner >= 0 && this.wins[winner] >= this.roundsToWin;
    const exhausted = this.round >= this.maxRounds;
    const playerWon = winner === 0;
    const draw = winner < 0;
    if (reason === "time" && !draw) {
      this.announcer = playerWon ? "时间到 · 获胜" : "时间到 · 落败";
      this.roundSubtitle = playerWon
        ? "对手剩余血量更少，本回合由你获胜。"
        : "你的剩余血量更少，本回合判负。";
    } else if (draw) {
      this.announcer = "时间到 · 平局";
      this.roundSubtitle = "双方血量相同，调整策略再来一次。";
    } else if (playerWon) {
      this.announcer = "对手被击倒！";
      this.roundSubtitle = "漂亮的一局，准备迎接下一场。";
    } else {
      this.announcer = "你被击倒了";
      this.roundSubtitle = this.mode === "boss"
        ? "别急着重试：先观察对方起手，再按住 S / 盾防御。"
        : "按 S / 盾可以防御；挡完立刻反击会更稳。";
    }

    if (wonMatch || exhausted) {
      this.result = {
        win: playerWon,
        draw,
        winner,
        reason,
        round: this.round,
        wins: [...this.wins],
        timer: this.timer,
        elapsed: this.timeElapsed,
        mode: this.mode,
        stageId: this.config.stageId,
        playerCharacter: this.fighters[0].character,
        opponentCharacter: this.fighters[1].character,
        roundSubtitle: this.roundSubtitle
      };
    }
  }

  beginRound() {
    this.timer = this.matchTime;
    this.phase = "ready";
    this.phaseTimer = 2.05;
    this.projectiles.length = 0;
    this.explosions.length = 0;
    this.roseField = null;
    this.doodleLeash = null;
    this.particles.length = 0;
    this.floaters.length = 0;
    this.announcer = `ROUND ${this.round}`;
    for (const fighter of this.fighters) {
      fighter.resetRound();
    }
    if (this.mode === "training" && this.fighters[0]) {
      this.fighters[0].energy = MAX_ENERGY;
    }
  }

  finishMatch() {
    if (this.phase === "matchEnd") return;
    this.phase = "matchEnd";
    if (!this.result) {
      this.result = {
        win: this.wins[0] > this.wins[1],
        draw: this.wins[0] === this.wins[1],
        winner: this.wins[0] === this.wins[1] ? -1 : this.wins[0] > this.wins[1] ? 0 : 1,
        reason: "complete",
        round: this.round,
        wins: [...this.wins],
        timer: this.timer,
        elapsed: this.timeElapsed,
        mode: this.mode,
        stageId: this.config.stageId,
        playerCharacter: this.fighters[0].character,
        opponentCharacter: this.fighters[1].character,
        roundSubtitle: this.roundSubtitle
      };
    }
    this.resultSent = true;
    this.callbacks.onMatchEnd?.(this.result);
  }

  updateAmbient(dt) {
    this.shake = Math.max(0, this.shake - dt * 20);
    this.updateParticles(dt);
    for (const floater of this.floaters) {
      floater.y += floater.vy * dt;
      floater.life -= dt;
    }
    this.floaters = this.floaters.filter((floater) => floater.life > 0);
  }

  updateParticles(dt) {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.vy += (particle.gravity || 0) * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }

  spawnHitSparks(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random(0, Math.PI * 2);
      const speed = random(35, 160);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: random(0.14, 0.35),
        maxLife: 0.35,
        size: random(2, 5),
        color,
        gravity: 180
      });
    }
  }

  spawnDust(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      this.particles.push({
        x: x + random(-10, 10),
        y: y - random(0, 4),
        vx: random(-35, 35),
        vy: random(-35, -8),
        life: random(0.2, 0.42),
        maxLife: 0.42,
        size: random(2, 4),
        color: "#d8c6a1",
        gravity: 45
      });
    }
  }

  addFloater(text, x, y, color, size = 10) {
    this.floaters.push({
      text,
      x,
      y,
      vy: -25,
      life: 0.75,
      maxLife: 0.75,
      color,
      size
    });
  }

  createSnapshot() {
    return {
      phase: this.phase,
      phaseTimer: this.phaseTimer,
      round: this.round,
      wins: [...this.wins],
      timer: this.timer,
      result: this.result,
      announcer: this.announcer,
      roseField: this.roseField ? { ...this.roseField } : null,
      doodleLeash: this.doodleLeash ? { ...this.doodleLeash } : null,
      fighters: this.fighters.map((fighter) => ({
        x: fighter.x,
        y: fighter.y,
        vx: fighter.vx,
        vy: fighter.vy,
        facing: fighter.facing,
        health: fighter.health,
        ghostHealth: fighter.ghostHealth,
        energy: fighter.energy,
        guard: fighter.guard,
        state: fighter.state,
        stateTimer: fighter.stateTimer,
        grounded: fighter.grounded,
        flash: fighter.flash,
        comboCount: fighter.comboCount,
        comboTimer: fighter.comboTimer,
        stealthTimer: fighter.stealthTimer,
        charmTimer: fighter.charmTimer,
        charmMaxTimer: fighter.charmMaxTimer,
        charmTarget: fighter.charmTarget,
        counterTimer: fighter.counterTimer,
        armorUsed: fighter.armorUsed,
        ridingMoto: fighter.ridingMoto,
        motoTimer: fighter.motoTimer,
        slowTimer: fighter.slowTimer,
        slowMaxTimer: fighter.slowMaxTimer,
        slowFactor: fighter.slowFactor,
        hasteTimer: fighter.hasteTimer,
        hasteMaxTimer: fighter.hasteMaxTimer,
        hasteFactor: fighter.hasteFactor,
        rageTimer: fighter.rageTimer,
        rageMaxTimer: fighter.rageMaxTimer,
        rageSpeedFactor: fighter.rageSpeedFactor,
        rageDamageFactor: fighter.rageDamageFactor,
        poisonTimer: fighter.poisonTimer,
        poisonMaxTimer: fighter.poisonMaxTimer,
        poisonTick: fighter.poisonTick,
        poisonDamage: fighter.poisonDamage,
        poisonInterval: fighter.poisonInterval,
        poisonSource: fighter.poisonSource,
        freezeGauge: fighter.freezeGauge,
        freezeTimer: fighter.freezeTimer,
        freezeMaxTimer: fighter.freezeMaxTimer,
        freezeImmunity: fighter.freezeImmunity,
        damageReductionTimer: fighter.damageReductionTimer,
        damageReduction: fighter.damageReduction,
        trainingRefillTimer: fighter.trainingRefillTimer,
        landingTimer: fighter.landingTimer
      })),
      projectiles: this.projectiles.map((projectile) => ({ ...projectile })),
      explosions: this.explosions.map((explosion) => ({ ...explosion }))
    };
  }

  applySnapshot(snapshot, dt = 1 / 60) {
    if (!snapshot) return;
    const phaseChanged = this.phase !== snapshot.phase || this.round !== snapshot.round;
    this.phase = snapshot.phase;
    this.phaseTimer = snapshot.phaseTimer;
    this.round = snapshot.round;
    this.wins = [...snapshot.wins];
    this.timer = snapshot.timer;
    this.announcer = snapshot.announcer;
    this.result = snapshot.result;
    this.roseField = snapshot.roseField ? { ...snapshot.roseField } : null;
    this.doodleLeash = snapshot.doodleLeash ? { ...snapshot.doodleLeash } : null;
    snapshot.fighters.forEach((data, index) => {
      const fighter = this.fighters[index];
      if (!fighter) return;
      const { x, y, ...state } = data;
      const previousX = fighter.x;
      const previousY = fighter.y;
      Object.assign(fighter, state);
      const teleportDistance = Math.abs(x - previousX);
      if (phaseChanged || teleportDistance > 90) {
        fighter.x = x;
        fighter.y = y;
      } else {
        const smoothing = clamp(dt * 24, 0.2, 0.58);
        fighter.x = lerp(previousX, x, smoothing);
        fighter.y = lerp(previousY, y, smoothing);
      }
    });
    this.projectiles = snapshot.projectiles || [];
    this.explosions = snapshot.explosions || [];
    if (this.phase === "matchEnd" && this.result && !this.resultSent) {
      this.resultSent = true;
      this.callbacks.onMatchEnd?.(this.result);
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.save();
    if (this.shake > 0) {
      ctx.translate(random(-this.shake, this.shake), random(-this.shake, this.shake));
    }
    ctx.drawImage(this.backdropCanvas, 0, 0);
    this.drawStageMarkers(ctx);
    this.drawProjectiles(ctx);
    this.drawExplosions(ctx);
    this.drawRoseField(ctx);
    this.drawFighters(ctx);
    this.drawDoodleLeash(ctx);
    this.drawParticles(ctx);
    this.drawWeather(ctx);
    ctx.restore();

    this.drawHUD(ctx);
    if (this.tutorial && this.phase !== "matchEnd") {
      this.drawTutorial(ctx);
    }
    this.drawAnnouncements(ctx);
  }

  drawStageMarkers(ctx) {
    ctx.save();
    if (this.stage.name.includes("教室")) {
      ctx.globalCompositeOperation = "screen";
      for (let i = 0; i < 15; i += 1) {
        const drift = (this.now * (4 + (i % 4)) + i * 47) % 430;
        const x = 178 + drift;
        const y = 88 + ((i * 37 + Math.sin(this.now + i) * 10) % 142);
        ctx.globalAlpha = 0.035 + (i % 3) * 0.018;
        ctx.fillStyle = i % 2 ? "#ffe6a8" : "#bfe9f7";
        ctx.fillRect(Math.round(x), Math.round(y), i % 3 === 0 ? 3 : 2, 2);
      }
      const light = ctx.createLinearGradient(336, 74, 238, 292);
      light.addColorStop(0, "rgba(154, 211, 231, 0.12)");
      light.addColorStop(1, "rgba(255, 231, 174, 0)");
      ctx.globalAlpha = 1;
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.moveTo(342, 78);
      ctx.lineTo(410, 78);
      ctx.lineTo(348, 292);
      ctx.lineTo(226, 292);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "rgba(12, 16, 34, 0.18)";
    ctx.fillRect(0, GROUND_Y, VIEW_WIDTH, 2);
    ctx.fillStyle = "rgba(255, 244, 210, 0.16)";
    ctx.fillRect(82, GROUND_Y + 5, VIEW_WIDTH - 164, 1);
    ctx.fillStyle = "rgba(255, 245, 214, 0.35)";
    ctx.font = "700 7px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText(this.stage.subtitle, VIEW_WIDTH / 2, 351);
    ctx.restore();
  }

  drawWeather(ctx) {
    if (!this.fighters.some((fighter) => fighter.character.id === "xiaoyi")) return;
    ctx.save();
    ctx.fillStyle = "rgba(75, 92, 116, 0.08)";
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.strokeStyle = "rgba(208, 231, 242, 0.42)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 54; i += 1) {
      const speed = 235 + (i % 6) * 24;
      const x = ((i * 53 + this.now * 44) % (VIEW_WIDTH + 90)) - 45;
      const y = (i * 31 + this.now * speed) % VIEW_HEIGHT;
      const length = 8 + (i % 4) * 3;
      ctx.beginPath();
      ctx.moveTo(Math.round(x), Math.round(y));
      ctx.lineTo(Math.round(x - 4), Math.round(y + length));
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(207, 232, 243, 0.45)";
    for (let i = 0; i < 9; i += 1) {
      const phase = (this.now * 1.6 + i * 0.27) % 1;
      if (phase > 0.26) continue;
      const x = 40 + i * 69;
      const spread = Math.round(phase * 32);
      ctx.fillRect(x - spread, GROUND_Y - 2, 3, 2);
      ctx.fillRect(x + spread, GROUND_Y - 2, 3, 2);
      ctx.fillRect(x - 1, GROUND_Y - 5 - spread * 0.22, 2, 3);
    }
    ctx.restore();
  }

  drawFighter(ctx, fighter) {
    const viewerIndex = this.playType === "online" ? this.localIndex : 0;
    if (!this.isFighterVisibleToViewer(fighter, viewerIndex)) {
      return;
    }
    const stealthAlpha = fighter.stealthTimer > 0
      ? 0.1 + (Math.sin(this.now * 13 + fighter.slot) + 1) * 0.035
      : null;
    const options = {
      state: fighter.state,
      stateTimer: fighter.stateTimer,
      facing: fighter.facing,
      time: this.now + fighter.slot * 0.6,
      vx: fighter.vx,
      vy: fighter.vy,
      landingTimer: fighter.landingTimer,
      flash: fighter.flash > 0,
      alpha: stealthAlpha ?? (fighter.invulnerable > 0 && Math.floor(this.now * 24) % 2 ? 0.55 : 1)
    };
    if (stealthAlpha !== null) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = fighter.character.accent || "#8bdcff";
      ctx.fillRect(Math.round(fighter.x - 18), Math.round(fighter.y - 3), 36, 3);
      ctx.fillRect(Math.round(fighter.x - 12), Math.round(fighter.y - 7), 8, 2);
      ctx.fillRect(Math.round(fighter.x + 5), Math.round(fighter.y - 7), 8, 2);
      ctx.restore();
    }
    if (fighter.slowTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.36 + Math.sin(this.now * 5) * 0.1;
      ctx.strokeStyle = "#e8cf92";
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(fighter.x - 23), Math.round(fighter.y - 78), 46, 76);
      ctx.fillStyle = "#f5df9f";
      ctx.fillRect(Math.round(fighter.x - 1), Math.round(fighter.y - 94), 3, 8);
      ctx.fillRect(Math.round(fighter.x - 7), Math.round(fighter.y - 91), 14, 2);
      ctx.restore();
    }
    if (fighter.damageReductionTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + Math.sin(this.now * 5) * 0.12;
      ctx.strokeStyle = "#ffe18b";
      ctx.lineWidth = 3;
      ctx.strokeRect(Math.round(fighter.x - 24), Math.round(fighter.y - 77), 48, 74);
      ctx.fillStyle = "#ffe18b";
      ctx.fillRect(Math.round(fighter.x - 20), Math.round(fighter.y - 89), 5, 5);
      ctx.fillRect(Math.round(fighter.x + 15), Math.round(fighter.y - 89), 5, 5);
      ctx.restore();
    }
    if (fighter.hasteTimer > 0) {
      ctx.save();
      ctx.globalAlpha = 0.28 + Math.sin(this.now * 16) * 0.12;
      ctx.fillStyle = "#fff1a3";
      for (let i = 0; i < 4; i += 1) {
        const offset = 18 + i * 8;
        ctx.fillRect(fighter.x - fighter.facing * offset, fighter.y - 62 + i * 10, 14, 2);
      }
      ctx.strokeStyle = "#ffe46b";
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(fighter.x - 22), Math.round(fighter.y - 74), 44, 70);
      ctx.restore();
    }
    if (fighter.rageTimer > 0) {
      ctx.save();
      const flicker = Math.sin(this.now * 18) > 0 ? 1 : 0.65;
      ctx.globalAlpha = 0.48 + flicker * 0.18;
      ctx.fillStyle = "#ff733d";
      ctx.fillRect(Math.round(fighter.x - 19), Math.round(fighter.y - 73), 5, 24);
      ctx.fillRect(Math.round(fighter.x + 14), Math.round(fighter.y - 65), 5, 31);
      ctx.fillStyle = "#ffd05b";
      ctx.fillRect(Math.round(fighter.x - 13), Math.round(fighter.y - 82), 4, 14);
      ctx.fillRect(Math.round(fighter.x + 9), Math.round(fighter.y - 78), 4, 18);
      ctx.fillRect(Math.round(fighter.x - 3), Math.round(fighter.y - 88), 6, 10);
      ctx.restore();
    }
    if (fighter.ridingMoto) {
      this.drawMotorcycle(ctx, fighter);
    }
    if (fighter.isBoss) {
      const phase = fighter.healthRatio < 0.45 ? 2 : 1;
      drawBoss(ctx, fighter.x, fighter.y, fighter.character, {
        ...options,
        scale: 1.12,
        phase
      });
      if (phase === 2) {
        ctx.save();
        ctx.globalAlpha = 0.12 + Math.sin(this.now * 4) * 0.04;
        ctx.fillStyle = fighter.character.accent;
        ctx.fillRect(fighter.x - 35, fighter.y - 90, 70, 90);
        ctx.restore();
      }
    } else {
      drawStudent(ctx, fighter.x, fighter.y, fighter.character, {
        ...options,
        scale: 1.02
      });
    }

    if (fighter.freezeTimer > 0) {
      ctx.save();
      const x = Math.round(fighter.x);
      const y = Math.round(fighter.y);
      const pulse = 0.7 + Math.sin(this.now * 12) * 0.08;

      ctx.globalAlpha = 0.92;
      ctx.fillStyle = "#245765";
      ctx.fillRect(x - 19, y - 78, 38, 79);
      ctx.fillRect(x - 23, y - 70, 46, 63);
      ctx.fillRect(x - 16, y - 84, 32, 91);

      ctx.globalAlpha = pulse;
      ctx.fillStyle = "#84dcef";
      ctx.fillRect(x - 17, y - 76, 34, 75);
      ctx.fillRect(x - 21, y - 68, 42, 59);
      ctx.fillRect(x - 14, y - 82, 28, 85);

      ctx.globalAlpha = 0.42;
      ctx.fillStyle = "#eaffff";
      ctx.fillRect(x - 12, y - 75, 7, 66);
      ctx.fillRect(x - 17, y - 68, 4, 42);
      ctx.fillRect(x + 9, y - 72, 4, 50);
      ctx.fillRect(x + 3, y - 23, 12, 5);
      ctx.fillRect(x - 16, y - 18, 9, 3);

      ctx.globalAlpha = 0.86;
      ctx.fillStyle = "#e9ffff";
      ctx.fillRect(x - 2, y - 78, 2, 12);
      ctx.fillRect(x - 7, y - 65, 3, 15);
      ctx.fillRect(x + 6, y - 56, 2, 19);
      ctx.fillRect(x - 13, y - 40, 5, 2);
      ctx.fillRect(x + 2, y - 35, 8, 2);

      ctx.globalAlpha = 0.9;
      ctx.fillStyle = "#dffcff";
      ctx.beginPath();
      ctx.moveTo(x - 17, y - 83);
      ctx.lineTo(x - 7, y - 92);
      ctx.lineTo(x - 2, y - 82);
      ctx.lineTo(x + 7, y - 90);
      ctx.lineTo(x + 15, y - 81);
      ctx.lineTo(x + 17, y - 77);
      ctx.lineTo(x - 17, y - 77);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (fighter.energy >= MAX_ENERGY) {
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(this.now * 8) * 0.2;
      ctx.strokeStyle = fighter.character.accent || "#ffe173";
      ctx.lineWidth = 2;
      ctx.strokeRect(Math.round(fighter.x - 18), Math.round(fighter.y - 76), 36, 72);
      ctx.restore();
    }
  }

  isFighterVisibleToViewer(fighter, viewerIndex = this.localIndex) {
    return !(fighter.stealthTimer > 0 && fighter.slot !== viewerIndex);
  }

  drawFighters(ctx) {
    this.drawFighter(ctx, this.fighters[0]);
    this.drawFighter(ctx, this.fighters[1]);
  }

  drawMotorcycle(ctx, fighter) {
    const x = Math.round(fighter.x);
    const y = Math.round(fighter.y);
    const direction = fighter.facing;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction, 1);
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = "#181a22";
    ctx.fillRect(-32, -4, 64, 6);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i % 2 ? "#cf4c59" : "#efe4d4";
      ctx.fillRect(-42 - i * 11, -24 - i * 3, 13 + i * 5, 2);
    }
    ctx.fillStyle = "#090a0e";
    ctx.fillRect(-25, -18, 14, 14);
    ctx.fillRect(13, -18, 14, 14);
    ctx.fillStyle = "#565965";
    ctx.fillRect(-22, -15, 8, 8);
    ctx.fillRect(16, -15, 8, 8);
    ctx.fillStyle = "#1b1d25";
    ctx.fillRect(-16, -25, 34, 11);
    ctx.fillRect(-7, -31, 21, 8);
    ctx.fillStyle = "#d15b63";
    ctx.fillRect(-13, -24, 17, 4);
    ctx.fillRect(8, -29, 8, 3);
    ctx.fillStyle = "#d7dbe3";
    ctx.fillRect(14, -32, 5, 4);
    ctx.fillStyle = "#ffd264";
    ctx.fillRect(17, -31, 2, 2);
    ctx.restore();
  }

  drawDoodleLeash(ctx) {
    const leash = this.doodleLeash;
    if (!leash) return;
    const owner = this.fighters[leash.owner];
    const target = this.fighters[leash.target];
    if (!owner || !target) return;
    const startX = owner.x + owner.facing * 14;
    const startY = owner.y - 43;
    const endX = target.x;
    const endY = target.y - 42;
    ctx.save();
    ctx.globalAlpha = 0.86;
    for (let i = 0; i < 12; i += 1) {
      const progress = i / 11;
      const x = lerp(startX, endX, progress);
      const y = lerp(startY, endY, progress) + Math.sin(progress * Math.PI * 4 + this.now * 10) * 5;
      ctx.fillStyle = i % 3 === 0 ? "#f08bb5" : i % 3 === 1 ? "#50d2d1" : "#fff3bd";
      ctx.fillRect(Math.round(x - 3), Math.round(y - 3), 7, 7);
      if (i % 3 === 0) {
        ctx.fillStyle = "#23263a";
        ctx.fillRect(Math.round(x - 1), Math.round(y - 2), 1, 1);
        ctx.fillRect(Math.round(x + 2), Math.round(y - 2), 1, 1);
      }
    }
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = leash.phase === "pull" ? "#65e4e3" : "#f17fad";
    const arrowDirection = leash.phase === "pull" ? -leash.direction : leash.direction;
    for (let i = 1; i <= 3; i += 1) {
      const x = lerp(startX, endX, 0.28 + i * 0.12);
      const y = lerp(startY, endY, 0.28 + i * 0.12);
      ctx.fillRect(Math.round(x), Math.round(y - 12), Math.round(arrowDirection * (8 + i * 2)), 3);
    }
    ctx.restore();
  }

  drawRoseField(ctx) {
    if (!this.roseField) return;
    const field = this.roseField;
    const growth = field.burst ? 1 : clamp(1 - field.delay / 0.62, 0.1, 1);
    const pulse = field.burst ? 0.78 + Math.sin(this.now * 13) * 0.12 : 0.5;
    ctx.save();
    ctx.globalAlpha = field.burst ? 0.23 : 0.1;
    ctx.fillStyle = "#d84873";
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    for (let i = 0; i < 21; i += 1) {
      const x = 12 + i * 31;
      const height = (16 + ((i * 17) % 32)) * growth;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = "#31563d";
      ctx.fillRect(x, GROUND_Y - height, 3, height);
      ctx.fillRect(x - 5, GROUND_Y - height + 8, 6, 2);
      ctx.fillRect(x + 3, GROUND_Y - height + 14, 6, 2);
      ctx.fillStyle = i % 2 ? "#ec668d" : "#bd355a";
      ctx.fillRect(x - 5, GROUND_Y - height - 3, 12, 7);
      ctx.fillRect(x - 2, GROUND_Y - height - 7, 6, 4);
      ctx.fillStyle = "#ffc0cf";
      ctx.fillRect(x, GROUND_Y - height - 3, 2, 2);
    }
    if (field.burst) {
      ctx.globalAlpha = 0.76;
      ctx.fillStyle = "#bd355a";
      ctx.fillRect(174, 151, 292, 3);
      ctx.fillRect(207, 132, 226, 2);
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI * 2 * i) / 8 + this.now * 0.3;
        const px = VIEW_WIDTH / 2 + Math.cos(angle) * (40 + i * 2);
        const py = 164 + Math.sin(angle) * 26;
        ctx.fillStyle = i % 2 ? "#ff8ead" : "#d84f76";
        ctx.fillRect(Math.round(px), Math.round(py), 12, 9);
      }
      ctx.fillStyle = "#ffd2dd";
      ctx.fillRect(VIEW_WIDTH / 2 - 5, 159, 10, 10);
    }
    ctx.restore();
  }

  drawExplosions(ctx) {
    for (const explosion of this.explosions) {
      const progress = 1 - clamp(explosion.life / 0.42, 0, 1);
      ctx.save();
      ctx.translate(Math.round(explosion.x), Math.round(explosion.y));
      ctx.globalAlpha = clamp(explosion.life / 0.42, 0, 1);
      ctx.strokeStyle = "#fffdf1";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 10 + progress * explosion.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = progress < 0.5 ? "#55d8d4" : "#ed79ad";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 5 + progress * explosion.radius * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI * 2 * i) / 8;
        const distance = progress * explosion.radius * 0.9;
        ctx.fillStyle = i % 2 ? "#54d7d5" : "#ef75ad";
        ctx.fillRect(Math.cos(angle) * distance - 2, Math.sin(angle) * distance - 2, 5, 5);
      }
      ctx.restore();
    }
  }

  drawProjectiles(ctx) {
    for (const projectile of this.projectiles) {
      ctx.save();
      ctx.translate(Math.round(projectile.x), Math.round(projectile.y));
      if (projectile.vx < 0) ctx.scale(-1, 1);
      if (projectile.kind === "chalk") {
        ctx.fillStyle = "rgba(255,255,255,0.24)";
        ctx.fillRect(-projectile.width, -projectile.height / 2 - 3, projectile.width * 2, projectile.height + 6);
        ctx.fillStyle = projectile.color || "#ffe16f";
        ctx.fillRect(-projectile.width / 2, -projectile.height / 2, projectile.width, projectile.height);
        ctx.fillStyle = "#1b2039";
        ctx.fillRect(-projectile.width / 2 + 2, projectile.height / 2, projectile.width - 4, 2);
      } else if (["heart", "bigheart", "charmheart"].includes(projectile.kind)) {
        const pattern = ["0110110", "1111111", "1111111", "0111110", "0011100", "0001000"];
        const pixel = projectile.width / 7;
        const color = projectile.kind === "charmheart" ? "#ff6ea8" : projectile.kind === "bigheart" ? "#ff82b6" : "#ff9ec5";
        if (projectile.kind === "charmheart") {
          ctx.globalAlpha = 0.2 + Math.sin(projectile.age * 10) * 0.08;
          ctx.fillStyle = "#ff9bc5";
          ctx.fillRect(-projectile.width / 2 - 6, -projectile.height / 2 - 5, projectile.width + 12, projectile.height + 10);
          ctx.globalAlpha = 1;
        }
        pattern.forEach((row, rowIndex) => {
          [...row].forEach((cell, columnIndex) => {
            if (cell !== "1") return;
            const px = -projectile.width / 2 + columnIndex * pixel;
            const py = -projectile.height / 2 + rowIndex * pixel;
            ctx.fillStyle = "#522d4a";
            ctx.fillRect(px + 1.5, py + 2, pixel + 1, pixel + 1);
            ctx.fillStyle = color;
            ctx.fillRect(px, py, pixel + 0.5, pixel + 0.5);
          });
        });
        ctx.fillStyle = "#fff2f7";
        ctx.fillRect(-projectile.width * 0.22, -projectile.height * 0.26, Math.max(2, pixel), Math.max(2, pixel));
      } else if (projectile.kind === "laugh") {
        const pulse = 3 + Math.sin(projectile.age * 22) * 2;
        ctx.strokeStyle = "#e9b6ff";
        ctx.lineWidth = 4;
        for (let ring = 0; ring < 3; ring += 1) {
          ctx.beginPath();
          ctx.arc(0, 0, projectile.width / 2 - ring * 5 + pulse, -1.05, 1.05);
          ctx.stroke();
          ctx.strokeStyle = ring === 0 ? "rgba(255,255,255,0.65)" : "#a77be5";
        }
        ctx.fillStyle = "#fff2ff";
        ctx.font = "900 8px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText("哈", 0, 4);
      } else if (projectile.kind === "wave" || projectile.kind === "sound") {
        const agePulse = Math.sin(projectile.age * 18) * 2;
        ctx.strokeStyle = projectile.kind === "sound" ? "#ffe293" : "#a7e4ff";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, projectile.width / 2 + agePulse, -1.1, 1.1);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255,255,255,0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(4, 0, projectile.width / 2 - 4 + agePulse, -1.1, 1.1);
        ctx.stroke();
      } else if (projectile.kind === "soundnote") {
        const pulse = Math.sin(projectile.age * 20) * 2;
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = "#d8dee9";
        ctx.fillRect(-projectile.width, -3, projectile.width, 6);
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = "#aeb7c6";
        ctx.lineWidth = 3;
        for (let ring = 0; ring < 2; ring += 1) {
          ctx.beginPath();
          ctx.arc(0, 0, 8 + ring * 5 + pulse, -1.1, 1.1);
          ctx.stroke();
        }
        ctx.fillStyle = "#eef2f8";
        ctx.fillRect(6, -8, 3, 12);
        ctx.fillRect(9, -8, 7, 3);
      } else if (projectile.kind === "bassorb") {
        const pulse = 1 + Math.sin(projectile.age * 16) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = "#c9d2df";
        ctx.fillRect(-22, -20, 44, 40);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#303643";
        ctx.fillRect(-13, -13, 26, 26);
        ctx.fillRect(-10, -16, 20, 32);
        ctx.fillStyle = "#727b8b";
        ctx.fillRect(-10, -11, 20, 22);
        ctx.fillStyle = "#cbd4e1";
        ctx.fillRect(-6, -7, 12, 4);
        ctx.fillRect(-4, 2, 8, 3);
        ctx.strokeStyle = "#b9c3d2";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 19, -1, 1);
        ctx.stroke();
      } else if (projectile.kind === "basswave") {
        const pulse = Math.sin(projectile.age * 14) * 3;
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = "#c7cfdb";
        ctx.fillRect(-projectile.width * 0.65, -projectile.height * 0.5, projectile.width * 1.3, projectile.height);
        ctx.globalAlpha = 0.9;
        for (let ring = 0; ring < 3; ring += 1) {
          ctx.strokeStyle = ring === 0 ? "#eef2f8" : ring === 1 ? "#abb5c5" : "#626b7b";
          ctx.lineWidth = 4 - ring;
          ctx.beginPath();
          ctx.arc(-15, 0, 18 + ring * 9 + pulse, -0.9, 0.9);
          ctx.stroke();
        }
        ctx.fillStyle = "#353b48";
        ctx.fillRect(-27, 15, 58, 5);
        ctx.fillStyle = "#dce3ed";
        ctx.font = "900 10px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText("低", -10, 4);
      } else if (projectile.kind === "bubble" || projectile.kind === "bigbubble") {
        const large = projectile.kind === "bigbubble";
        const wobble = Math.sin(projectile.age * (large ? 11 : 18)) * (large ? 2 : 1);
        const shimmer = 0.68 + Math.sin(projectile.age * 15) * 0.18;
        ctx.translate(0, wobble);
        ctx.globalAlpha = 0.15 + Math.sin(projectile.age * 13) * 0.035;
        ctx.fillStyle = "#a8f8fb";
        ctx.fillRect(
          -projectile.width * (large ? 0.72 : 0.88),
          -projectile.height * (large ? 0.72 : 0.88),
          projectile.width * (large ? 1.44 : 1.76),
          projectile.height * (large ? 1.44 : 1.76)
        );
        if (!large) ctx.scale(1.58, 1.58);

        ctx.globalAlpha = 0.3;
        ctx.fillStyle = "#b8f7fb";
        for (let i = 0; i < (large ? 5 : 3); i += 1) {
          const trailX = -projectile.width * 0.72 - i * (large ? 10 : 7);
          const trailY = Math.sin(projectile.age * 16 + i) * (2 + i);
          const trailSize = Math.max(2, (large ? 7 : 4) - i);
          ctx.fillRect(Math.round(trailX), Math.round(trailY), trailSize, trailSize);
        }

        ctx.globalAlpha = shimmer;
        ctx.fillStyle = "#fff7cf";
        for (let i = 0; i < 4; i += 1) {
          const angle = projectile.age * 8 + i * Math.PI / 2;
          const radius = projectile.width * (large ? 0.66 : 0.72);
          ctx.fillRect(
            Math.round(Math.cos(angle) * radius),
            Math.round(Math.sin(angle) * radius * 0.72),
            i % 2 ? 3 : 2,
            i % 2 ? 3 : 2
          );
        }

        const width = projectile.width;
        const height = projectile.height;
        ctx.globalAlpha = 0.94;
        ctx.fillStyle = "#275f73";
        ctx.fillRect(-width / 2 + 3, -height / 2, width - 6, height);
        ctx.fillRect(-width / 2, -height / 2 + 3, width, height - 6);
        ctx.fillStyle = large ? "#54cbd3" : "#63d8de";
        ctx.fillRect(-width / 2 + 3, -height / 2 + 3, width - 6, height - 6);
        ctx.fillStyle = "rgba(219, 255, 255, 0.68)";
        ctx.fillRect(-width / 2 + 5, -height / 2 + 4, Math.max(4, width * 0.28), 3);
        ctx.fillRect(-width / 2 + 4, -height / 2 + 6, 3, Math.max(4, height * 0.32));
        ctx.fillStyle = "#efffff";
        ctx.fillRect(-width * 0.16, -height * 0.22, large ? 5 : 4, large ? 5 : 4);
        ctx.fillStyle = "#238294";
        ctx.fillRect(width * 0.17, height * 0.12, large ? 4 : 3, large ? 4 : 3);
        if (large) {
          ctx.fillStyle = "#bdfbff";
          ctx.fillRect(-width * 0.36, height * 0.2, 5, 4);
          ctx.fillRect(width * 0.1, -height * 0.35, 4, 4);
        }
      } else if (projectile.kind === "iceshard") {
        const pulse = 0.66 + Math.sin(projectile.age * 24) * 0.18;
        ctx.globalAlpha = 0.24;
        ctx.fillStyle = "#bdf8ff";
        ctx.fillRect(-projectile.width * 0.9, -3, projectile.width * 0.75, 6);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "#cefaff";
        ctx.fillRect(-8, -7, 16, 14);
        ctx.fillStyle = "#5cc7e2";
        ctx.fillRect(-5, -5, 10, 10);
        ctx.fillStyle = "#f4ffff";
        ctx.fillRect(-3, -4, 5, 4);
        ctx.fillStyle = "#2f7692";
        ctx.fillRect(5, -2, 4, 4);
        ctx.fillRect(-9, 1, 3, 3);
      } else if (projectile.kind === "frostorb") {
        const spin = projectile.age * 9;
        ctx.globalAlpha = 0.2;
        ctx.fillStyle = "#95ecff";
        ctx.fillRect(-projectile.width * 0.7, -projectile.height * 0.7, projectile.width * 1.4, projectile.height * 1.4);
        ctx.globalAlpha = 0.96;
        ctx.fillStyle = "#245f78";
        ctx.fillRect(-12, -15, 24, 30);
        ctx.fillRect(-15, -12, 30, 24);
        ctx.fillStyle = "#6dd8ec";
        ctx.fillRect(-10, -13, 20, 26);
        ctx.fillRect(-13, -10, 26, 20);
        ctx.fillStyle = "#dffcff";
        ctx.fillRect(-6, -8, 10, 8);
        ctx.fillRect(-3, -11, 5, 14);
        for (let i = 0; i < 4; i += 1) {
          const angle = spin + i * Math.PI / 2;
          ctx.fillStyle = i % 2 ? "#f3ffff" : "#48b9d6";
          ctx.fillRect(
            Math.round(Math.cos(angle) * 20),
            Math.round(Math.sin(angle) * 20),
            4,
            4
          );
        }
      } else if (projectile.kind === "icewave") {
        const churn = Math.sin(projectile.age * 18) * 2;
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = "#d8fbff";
        ctx.fillRect(-projectile.width * 0.72, -projectile.height * 0.58, projectile.width * 1.25, projectile.height * 1.12);
        ctx.globalAlpha = 0.94;
        for (let i = 0; i < 6; i += 1) {
          const ix = -22 + i * 10;
          const height = 12 + ((i * 13) % 26);
          ctx.fillStyle = i % 2 ? "#73d8ed" : "#bff8ff";
          ctx.fillRect(ix, -height + churn, 8, height);
          ctx.fillRect(ix + 3, -height - 5 + churn, 4, 7);
          ctx.fillStyle = "#efffff";
          ctx.fillRect(ix + 1, -height + 3 + churn, 2, 5);
        }
        ctx.fillStyle = "#24647d";
        ctx.fillRect(-30, 16, 60, 5);
        ctx.fillStyle = "#bff8ff";
        for (let i = 0; i < 5; i += 1) {
          ctx.fillRect(-32 + i * 15, -5 + Math.sin(projectile.age * 20 + i) * 6, 5, 5);
        }
      } else if (projectile.kind === "water") {
        const streak = Math.sin(projectile.age * 26) * 2;
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = "#a5f3f5";
        ctx.fillRect(-projectile.width - 5, -2 + streak, projectile.width + 4, 4);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = "#317d8c";
        ctx.fillRect(-projectile.width / 2 - 2, -projectile.height / 2 - 2, projectile.width + 4, projectile.height + 4);
        ctx.fillStyle = "#8debed";
        ctx.fillRect(-projectile.width / 2, -projectile.height / 2, projectile.width, projectile.height);
        ctx.fillStyle = "#f2ffff";
        ctx.fillRect(-projectile.width * 0.22, -projectile.height * 0.25, 4, 3);
        ctx.fillRect(-projectile.width * 0.45, projectile.height * 0.2, 3, 2);
      } else if (projectile.kind === "whiteink") {
        const pulse = 0.82 + Math.sin(projectile.age * 22) * 0.12;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
        ctx.fillRect(-projectile.width * 0.7, -projectile.height * 0.5, projectile.width * 1.2, projectile.height);
        ctx.fillStyle = "#303449";
        ctx.fillRect(-projectile.width / 2 - 2, -projectile.height / 2 - 2, projectile.width + 4, projectile.height + 4);
        ctx.fillStyle = "#fffdf5";
        ctx.fillRect(-projectile.width / 2, -projectile.height / 2, projectile.width, projectile.height);
        ctx.fillStyle = "#d9d8df";
        ctx.fillRect(-projectile.width * 0.3, projectile.height * 0.16, projectile.width * 0.42, 3);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-projectile.width * 0.22, -projectile.height * 0.25, 5, 4);
      } else if (projectile.kind === "penguin") {
        const waddle = Math.sin(projectile.age * 14) * 2;
        ctx.translate(0, waddle);
        ctx.fillStyle = "#18213a";
        ctx.fillRect(-15, -17, 30, 32);
        ctx.fillRect(-12, -22, 24, 7);
        ctx.fillStyle = "#f8fbff";
        ctx.fillRect(-10, -11, 20, 23);
        ctx.fillStyle = "#f1c74f";
        ctx.fillRect(-5, -7, 10, 5);
        ctx.fillRect(5, 4, 5, 4);
        ctx.fillStyle = "#20213a";
        ctx.fillRect(-7, -13, 4, 4);
        ctx.fillRect(4, -13, 4, 4);
        ctx.fillStyle = "#58a9db";
        ctx.fillRect(-18, -4, 5, 13);
        ctx.fillRect(13, -4, 5, 13);
        ctx.fillStyle = "#f1c74f";
        ctx.fillRect(-11, 14, 8, 3);
        ctx.fillRect(3, 14, 8, 3);
      } else if (projectile.kind === "paper") {
        ctx.rotate(projectile.age * 5);
        ctx.fillStyle = "#1b2039";
        ctx.fillRect(-projectile.width / 2 - 2, -projectile.height / 2 - 2, projectile.width + 4, projectile.height + 4);
        ctx.fillStyle = "#fff4d2";
        ctx.fillRect(-projectile.width / 2, -projectile.height / 2, projectile.width, projectile.height);
        ctx.fillStyle = "#d85763";
        ctx.fillRect(-6, -2, 12, 2);
        ctx.fillRect(-3, 3, 6, 2);
      } else if (projectile.kind === "doodle") {
        const bob = Math.sin(projectile.age * 18) * 2;
        ctx.translate(0, bob);
        ctx.fillStyle = "#24253b";
        ctx.fillRect(-11, -10, 22, 20);
        ctx.fillStyle = "#fffdf1";
        ctx.fillRect(-8, -8, 16, 16);
        ctx.fillStyle = "#29283c";
        ctx.fillRect(-6, -3, 3, 3);
        ctx.fillRect(3, -3, 3, 3);
        ctx.fillRect(-3, 4, 6, 2);
        ctx.fillStyle = "#52d5d3";
        ctx.fillRect(-14, 5, 5, 3);
        ctx.fillStyle = "#ef75ad";
        ctx.fillRect(9, -8, 5, 3);
      } else if (projectile.kind === "ruler") {
        ctx.fillStyle = "#1b2039";
        ctx.fillRect(-projectile.width / 2 - 2, -projectile.height / 2 - 2, projectile.width + 4, projectile.height + 4);
        ctx.fillStyle = "#f1d06b";
        ctx.fillRect(-projectile.width / 2, -projectile.height / 2, projectile.width, projectile.height);
        for (let x = -12; x < 15; x += 7) {
          ctx.fillStyle = "#6b573b";
          ctx.fillRect(x, -5, 2, 4);
        }
      }
      ctx.restore();
    }
  }

  drawParticles(ctx) {
    for (const particle of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.fillRect(
        Math.round(particle.x - particle.size / 2),
        Math.round(particle.y - particle.size / 2),
        Math.round(particle.size),
        Math.round(particle.size)
      );
      ctx.restore();
    }
    for (const floater of this.floaters) {
      ctx.save();
      ctx.globalAlpha = clamp(floater.life / floater.maxLife, 0, 1);
      ctx.font = `900 ${floater.size}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#171a30";
      ctx.strokeText(floater.text, floater.x, floater.y);
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, floater.x, floater.y);
      ctx.restore();
    }
  }

  drawHUD(ctx) {
    const p1 = this.fighters[0];
    const p2 = this.fighters[1];
    const hudShade = ctx.createLinearGradient(0, 0, 0, 108);
    hudShade.addColorStop(0, "rgba(10, 14, 31, 0.58)");
    hudShade.addColorStop(0.58, "rgba(10, 14, 31, 0.24)");
    hudShade.addColorStop(1, "rgba(10, 14, 31, 0)");
    ctx.fillStyle = hudShade;
    ctx.fillRect(0, 0, VIEW_WIDTH, 108);

    if (p1.healthRatio < 0.28 && this.phase !== "matchEnd") {
      const danger = 0.08 + (1 - p1.healthRatio / 0.28) * 0.09 +
        Math.sin(this.now * 7) * 0.025;
      const vignette = ctx.createRadialGradient(
        VIEW_WIDTH / 2,
        VIEW_HEIGHT / 2,
        VIEW_HEIGHT * 0.2,
        VIEW_WIDTH / 2,
        VIEW_HEIGHT / 2,
        VIEW_WIDTH * 0.62
      );
      vignette.addColorStop(0, "rgba(120, 10, 24, 0)");
      vignette.addColorStop(1, `rgba(150, 18, 30, ${clamp(danger, 0.04, 0.2)})`);
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }

    this.drawFighterHUD(ctx, p1, 16, 18, false);
    this.drawFighterHUD(ctx, p2, 393, 18, true);

    ctx.save();
    ctx.fillStyle = "#151a32";
    ctx.fillRect(296, 13, 48, 51);
    ctx.fillStyle = "#fff6d8";
    ctx.fillRect(299, 16, 42, 7);
    ctx.fillStyle = "#ffcf3d";
    ctx.fillRect(299, 23, 42, 38);
    ctx.fillStyle = "#171a30";
    ctx.font = "900 22px ui-monospace, Menlo, monospace";
    ctx.textAlign = "center";
    ctx.fillText(
      this.mode === "training" ? "∞" : String(Math.ceil(this.timer)).padStart(2, "0"),
      320,
      50
    );
    ctx.font = "800 7px ui-monospace, monospace";
    ctx.fillText(`ROUND ${this.round}`, 320, 61);
    ctx.restore();

    ctx.save();
    ctx.font = "900 8px ui-monospace, monospace";
    ctx.fillStyle = "rgba(255, 246, 216, 0.75)";
    ctx.textAlign = "left";
    ctx.fillText(
      this.mode === "boss"
        ? "BOSS CHALLENGE"
        : this.mode === "training"
          ? "TRAINING CAMP"
          : "CLASS BREAK CLASH",
      16,
      88
    );
    ctx.textAlign = "right";
    ctx.fillText(this.stage.name, 624, 88);
    ctx.restore();
  }

  drawFighterHUD(ctx, fighter, x, y, mirrored) {
    const width = 230;
    const name = fighter.character.name || "???";
    const title = fighter.isBoss ? fighter.character.title || "" : fighter.character.archetype || "";
    const showFreezeGauge =
      fighter.character.id === "xiaowang" ||
      fighter.freezeGauge > 0 ||
      fighter.freezeTimer > 0;
    ctx.save();
    ctx.fillStyle = "#0f1428";
    ctx.fillRect(x - 3, y - 3, width + 6, showFreezeGauge ? 51 : 45);
    ctx.fillStyle = "#e7dbbd";
    ctx.fillRect(x, y, width, 3);
    ctx.fillStyle = "#363b55";
    ctx.fillRect(x + 3, y + 6, width - 6, 16);

    const ratio = clamp(fighter.ghostHealth / fighter.maxHealth, 0, 1);
    const realRatio = clamp(fighter.health / fighter.maxHealth, 0, 1);
    ctx.fillStyle = "#d45259";
    if (mirrored) {
      ctx.fillRect(x + 3 + (width - 6) * (1 - ratio), y + 6, (width - 6) * ratio, 16);
    } else {
      ctx.fillRect(x + 3, y + 6, (width - 6) * ratio, 16);
    }
    ctx.fillStyle = fighter.healthRatio < 0.25 ? "#ff535e" : "#70d486";
    if (mirrored) {
      ctx.fillRect(x + 3 + (width - 6) * (1 - realRatio), y + 6, (width - 6) * realRatio, 16);
    } else {
      ctx.fillRect(x + 3, y + 6, (width - 6) * realRatio, 16);
    }
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(x + 5, y + 8, width - 10, 3);

    ctx.fillStyle = "#3a3e58";
    ctx.fillRect(x + 3, y + 25, width - 6, 6);
    const guardRatio = fighter.guard / fighter.maxGuard;
    ctx.fillStyle = fighter.guard <= 25 ? "#ff8a52" : "#74c9ff";
    if (mirrored) {
      ctx.fillRect(x + 3 + (width - 6) * (1 - guardRatio), y + 25, (width - 6) * guardRatio, 6);
    } else {
      ctx.fillRect(x + 3, y + 25, (width - 6) * guardRatio, 6);
    }

    ctx.fillStyle = "#272d47";
    ctx.fillRect(x + 3, y + 34, width - 6, 4);
    const energyRatio = fighter.energy / fighter.maxEnergy;
    ctx.fillStyle = energyRatio >= 1 ? (Math.floor(this.now * 8) % 2 ? "#ffe16e" : "#ff9a45") : "#8b6ee0";
    if (mirrored) {
      ctx.fillRect(x + 3 + (width - 6) * (1 - energyRatio), y + 34, (width - 6) * energyRatio, 4);
    } else {
      ctx.fillRect(x + 3, y + 34, (width - 6) * energyRatio, 4);
    }

    if (showFreezeGauge) {
      ctx.fillStyle = "#152a3d";
      ctx.fillRect(x + 3, y + 40, width - 6, 5);
      const freezeRatio = clamp(fighter.freezeGauge / 100, 0, 1);
      ctx.fillStyle = fighter.freezeTimer > 0
        ? (Math.floor(this.now * 10) % 2 ? "#ffffff" : "#78dff5")
        : freezeRatio >= 0.7 ? "#b9f5ff" : "#78cfe8";
      if (mirrored) {
        ctx.fillRect(x + 3 + (width - 6) * (1 - freezeRatio), y + 40, (width - 6) * freezeRatio, 5);
      } else {
        ctx.fillRect(x + 3, y + 40, (width - 6) * freezeRatio, 5);
      }
      ctx.fillStyle = "rgba(255,255,255,0.46)";
      for (let tick = 1; tick < 4; tick += 1) {
        ctx.fillRect(x + 3 + (width - 6) * tick / 4, y + 40, 1, 5);
      }
      ctx.font = "900 6px ui-monospace, monospace";
      ctx.textAlign = mirrored ? "right" : "left";
      ctx.fillStyle = "#efffff";
      ctx.fillText("冰", mirrored ? x + width - 5 : x + 6, y + 45);
    }

    ctx.font = "900 9px ui-monospace, Menlo, monospace";
    ctx.textAlign = mirrored ? "right" : "left";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#101427";
    ctx.strokeText(name, mirrored ? x + width : x, y + 58);
    ctx.fillStyle = "#fff6d8";
    ctx.fillText(name, mirrored ? x + width : x, y + 58);
    ctx.font = "700 7px ui-monospace, monospace";
    ctx.fillStyle = "#b9c2de";
    ctx.fillText(title, mirrored ? x + width : x, y + 68);

    const effects = [];
    if (fighter.stealthTimer > 0) {
      effects.push({
        label: "隐身",
        timer: fighter.stealthTimer,
        max: fighter.character.stealthDuration || 2.6,
        color: "#8ce6ff"
      });
    }
    if (fighter.charmTimer > 0) {
      effects.push({
        label: "失控",
        timer: fighter.charmTimer,
        max: fighter.charmMaxTimer || 2.25,
        color: "#ff91bd"
      });
    }
    if (fighter.slowTimer > 0) {
      effects.push({
        label: "减速",
        timer: fighter.slowTimer,
        max: fighter.slowMaxTimer || 1,
        color: "#f1d58e"
      });
    }
    if (fighter.poisonTimer > 0) {
      effects.push({
        label: "中毒",
        timer: fighter.poisonTimer,
        max: fighter.poisonMaxTimer || 1,
        color: POISON_COLORS[Math.floor(this.now * 8) % POISON_COLORS.length]
      });
    }
    if (fighter.counterTimer > 0) {
      effects.push({
        label: "看啥架势",
        timer: fighter.counterTimer,
        max: 0.88,
        color: "#ffaaa8"
      });
    }
    if (fighter.freezeTimer > 0) {
      effects.push({
        label: "冻结",
        timer: fighter.freezeTimer,
        max: fighter.freezeMaxTimer || 1.15,
        color: "#c9f8ff"
      });
    } else if (fighter.freezeGauge > 0) {
      effects.push({
        label: "冰霜",
        timer: fighter.freezeGauge,
        max: 100,
        color: "#8ee8f8",
        percent: true
      });
    }
    if (fighter.damageReductionTimer > 0) {
      effects.push({
        label: "减伤",
        timer: fighter.damageReductionTimer,
        max: fighter.character.damageReductionDuration || 2.8,
        color: "#ffe18b"
      });
    }
    if (fighter.hasteTimer > 0) {
      effects.push({
        label: "月速",
        timer: fighter.hasteTimer,
        max: fighter.hasteMaxTimer || 3.8,
        color: "#ffe16b"
      });
    }
    if (fighter.rageTimer > 0) {
      effects.push({
        label: fighter.character.rageDamageReduction ? "燃烧·减伤" : "燃烧",
        timer: fighter.rageTimer,
        max: fighter.rageMaxTimer || 4,
        color: "#ff8a3d"
      });
    }
    if (fighter.wetStacks > 0) {
      effects.push({
        label: "潮湿",
        timer: fighter.wetStacks,
        max: 3,
        color: "#8ce9ef",
        count: true
      });
    }

    effects.slice(0, 5).forEach((effect, index) => {
      const rowTop = y + 78 + index * 12;
      const ratio = clamp(effect.timer / effect.max, 0, 1);
      ctx.font = "800 7px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.textAlign = mirrored ? "right" : "left";
      ctx.fillStyle = effect.color;
      const value = effect.count
        ? `${effect.timer}/3`
        : effect.percent
          ? `${Math.round(effect.timer)}%`
          : `${effect.timer.toFixed(1)}s`;
      ctx.fillText(`${effect.label} ${value}`, mirrored ? x + width : x, rowTop + 5);
      const barWidth = 48;
      const barX = mirrored ? x + width - barWidth : x + 58;
      ctx.fillStyle = "rgba(9, 13, 30, 0.78)";
      ctx.fillRect(barX, rowTop + 7, barWidth, 3);
      ctx.fillStyle = effect.color;
      if (mirrored) {
        ctx.fillRect(barX + barWidth * (1 - ratio), rowTop + 7, barWidth * ratio, 3);
      } else {
        ctx.fillRect(barX, rowTop + 7, barWidth * ratio, 3);
      }
    });

    ctx.fillStyle = "#f4e8c8";
    ctx.textAlign = "center";
    for (let i = 0; i < this.roundsToWin; i += 1) {
      const cx = mirrored ? x + width - 8 - i * 13 : x + 8 + i * 13;
      ctx.fillStyle = i < this.wins[fighter.slot] ? "#ffcf3d" : "#4e536d";
      ctx.fillRect(cx - 4, y + 72, 8, 8);
    }
    ctx.restore();
  }

  drawTutorial(ctx) {
    const completed = this.tutorialStep >= TUTORIAL_STEPS.length;
    const step = completed
      ? { title: "训练完成", instruction: "准备去走廊挑战第一位 Boss 吧！", action: "完成" }
      : TUTORIAL_STEPS[this.tutorialStep];
    const panelX = 92;
    const panelY = 94;
    const panelWidth = 456;
    const panelHeight = 58;

    ctx.save();
    ctx.fillStyle = "rgba(13, 18, 39, 0.92)";
    ctx.fillRect(panelX - 3, panelY - 3, panelWidth + 6, panelHeight + 6);
    ctx.fillStyle = "#fff3ca";
    ctx.fillRect(panelX, panelY, panelWidth, panelHeight);
    ctx.fillStyle = "#ffcf3d";
    ctx.fillRect(panelX, panelY, 7, panelHeight);
    ctx.fillStyle = "#19203b";
    ctx.font = "900 9px ui-monospace, Menlo, monospace";
    ctx.textAlign = "left";
    ctx.fillText(`新手训练  ${Math.min(this.tutorialStep + 1, TUTORIAL_STEPS.length)} / ${TUTORIAL_STEPS.length}`, panelX + 15, panelY + 13);
    ctx.font = "900 13px ui-monospace, Menlo, monospace";
    ctx.fillText(step.title, panelX + 15, panelY + 29);
    ctx.font = "700 9px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = "#565b70";
    ctx.fillText(step.instruction, panelX + 15, panelY + 44);
    ctx.fillStyle = "#b44852";
    ctx.font = "800 8px 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText(completed ? "训练完成！" : step.mobile, panelX + 15, panelY + 54);

    const barX = panelX + panelWidth - 92;
    const barY = panelY + 11;
    for (let i = 0; i < TUTORIAL_STEPS.length; i += 1) {
      ctx.fillStyle = i < this.tutorialStep ? "#64ce84" : i === this.tutorialStep ? "#ff8a45" : "#c8bfa8";
      ctx.fillRect(barX + i * 13, barY, 9, 6);
    }
    if (!completed) {
      const keyLabel = step.keyLabel || "";
      const keyWidth = Math.max(47, keyLabel.length * 10 + 16);
      const keyX = panelX + panelWidth - keyWidth - 15;
      const keyY = panelY + 31;
      ctx.fillStyle = "#171b33";
      ctx.fillRect(keyX - 2, keyY - 2, keyWidth + 4, 23);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(keyX, keyY, keyWidth, 19);
      ctx.fillStyle = "#171b33";
      ctx.font = "900 9px ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.fillText(keyLabel, keyX + keyWidth / 2, keyY + 13);
      ctx.fillStyle = "#1a203a";
      ctx.font = "800 7px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`目标：${step.action}`, panelX + panelWidth - 15, panelY + 28);
    }
    ctx.restore();
  }

  drawAnnouncements(ctx) {
    ctx.save();
    ctx.textAlign = "center";
    if (this.phase === "intro") {
      const progress = 1 - clamp(this.phaseTimer / 1.65, 0, 1);
      const slide = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
      ctx.globalAlpha = clamp(slide * 1.5, 0, 1);
      ctx.fillStyle = "rgba(14, 18, 39, 0.72)";
      ctx.fillRect(0, 103, VIEW_WIDTH, 94);
      ctx.fillStyle = "#fff4cd";
      ctx.font = "900 34px ui-monospace, Menlo, monospace";
      ctx.lineWidth = 7;
      ctx.strokeStyle = "#171b33";
      ctx.strokeText(this.stage.name, VIEW_WIDTH / 2, 140);
      ctx.fillText(this.stage.name, VIEW_WIDTH / 2, 140);
      ctx.font = "800 11px ui-monospace, monospace";
      ctx.fillStyle = "#ffcf3d";
      ctx.fillText(this.stage.subtitle, VIEW_WIDTH / 2, 166);
      ctx.font = "800 9px ui-monospace, monospace";
      ctx.fillStyle = "#d5dded";
      ctx.fillText(
        `${this.fighters[0].character.name}  VS  ${this.fighters[1].character.name}`,
        VIEW_WIDTH / 2,
        184
      );
    } else if (this.phase === "ready") {
      const number = Math.ceil(Math.max(0, this.phaseTimer - 0.35));
      const label = number > 0 ? String(number) : "FIGHT";
      const fraction = this.phaseTimer % 1;
      ctx.globalAlpha = 0.84 + fraction * 0.16;
      ctx.font = `900 ${number > 0 ? 60 : 44}px ui-monospace, Menlo, monospace`;
      ctx.lineWidth = 9;
      ctx.strokeStyle = "#14182d";
      ctx.strokeText(label, VIEW_WIDTH / 2, 186);
      ctx.fillStyle = number > 0 ? "#ffe16b" : "#ff765f";
      ctx.fillText(label, VIEW_WIDTH / 2, 186);
    } else if (this.phase === "bossPhase") {
      ctx.fillStyle = "rgba(12, 16, 34, 0.78)";
      ctx.fillRect(0, 102, VIEW_WIDTH, 96);
      ctx.fillStyle = "#ffd567";
      ctx.font = "900 13px ui-monospace, Menlo, monospace";
      ctx.fillText("PHASE 2", VIEW_WIDTH / 2, 128);
      ctx.fillStyle = "#fff6da";
      ctx.font = "900 31px ui-monospace, Menlo, monospace";
      ctx.lineWidth = 7;
      ctx.strokeStyle = "#171b33";
      ctx.strokeText(this.fighters[1].character.name, VIEW_WIDTH / 2, 164);
      ctx.fillText(this.fighters[1].character.name, VIEW_WIDTH / 2, 164);
      ctx.font = "800 11px 'PingFang SC', 'Microsoft YaHei', sans-serif";
      ctx.fillStyle = "#ffbf7e";
      ctx.fillText(`${this.fighters[1].character.title} 入场`, VIEW_WIDTH / 2, 184);
    } else if (this.phase === "ko") {
      ctx.font = "900 50px ui-monospace, Menlo, monospace";
      ctx.lineWidth = 9;
      ctx.strokeStyle = "#14182d";
      ctx.strokeText(this.announcer, VIEW_WIDTH / 2, 174);
      ctx.fillStyle = this.announcer.includes("获胜") || this.announcer === "对手被击倒！"
        ? "#ffe16b"
        : "#ff6e67";
      ctx.fillText(this.announcer, VIEW_WIDTH / 2, 174);
      if (this.roundSubtitle) {
        ctx.font = "800 11px 'PingFang SC', 'Microsoft YaHei', sans-serif";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#14182d";
        ctx.strokeText(this.roundSubtitle, VIEW_WIDTH / 2, 196);
        ctx.fillStyle = "#fff0d0";
        ctx.fillText(this.roundSubtitle, VIEW_WIDTH / 2, 196);
      }
    } else if (this.phase === "matchEnd") {
      ctx.fillStyle = "rgba(12, 16, 31, 0.34)";
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    }

    if (this.playType === "online" && this.onlineRole === "guest") {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = "#9fceff";
      ctx.font = "700 7px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.fillText("HOST SYNC", 625, 331);
    }
    ctx.restore();
  }
}
