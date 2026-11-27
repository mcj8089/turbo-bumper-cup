/* WebAudio 音层：music / motor / drift / sfx 独立增益。
 * 关键点（踩过的坑）：fetch + decodeAudioData 是异步的，启动先建振荡器兜底立即出声，
 * 每个文件解码完成再热替换；循环音层关闭要 stop + disconnect，不能只把 gain 设 0。 */

import { GAME_CONFIG } from '../../config/game.config.js';

const CFG = GAME_CONFIG.audio;
const LOOP_NAMES = ["motor", "drift", "music"];
const FALLBACK_FREQ = { motor: 62, drift: 180, music: 110 };

let ctx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let muted = false;
const buffers = Object.create(null);
const loops = Object.create(null);

function now() { return ctx ? ctx.currentTime : 0; }

function ensureLoop(name, gainNode) {
  if (loops[name]) return;
  const item = { gain: gainNode, node: null, gate: null, level: -1 };
  loops[name] = item;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = FALLBACK_FREQ[name] || 110;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  osc.connect(g); g.connect(gainNode);
  osc.start();
  item.node = osc;
  item.gate = g;
}

function upgradeLoop(name, buffer) {
  const item = loops[name];
  if (!item || !buffer || !ctx) return;
  try { item.node.stop(); item.node.disconnect(); } catch (e) { /* 已停止 */ }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const g = ctx.createGain();
  g.gain.value = 0.0001;
  src.connect(g); g.connect(item.gain);
  src.start();
  item.node = src;
  item.gate = g;
}

export function setLoopVolume(name, value) {
  const item = loops[name];
  if (!item || !ctx) return;
  const v = Math.max(0, Math.min(1, Number(value) || 0));
  if (Math.abs(v - item.level) < 0.02) return;   // 节流，避免自动化事件堆积
  item.level = v;
  try { item.gate.gain.setTargetAtTime(Math.max(v, 0.0001), now(), 0.06); } catch (e) { /* ignore */ }
}

async function decodeOne(name, url) {
  try {
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok) return;
    const raw = await res.arrayBuffer();
    const buf = await Promise.race([
      ctx.decodeAudioData(raw),
      new Promise((_, rej) => setTimeout(() => rej(new Error("decode timeout")), 6000)),
    ]);
    buffers[name] = buf;
    if (LOOP_NAMES.indexOf(name) >= 0) upgradeLoop(name, buf);
  } catch (e) {
    // 解码失败继续用振荡器兜底，不阻塞开屏
  }
}

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
    musicGain = ctx.createGain(); musicGain.gain.value = CFG.musicVolume; musicGain.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = CFG.sfxVolume; sfxGain.connect(master);
    ensureLoop("motor", sfxGain);
    ensureLoop("drift", sfxGain);
    ensureLoop("music", musicGain);
    setLoopVolume("music", 0.9);
    for (const name of Object.keys(CFG.files)) decodeOne(name, CFG.files[name]);
  } catch (e) {
    ctx = null;
  }
}

export function playSfx(name, opts) {
  if (!ctx || muted) return;
  const buf = buffers[name];
  const o = opts || {};
  if (!buf) {
    // 一次性起音兜底：用振荡器短音，冷却靠 performance.now（ctx 可能 suspended）
    const last = playSfx._last || 0;
    if (performance.now() - last < 60) return;
    playSfx._last = performance.now();
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 660;
    g.gain.setValueAtTime(0.0001, now());
    g.gain.exponentialRampToValueAtTime(0.12, now() + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now() + 0.12);
    osc.connect(g); g.connect(sfxGain);
    osc.start(); osc.stop(now() + 0.13);
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = Math.max(0.25, Math.min(3, o.pitch || 1));
  const g = ctx.createGain();
  g.gain.value = Math.max(0, Math.min(1, o.volume == null ? 1 : o.volume));
  src.connect(g); g.connect(sfxGain);
  src.start();
}

export function setMuted(value) {
  muted = !!value;
  if (master && ctx) {
    try { master.gain.setTargetAtTime(muted ? 0 : 1, now(), 0.02); } catch (e) { /* ignore */ }
  }
}

export function isMuted() { return muted; }

export default { unlockAudio, playSfx, setLoopVolume, setMuted, isMuted };
