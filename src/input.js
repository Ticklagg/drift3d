// Eingabe: Tastatur, Touch (Buttons oder Neigen) und Gamepad, frei belegbar
export const ACTIONS = [['gas', 'Gas'], ['brake', 'Bremse / Rückwärts'], ['left', 'Links lenken'], ['right', 'Rechts lenken'], ['hb', 'Handbremse'], ['clutch', 'Kupplung (Kick)'], ['shiftUp', 'Hochschalten'], ['shiftDown', 'Runterschalten'], ['cam', 'Kamera'], ['lights', 'Licht an/aus'], ['reset', 'Neustart'], ['menu', 'Pause / Menü']];
export const PAD_ENABLED = false; // auf true setzen, um Controller wieder zu erlauben
const HOLD = new Set(['gas', 'brake', 'left', 'right', 'hb', 'clutch']);
export const DEF_CFG = {
  keys: { gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], hb: ['Space', ''], clutch: ['ShiftLeft', ''], shiftUp: ['KeyE', ''], shiftDown: ['KeyQ', ''], cam: ['KeyC', ''], lights: ['KeyL', ''], reset: ['KeyR', ''], menu: ['Escape', 'KeyP'] },
  pad: { gas: 7, brake: 6, hb: 0, left: 14, right: 15, cam: 3, lights: 5, reset: 2, menu: 9, clutch: 4, shiftUp: -1, shiftDown: -1 },
  axis: 0, invert: false, dead: 0.12, curve: 1.4, rumble: true, rumbleStr: 1,
  tilt: false, tiltSens: 1, touchSize: 1
};
const clone = o => JSON.parse(JSON.stringify(o));
export const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Start', 'L3', 'R3', 'D-Pad ↑', 'D-Pad ↓', 'D-Pad ←', 'D-Pad →', 'Home'];
export function keyName(c) {
  if (!c) return '–';
  const m = { Space: 'Leertaste', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Strg', ControlRight: 'Strg R', AltLeft: 'Alt', Enter: 'Enter', Tab: 'Tab', Backspace: '⌫' };
  if (m[c]) return m[c];
  if (c.startsWith('Key')) return c.slice(3);
  if (c.startsWith('Digit')) return c.slice(5);
  if (c.startsWith('Numpad')) return 'Num ' + c.slice(6);
  return c;
}

export class Input {
  constructor(root, saved) {
    this.cfg = Object.assign(clone(DEF_CFG), saved || {});
    this.cfg.keys = Object.assign(clone(DEF_CFG.keys), (saved && saved.keys) || {});
    this.cfg.pad = Object.assign(clone(DEF_CFG.pad), (saved && saved.pad) || {});
    this.root = root;
    this.keys = { left: 0, right: 0, gas: 0, brake: 0, hb: 0, clutch: 0 };
    this.touch = { left: 0, right: 0, gas: 0, brake: 0, hb: 0 };
    this.K = { steer: 0, gas: 0, brake: 0, hb: 0, analog: false };
    this.actions = []; this.padPrev = []; this.usingPad = false; this.padName = ''; this.capture = null; this.tiltVal = 0;
    this.rebuild();
    addEventListener('keydown', e => {
      if (this.capture && this.capture.kind === 'key') { e.preventDefault(); const cb = this.capture.cb; this.capture = null; cb(e.code === 'Escape' ? null : e.code); return; }
      if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
      if (e.code === 'F11' || e.code === 'KeyF') { this.actions.push('full'); e.preventDefault(); return; }
      if (e.code === 'Enter') this.actions.push('enter');
      const a = this.codeMap[e.code];
      if (e.code === 'Escape' && a !== 'menu') { this.actions.push('menu'); e.preventDefault(); return; }
      if (!a) return;
      e.preventDefault(); this.usingPad = false;
      if (HOLD.has(a)) this.keys[a] = 1; else if (!e.repeat) this.actions.push(a);
    });
    addEventListener('keyup', e => { const a = this.codeMap[e.code]; if (a && HOLD.has(a)) this.keys[a] = 0; });
    addEventListener('blur', () => this.clear());
    root.querySelectorAll('.tb').forEach(bt => {
      const k = bt.dataset.k;
      const on = e => { e.preventDefault(); this.touch[k] = 1; bt.classList.add('on'); try { bt.setPointerCapture(e.pointerId); } catch (_) {} };
      const off = e => { e.preventDefault(); this.touch[k] = 0; bt.classList.remove('on'); };
      bt.addEventListener('pointerdown', on); bt.addEventListener('pointerup', off); bt.addEventListener('pointercancel', off);
      bt.addEventListener('contextmenu', e => e.preventDefault());
    });
    addEventListener('deviceorientation', e => {
      if (!this.cfg.tilt || e.beta == null) return;
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      let v = ang === 90 ? e.beta : (ang === -90 || ang === 270) ? -e.beta : e.gamma;
      this.tiltVal = Math.max(-1, Math.min(1, v / 25 * this.cfg.tiltSens));
    });
    addEventListener('gamepadconnected', e => { this.padName = e.gamepad.id; });
    addEventListener('gamepaddisconnected', () => { this.padName = ''; });
  }
  rebuild() {
    this.codeMap = {};
    for (const [a, codes] of Object.entries(this.cfg.keys)) for (const c of codes) if (c) this.codeMap[c] = a;
    this.root.classList.toggle('tilt', !!this.cfg.tilt);
    this.root.style.setProperty('--tbs', this.cfg.touchSize);
  }
  // Taste belegen; doppelte Belegungen werden entfernt
  setKey(action, slot, code) {
    if (code) for (const codes of Object.values(this.cfg.keys)) for (let i = 0; i < codes.length; i++) if (codes[i] === code) codes[i] = '';
    this.cfg.keys[action][slot] = code || ''; this.rebuild();
  }
  setPad(action, btn) {
    for (const [a, b] of Object.entries(this.cfg.pad)) if (b === btn && a !== action) this.cfg.pad[a] = -1;
    this.cfg.pad[action] = btn;
  }
  reset(part) {
    if (part === 'keys') this.cfg.keys = clone(DEF_CFG.keys);
    else if (part === 'pad') { this.cfg.pad = clone(DEF_CFG.pad); Object.assign(this.cfg, { axis: 0, invert: false, dead: DEF_CFG.dead, curve: DEF_CFG.curve, rumble: true, rumbleStr: 1 }); }
    this.rebuild();
  }
  async enableTilt(on) {
    if (on && typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      try { if (await DeviceOrientationEvent.requestPermission() !== 'granted') on = false; } catch (e) { on = false; }
    }
    this.cfg.tilt = on; this.rebuild(); return on;
  }
  clear() { for (const o of [this.keys, this.touch]) for (const k in o) o[k] = 0; }
  pad() { const pads = navigator.getGamepads ? navigator.getGamepads() : []; for (const p of pads) if (p && p.connected) return p; return null; }
  rumble(strong, weak, ms) {
    if (!this.cfg.rumble || !this.usingPad) return;
    const p = this.pad(); const s = this.cfg.rumbleStr;
    if (p && p.vibrationActuator && p.vibrationActuator.playEffect) p.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong * s), weakMagnitude: Math.min(1, weak * s) }).catch(() => {});
  }
  poll() {
    const k = this.keys, t = this.touch, cfg = this.cfg;
    let steer = (k.right || t.right) - (k.left || t.left), gas = k.gas || t.gas, brake = k.brake || t.brake, hb = k.hb || t.hb, analog = false;
    if (cfg.tilt && Math.abs(this.tiltVal) > Math.abs(steer)) { steer = Math.abs(this.tiltVal) < 0.06 ? 0 : this.tiltVal; analog = true; }
    const p = PAD_ENABLED ? this.pad() : null; // Controller vorerst abgeschaltet
    if (p) {
      this.padName = p.id;
      const val = i => i >= 0 && p.buttons[i] ? p.buttons[i].value : 0, pressed = i => i >= 0 && p.buttons[i] && p.buttons[i].pressed;
      // Belegen: nächste gedrückte Taste / bewegte Achse übernehmen
      if (this.capture && this.capture.kind !== 'key') {
        const c = this.capture;
        if (c.kind === 'pad') { for (let i = 0; i < p.buttons.length; i++) if (p.buttons[i].value > 0.5 && !this.padPrev[i]) { this.capture = null; c.cb(i); break; } }
        else if (c.kind === 'axis') { for (let i = 0; i < p.axes.length; i++) if (Math.abs(p.axes[i]) > 0.6) { this.capture = null; c.cb(i); break; } }
        for (let i = 0; i < p.buttons.length; i++) this.padPrev[i] = p.buttons[i].value > 0.5;
        this.K = Object.assign(this.K, { steer: 0, gas: 0, brake: 0, hb: 0 }); return this.K;
      }
      let ax = p.axes[cfg.axis] || 0; if (cfg.invert) ax = -ax;
      ax = Math.abs(ax) < cfg.dead ? 0 : Math.sign(ax) * (Math.abs(ax) - cfg.dead) / (1 - cfg.dead);
      const pg = val(cfg.pad.gas), pb = val(cfg.pad.brake);
      if (ax || pg > 0.05 || pb > 0.05 || p.buttons.some(b => b.pressed)) this.usingPad = true;
      if (Math.abs(ax) > Math.abs(steer)) { steer = Math.sign(ax) * Math.abs(ax) ** cfg.curve; analog = true; }
      if (pressed(cfg.pad.left)) steer = -1; if (pressed(cfg.pad.right)) steer = 1;
      gas = Math.max(gas, pg); brake = Math.max(brake, pb); hb = (hb || pressed(cfg.pad.hb)) ? 1 : 0;
      const edge = (i, a) => { if (i < 0) return; const now = !!pressed(i); if (now && !this.padPrev[i]) this.actions.push(a); };
      edge(cfg.pad.menu, 'menu'); edge(cfg.pad.cam, 'cam'); edge(cfg.pad.reset, 'reset'); edge(cfg.pad.lights, 'lights');
      edge(1, 'back'); edge(12, 'up'); edge(13, 'down'); edge(14, 'leftNav'); edge(15, 'rightNav'); edge(0, 'ok');
      for (let i = 0; i < p.buttons.length; i++) this.padPrev[i] = !!p.buttons[i].pressed;
    }
    Object.assign(this.K, { steer, gas, brake, hb, analog, clutch: k.clutch || 0 });
    return this.K;
  }
}
