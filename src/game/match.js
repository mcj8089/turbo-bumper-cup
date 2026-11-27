/* =========================================================================
 * 纯逻辑比赛状态机：不碰 DOM / Phaser，可脱离浏览器做回归。
 * 数值全部来自 config（源码 1:1）；这里只做单位换算与判定。
 * ========================================================================= */

import { GAME_CONFIG } from '../../config/game.config.js';
import { getLevel } from '../../config/levels.js';

const C = GAME_CONFIG;
const P = C.physics;
const F = C.field;
const U = C.unitScale;
const M = C.match;
const AI = C.ai;
const B = C.ball;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function len(x, y) { return Math.sqrt(x * x + y * y); }
function norm(x, y) {
  const l = len(x, y) || 1;
  return { x: x / l, y: y / l };
}
function emptyControls() { return { left: false, right: false, up: false, down: false }; }

/* 源码 Controls.getSignedAngleDiff：叉积/点积 -> atan2 -> 度 */
export function signedAngleDiff(a, b) {
  const i = len(a.x, a.y) * len(b.x, b.y) || 1;
  const s = (a.x * b.y - b.x * a.y) / i;
  const c = (a.x * b.x + a.y * b.y) / i;
  return Math.atan2(s, c) * (180 / Math.PI);
}

/* 源码 Ball.curve_bounce 的折线曲线 [0,1, .309,0, .995,1] */
export function bounceCurve(t) {
  const keys = B.curveKeys;
  const x = clamp(t, 0, 1);
  for (let i = 0; i < keys.length - 2; i += 2) {
    const x0 = keys[i], y0 = keys[i + 1], x1 = keys[i + 2], y1 = keys[i + 3];
    if (x <= x1) {
      const r = (x - x0) / Math.max(1e-6, x1 - x0);
      return y0 + (y1 - y0) * r;
    }
  }
  return keys[keys.length - 1];
}

function makeCar(spawn, team) {
  return {
    x: spawn.x, y: spawn.y,
    angle: spawn.angle * Math.PI / 180,
    vx: 0, vy: 0, omega: 0,
    team, controls: emptyControls(),
    allowControl: false, animState: "idle",
    hitTimer: 0, thrustScale: 1, lerpForce: 0,
    direct: false, turning: false,
  };
}

/* 玩家车走 input.controlMode；CPU 车永远用原作赛车式 AI。
 * 双人模式下 2P 也是玩家，单人模式下 2P 交给 AI。 */
function applyControlModes(s) {
  const direct = C.input.controlMode === "direct";
  s.cars[0].direct = direct;
  s.cars[1].direct = direct && s.mode === "pvp";
}

function makeBall() {
  return {
    x: F.ballSpawn.x, y: F.ballSpawn.y,
    vx: 0, vy: 0,
    height: F.ballSpawn.height, vh: 0,
    alive: true, lastSpeed: 0, lastBounceAt: -10,
    distort: { x: 1, y: 1, z: 1 },
    scaleX: 1, scaleY: 1,
  };
}

export function createMatch() {
  const s = {
    phase: "menu",
    mode: "pvcpu",
    levelId: 1,
    time: 0,
    cars: [makeCar(F.carSpawn[0], 1), makeCar(F.carSpawn[1], 2)],
    ball: makeBall(),
    score: [0, 0],
    countdown: M.countdownFrom,
    countdownTimer: M.countdownStep,
    phaseTimer: 0,
    winner: 0,
    events: [],
    aiControls: emptyControls(),
    aiTarget: null,
    aiDecisionAt: -1,
  };
  applyControlModes(s);
  return s;
}

export function resetPositions(s) {
  applyControlModes(s);
  for (let i = 0; i < s.cars.length; i++) {
    const c = s.cars[i];
    const sp = F.carSpawn[i];
    c.x = sp.x; c.y = sp.y;
    c.angle = sp.angle * Math.PI / 180;
    c.vx = 0; c.vy = 0; c.omega = 0;
    c.hitTimer = 0;
    c.turning = false;
    c.animState = "idle";
    c.controls = emptyControls();
  }
  const b = s.ball;
  b.x = F.ballSpawn.x; b.y = F.ballSpawn.y;
  b.vx = 0; b.vy = 0;
  b.height = F.ballSpawn.height; b.vh = 0;
  b.alive = true; b.lastSpeed = 0;
  b.scaleX = 1; b.scaleY = 1;
  s.aiTarget = null;
  s.aiDecisionAt = -1;
  s.aiControls = emptyControls();
}

export function startMatch(s, mode, levelId) {
  s.mode = mode === "pvp" ? "pvp" : "pvcpu";
  s.levelId = clamp(Number(levelId) || 1, 1, 24);
  s.score = [0, 0];
  s.winner = 0;
  s.events.length = 0;
  resetPositions(s);
  s.countdown = M.countdownFrom;
  s.countdownTimer = M.countdownStep;
  s.phase = "countdown";
  for (const c of s.cars) c.allowControl = false;
}

export function startCountdown(s) {
  s.countdown = M.countdownFrom;
  s.countdownTimer = M.countdownStep;
  s.phase = "countdown";
  for (const c of s.cars) c.allowControl = false;
}

function emit(s, type, data) {
  s.events.push(Object.assign({ type }, data || {}));
}

export function drainEvents(s) {
  const out = s.events.slice();
  s.events.length = 0;
  return out;
}

/* ------------------------------ AI ------------------------------ */
export function aiControls(s, level) {
  const car = s.cars[1];
  const b = s.ball;
  const err = Math.max(0, Number(level.aiError) || 0);

  // 瞄准点按固定间隔重算。原实现每帧重新随机 ±10，目标位置剧烈抖动，
  // CPU 转向角每帧翻符号，表现为「原地卡动」。
  if (!s.aiTarget || s.time >= s.aiDecisionAt) {
    const tx = b.x + (Math.random() * 2 - 1) * AI.randomOffset;
    const ty = b.y + (Math.random() * 2 - 1) * AI.randomOffset;
    const goal = { x: -F.goalX, y: 0 };             // 2 号车进攻左侧球门
    const n = norm(tx - goal.x, ty - goal.y);       // 站位落在球的球门反侧
    s.aiTarget = {
      x: clamp(tx + AI.aimLead * n.x, -AI.clampX, AI.clampX),
      y: clamp(ty + AI.aimLead * n.y, -AI.clampY, AI.clampY),
    };
    s.aiDecisionAt = s.time + AI.decisionInterval;
  }
  // 已站到球后方时直接冲球。贴着瞄准点会让 toTarget 退化成极短向量，
  // 方向随机抖动、车原地满速转圈却不动地方。
  const toStation = len(s.aiTarget.x - car.x, s.aiTarget.y - car.y);
  const aim = toStation < AI.arriveDistance
    ? { x: b.x, y: b.y }
    : { x: s.aiTarget.x, y: s.aiTarget.y };

  // 必须是「车 -> 目标」。原实现写成 car - target，方向整整反了 180°。
  const toTarget = norm(aim.x - car.x, aim.y - car.y);
  const forward = { x: Math.cos(car.angle), y: Math.sin(car.angle) };
  const r = signedAngleDiff(forward, toTarget);

  const c = emptyControls();
  // physicsStep 中 left=true 令 angle 增大；r>0 正是目标落在逆时针侧。
  c.left = r > AI.steerDeadzone;
  c.right = r < -AI.steerDeadzone;

  // 角落判定用球的实时坐标；tx/ty 只存在于瞄准点重算的块内
  const corner = Math.abs(b.y) > AI.cornerY && Math.abs(b.x) > AI.cornerX
    && len(car.x - b.x, car.y - b.y) < AI.cornerDistance;
  if (corner) {
    c.down = true;
    c.up = false;
  } else {
    c.down = false;
    // 夹角过大时先原地把车头摆正再推进。远距边转边全速跑会让 CPU 撞墙乱窜，
    // 永远追不上目标，看起来就是「原地卡动」。
    c.up = Math.abs(r) < AI.accelerateAngle;
  }

  // error 越大越迟钝：保持上一帧决策，而不是返回空控制让车一顿一顿。
  if (Math.random() < Math.min(0.5, err * AI.steerSkipChance)) {
    return s.aiControls || c;
  }
  s.aiControls = c;
  return c;
}

/* ---------------------------- 物理步进 ---------------------------- */
function collideCars(s, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = len(dx, dy);
  const minD = F.carRadius * 2;
  if (d >= minD || d < 1e-6) return;
  const n = { x: dx / d, y: dy / d };
  const overlap = minD - d;
  a.x -= n.x * overlap * 0.5; a.y -= n.y * overlap * 0.5;
  b.x += n.x * overlap * 0.5; b.y += n.y * overlap * 0.5;
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const vn = rvx * n.x + rvy * n.y;
  if (vn > 0) return;
  const e = P.car.restitution;
  const j = -(1 + e) * vn / (1 / P.car.mass + 1 / P.car.mass);
  a.vx -= (j / P.car.mass) * n.x; a.vy -= (j / P.car.mass) * n.y;
  b.vx += (j / P.car.mass) * n.x; b.vy += (j / P.car.mass) * n.y;
  a.omega -= j * 0.02; b.omega += j * 0.02;
  a.hitTimer = 0.35; b.hitTimer = 0.35;
  emit(s, "collision", { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.min(1, Math.abs(vn) / 30) });
}

function collideCarBall(s, car, ball) {
  const dx = ball.x - car.x, dy = ball.y - car.y;
  const d = len(dx, dy);
  const minD = F.carRadius + F.ballRadius;
  if (d >= minD || d < 1e-6) return;
  const n = { x: dx / d, y: dy / d };
  const overlap = minD - d;
  ball.x += n.x * overlap; ball.y += n.y * overlap;
  const rvx = ball.vx - car.vx, rvy = ball.vy - car.vy;
  const vn = rvx * n.x + rvy * n.y;
  if (vn > 0) return;
  const e = Math.max(P.car.restitution, P.ball.restitution);
  const inv = 1 / P.car.mass + 1 / P.ball.mass;
  const j = -(1 + e) * vn / inv;
  car.vx -= (j / P.car.mass) * n.x; car.vy -= (j / P.car.mass) * n.y;
  ball.vx += (j / P.ball.mass) * n.x * U.collisionTransfer;
  ball.vy += (j / P.ball.mass) * n.y * U.collisionTransfer;
  // 球被撞飞时给一点抬升，复现源码球从高处落下
  ball.vh += 2.2;
  car.hitTimer = 0.28;
  emit(s, "collision", { x: ball.x, y: ball.y, power: Math.min(1, Math.abs(vn) / 25) });
}

function wallBounceCar(car) {
  const r = F.carRadius;
  if (car.x < -F.wallX + r) { car.x = -F.wallX + r; car.vx = Math.abs(car.vx) * P.wallRestitution; }
  if (car.x > F.wallX - r) { car.x = F.wallX - r; car.vx = -Math.abs(car.vx) * P.wallRestitution; }
  if (car.y < -F.wallY + r) { car.y = -F.wallY + r; car.vy = Math.abs(car.vy) * P.wallRestitution; }
  if (car.y > F.wallY - r) { car.y = F.wallY - r; car.vy = -Math.abs(car.vy) * P.wallRestitution; }
}

function physicsStep(s, dt, level) {
  const [a, b] = s.cars;

  // 输入映射：键盘 / AI 都落到同一组 c_left / c_right / c_up / c_down
  if (s.mode === "pvcpu") {
    b.controls = aiControls(s, level);
    b.thrustScale = level.aiSpeedScale;
  } else {
    b.thrustScale = 1;
  }

  for (const car of s.cars) {
    const c = car.allowControl ? car.controls : emptyControls();
    const scale = car.thrustScale || 1;
    const accBase = P.car.speed * U.thrustGain * scale * dt;
    let active = false;
    car.turning = false;

    if (car.direct) {
      // 俯视四向直控：A/D = 后退/前进（屏幕左右），W/S = 上/下。
      // 世界 y 向下为正（toScreen: centerY + y * pxPerUnit），所以 up=-y、down=+y。
      const dx = (c.right ? 1 : 0) - (c.left ? 1 : 0);
      const dy = (c.down ? 1 : 0) - (c.up ? 1 : 0);
      const mag = len(dx, dy);
      if (mag > 0) {
        car.vx += (dx / mag) * accBase;
        car.vy += (dy / mag) * accBase;
        active = true;
      }
      // 车头只做视觉跟随，不参与施力：既保留朝向反馈，又不会「原地打转」。
      const sp0 = len(car.vx, car.vy);
      if (sp0 > 1.2) {
        const target = Math.atan2(car.vy, car.vx);
        const diff = Math.atan2(Math.sin(target - car.angle), Math.cos(target - car.angle));
        car.turning = Math.abs(diff) > 0.45;
        car.angle += diff * Math.min(1, C.input.directTurnLerp * dt);
      }
      car.omega = 0;
    } else {
      // 原作赛车式：源码 c_down 且非 c_up 时左右转向取反（倒车反打）
      const steerSign = (c.down && !c.up) ? -1 : 1;
      const steer = ((c.left ? 1 : 0) - (c.right ? 1 : 0)) * steerSign;
      if (steer !== 0) {
        car.omega += steer * P.car.rotSpeed * U.steerGain * dt;
      } else {
        // 松开转向键必须快速收敛：源码 angularDamping=0.999 在 2D 里几乎不衰减，
        // 残留角速度会让飞船一直原地转圈。
        car.omega *= Math.max(0, 1 - P.angularBrake * dt);
      }
      car.omega = clamp(car.omega, -P.car.maxRotSpeed, P.car.maxRotSpeed);
      car.omega *= Math.max(0, 1 - P.car.angularDamping * dt);
      car.angle += car.omega * dt * U.angleSpeed;

      // 源码用 entity.right 作为车头轴；2D 里统一归一化为 forward=(cos,sin)
      const throttle = (c.up ? 1 : 0) - (c.down ? 1 : 0);
      const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
      car.vx += fx * throttle * accBase; car.vy += fy * throttle * accBase;
      active = c.up || c.down;
    }

    const damp = Math.max(0, 1 - P.car.linearDamping * dt);
    car.vx *= damp; car.vy *= damp;
    const sp = len(car.vx, car.vy);
    const limit = P.car.maxSpeed * U.maxSpeedScale;
    if (sp > limit) {
      const k = limit / sp;
      car.vx *= k; car.vy *= k;
    }
    car.x += car.vx * dt; car.y += car.vy * dt;
    wallBounceCar(car);

    car.lerpForce += ((active && car.allowControl ? 1 : 0) - car.lerpForce) * Math.min(1, C.feedback.forceLerp * dt);
    if (car.hitTimer > 0) {
      car.hitTimer -= dt;
      car.animState = "bump";
    } else if (car.turning || Math.abs(car.omega) > 1.1) {
      car.animState = "turn";
    } else if (active || sp > 4) {
      car.animState = "drive";
    } else {
      car.animState = "idle";
    }
  }

  collideCars(s, a, b);

  const ball = s.ball;
  ball.vx *= Math.max(0, 1 - P.ball.linearDamping * dt);
  ball.vy *= Math.max(0, 1 - P.ball.linearDamping * dt);
  ball.x += ball.vx * dt; ball.y += ball.vy * dt;

  // 高度：重力 -30，落地按地面弹性 0.5 反弹
  ball.vh += P.gravity * dt;
  ball.height += ball.vh * dt;
  if (ball.height < F.ballRadius) {
    ball.height = F.ballRadius;
    ball.vh = Math.abs(ball.vh) * P.floorRestitution;
    if (ball.vh < 0.6) ball.vh = 0;
  }

  collideCarBall(s, a, ball);
  collideCarBall(s, b, ball);

  // 先判球门，再判边墙（球门口是开口）
  if (ball.alive && ball.x <= -F.goalX && Math.abs(ball.y) <= F.goalHalfHeight) {
    onGoal(s, 2);
  } else if (ball.alive && ball.x >= F.goalX && Math.abs(ball.y) <= F.goalHalfHeight) {
    onGoal(s, 1);
  } else {
    const r = F.ballRadius;
    if (ball.x < -F.wallX + r) { ball.x = -F.wallX + r; ball.vx = Math.abs(ball.vx) * P.wallRestitution; }
    if (ball.x > F.wallX - r) { ball.x = F.wallX - r; ball.vx = -Math.abs(ball.vx) * P.wallRestitution; }
    if (ball.y < -F.wallY + r) { ball.y = -F.wallY + r; ball.vy = Math.abs(ball.vy) * P.wallRestitution; }
    if (ball.y > F.wallY - r) { ball.y = F.wallY - r; ball.vy = -Math.abs(ball.vy) * P.wallRestitution; }
  }

  // 反弹检测：速度突变 > 1 触发音效 + 挤压形变（源码 Ball.update）
  const speed = len(ball.vx, ball.vy);
  const delta = Math.abs(ball.lastSpeed - speed);
  if (delta > B.bounceDeltaThreshold) {
    ball.lastBounceAt = s.time;
    const r = B.distortRandom;
    ball.distort = {
      x: B.distortBase + (Math.random() * 2 - 1) * r,
      y: B.distortBase + (Math.random() * 2 - 1) * r,
      z: B.distortBase + (Math.random() * 2 - 1) * r,
    };
    emit(s, "bounce", {
      volume: B.bounceVolumeFactor * (delta - 1),
      pitch: B.bouncePitchBase + Math.random() * B.bouncePitchRandom,
      power: Math.min(1, delta / 20),
    });
  }
  ball.lastSpeed = speed;

  const k = bounceCurve((s.time - ball.lastBounceAt) * 1000 / B.distortDurationMs);
  ball.scaleX = ball.distort.x + (1 - ball.distort.x) * k;
  ball.scaleY = ball.distort.y + (1 - ball.distort.y) * k;
}

function onGoal(s, scorer) {
  const b = s.ball;
  if (!b.alive) return;
  b.alive = false;
  s.score[scorer - 1] += 1;
  for (const c of s.cars) c.allowControl = false;
  s.phase = "goal";
  s.phaseTimer = M.goalResetDelay;
  emit(s, "goal", { scorer, score: s.score.slice() });
}

function advancePhase(s, dt, level) {
  s.time += dt;
  if (s.phase === "countdown") {
    s.countdownTimer -= dt;
    if (s.countdownTimer <= 0) {
      if (s.countdown > 1) {
        s.countdown -= 1;
        s.countdownTimer = M.countdownStep;
        emit(s, "countdown", { value: s.countdown });
      } else {
        s.phase = "playing";
        for (const c of s.cars) c.allowControl = true;
        emit(s, "whistle", {});
      }
    }
    physicsStep(s, dt, level);
    return;
  }
  if (s.phase === "playing") {
    physicsStep(s, dt, level);
    return;
  }
  if (s.phase === "goal") {
    physicsStep(s, dt, level);
    s.phaseTimer -= dt;
    if (s.phaseTimer <= 0) {
      const won = s.score[0] >= M.goalsToWin || s.score[1] >= M.goalsToWin;
      if (won) {
        s.winner = s.score[0] > s.score[1] ? 1 : 2;
        s.phase = "win";
        s.phaseTimer = M.winShowTime;
        for (const c of s.cars) c.animState = s.winner === c.team ? "victory" : "stun";
        emit(s, "win", { winner: s.winner, score: s.score.slice() });
      } else {
        resetPositions(s);
        startCountdown(s);
        emit(s, "countdown", { value: s.countdown });
      }
    }
    return;
  }
  if (s.phase === "win") {
    s.phaseTimer -= dt;
    if (s.phaseTimer <= 0) {
      s.phase = "result";
      emit(s, "result", { winner: s.winner, score: s.score.slice() });
    }
  }
}

export function stepMatch(s, dt, level) {
  const lvl = level || getLevel(s.levelId);
  const step = Math.min(dt, P.fixedStep * P.maxStepsPerFrame);
  advancePhase(s, step, lvl);
}

/* 视图换算：源码世界坐标 -> 屏幕像素（俯视倾斜） */
export function toScreen(x, y) {
  return {
    x: C.view.centerX + x * C.view.pxPerUnit,
    y: C.view.centerY + y * C.view.pxPerUnit * C.view.tiltY,
  };
}

export function shadowScale(height) {
  const S = C.shadow;
  const t = (clamp(height, S.minHeight, S.maxHeight) - S.minHeight) / (S.maxHeight - S.minHeight);
  return S.maxScale + (S.minScale - S.maxScale) * t;
}

export default { createMatch, startMatch, stepMatch, drainEvents, toScreen, shadowScale, aiControls, getLevel };
