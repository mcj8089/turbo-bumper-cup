/* 键盘 / 触控统一输入映射。桌面保留源码的 W A S D / 方向键四键，
 * 语义由 input.controlMode 决定：direct 时四个键是屏幕四向，tank 时是转向 + 油门。
 * 移动端左右半屏各一个虚拟摇杆。 */

import { GAME_CONFIG } from '../../config/game.config.js';
import { signedAngleDiff } from './match.js';

const C = GAME_CONFIG;
const IN = C.input;

function emptyControls() { return { left: false, right: false, up: false, down: false }; }

function keyControls(scheme, down) {
  return {
    left: down.has(scheme.left),
    right: down.has(scheme.right),
    up: down.has(scheme.up),
    down: down.has(scheme.down),
  };
}

/* 摇杆方向 -> 四键控制量。
 * direct：摇杆是屏幕方向（x 右为正、y 下为正），直接映射成四个方向；
 * tank：还原源码 JoyStickLeft.updateDrag 的 ±30° 转向阈值 + 恒油门。 */
export function vectorToControls(vec, carAngle) {
  const mag = Math.sqrt(vec.x * vec.x + vec.y * vec.y);
  if (mag < IN.joystickDeadzone) return emptyControls();
  if (IN.controlMode === "direct") {
    const dz = IN.directDeadzone;
    return {
      left: vec.x < -dz,
      right: vec.x > dz,
      up: vec.y < -dz,
      down: vec.y > dz,
    };
  }
  const world = { x: vec.x, y: vec.y / C.view.tiltY };
  const forward = { x: Math.cos(carAngle), y: Math.sin(carAngle) };
  const r = signedAngleDiff(forward, world);
  return {
    left: r < -IN.steerAngle,
    right: r > IN.steerAngle,
    up: true,
    down: false,
  };
}

function makeStick(root, id) {
  const base = document.createElement("div");
  base.className = "stick-base hidden";
  base.id = "stick-" + id;
  const handle = document.createElement("div");
  handle.className = "stick-handle";
  base.appendChild(handle);
  root.appendChild(base);
  return { base, handle, pointerId: null, ox: 0, oy: 0, dx: 0, dy: 0 };
}

export function createInput(root) {
  const down = new Set();
  const sticks = { p1: makeStick(root, "p1"), p2: makeStick(root, "p2") };

  const onKeyDown = (e) => {
    down.add(e.code);
    if (IN.preventKeys.indexOf(e.key) >= 0) e.preventDefault();
  };
  const onKeyUp = (e) => { down.delete(e.code); };
  const onBlur = () => { down.clear(); };
  window.addEventListener("keydown", onKeyDown, { passive: false });
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  function owner(e) {
    return e.clientX < window.innerWidth * 0.5 ? sticks.p1 : sticks.p2;
  }
  const onDown = (e) => {
    if (e.target && e.target.closest && e.target.closest(".ui-layer")) return;
    const s = owner(e);
    if (s.pointerId !== null) return;
    s.pointerId = e.pointerId;
    s.ox = e.clientX; s.oy = e.clientY;
    s.dx = 0; s.dy = 0;
    s.base.style.left = e.clientX + "px";
    s.base.style.top = e.clientY + "px";
    s.base.classList.remove("hidden");
  };
  const onMove = (e) => {
    const s = sticks.p1.pointerId === e.pointerId ? sticks.p1
      : sticks.p2.pointerId === e.pointerId ? sticks.p2 : null;
    if (!s) return;
    const max = IN.joystickRadius * 1.6;
    let dx = e.clientX - s.ox, dy = e.clientY - s.oy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    const r = IN.joystickRadius * 1.6;
    s.dx = dx / r; s.dy = dy / r;
    s.handle.style.transform = "translate(" + dx + "px," + dy + "px)";
    s.handle.style.setProperty("--sx", dx + "px");
    s.handle.style.setProperty("--sy", dy + "px");
  };
  const onUp = (e) => {
    for (const k of Object.keys(sticks)) {
      const s = sticks[k];
      if (s.pointerId === e.pointerId) {
        s.pointerId = null; s.dx = 0; s.dy = 0;
        s.handle.style.transform = "translate(0px,0px)";
        s.base.classList.add("hidden");
      }
    }
  };
  root.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  function stickVector(s) { return { x: s.dx, y: s.dy }; }

  function read(mode, match) {
    const car1 = match.cars[0], car2 = match.cars[1];
    const v1 = stickVector(sticks.p1);
    const v2 = stickVector(sticks.p2);
    const p1 = sticks.p1.pointerId !== null ? vectorToControls(v1, car1.angle) : keyControls(IN.schemes.p1, down);
    let p2;
    if (mode === "pvp") {
      p2 = sticks.p2.pointerId !== null ? vectorToControls(v2, car2.angle) : keyControls(IN.schemes.p2, down);
    } else {
      p2 = emptyControls();
    }
    return { p1, p2 };
  }

  function destroy() {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    root.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
  }

  return { read, destroy, sticks };
}

export default { createInput, vectorToControls };
