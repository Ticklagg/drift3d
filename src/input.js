// Eingabe: Tastatur, Touch-Buttons und Gamepad werden zu einem Zustand K zusammengeführt
const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'hb' };

export class Input {
  constructor(root) {
    this.keys = { left: 0, right: 0, gas: 0, brake: 0, hb: 0 };
    this.touch = { left: 0, right: 0, gas: 0, brake: 0, hb: 0 };
    this.K = { steer: 0, gas: 0, brake: 0, hb: 0, analog: false };
    this.actions = [];  // 'menu','reset','cam','full'
    this.padPrev = [];
    this.usingPad = false;
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      if (e.code === 'Escape' || e.code === 'KeyM' || e.code === 'KeyP') { this.actions.push('menu'); e.preventDefault(); return; }
      if (e.code === 'Enter') this.actions.push('enter');
      if (e.code === 'KeyR') this.actions.push('reset');
      if (e.code === 'KeyC') this.actions.push('cam');
      if (e.code === 'KeyF' || e.code === 'F11') { this.actions.push('full'); e.preventDefault(); }
      if (MAP[e.code]) { this.keys[MAP[e.code]] = 1; e.preventDefault(); this.usingPad = false; }
    });
    addEventListener('keyup', e => { if (MAP[e.code]) this.keys[MAP[e.code]] = 0; });
    addEventListener('blur', () => this.clear());
    root.querySelectorAll('.tb').forEach(bt => {
      const k = bt.dataset.k;
      const on = e => { e.preventDefault(); this.touch[k] = 1; bt.classList.add('on'); try { bt.setPointerCapture(e.pointerId); } catch (_) {} };
      const off = e => { e.preventDefault(); this.touch[k] = 0; bt.classList.remove('on'); };
      bt.addEventListener('pointerdown', on); bt.addEventListener('pointerup', off); bt.addEventListener('pointercancel', off);
      bt.addEventListener('contextmenu', e => e.preventDefault());
    });
  }
  clear() { for (const o of [this.keys, this.touch]) for (const k in o) o[k] = 0; }
  poll() {
    const k = this.keys, t = this.touch;
    let steer = (k.right || t.right) - (k.left || t.left), gas = k.gas || t.gas, brake = k.brake || t.brake, hb = k.hb || t.hb, analog = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const b = i => p.buttons[i] ? p.buttons[i].value : 0, pressed = i => p.buttons[i] && p.buttons[i].pressed;
      let ax = p.axes[0] || 0; ax = Math.abs(ax) < 0.12 ? 0 : (ax - Math.sign(ax) * 0.12) / 0.88;
      const pg = b(7), pb = b(6);
      if (Math.abs(ax) > 0 || pg > 0.05 || pb > 0.05 || pressed(0)) this.usingPad = true;
      if (Math.abs(ax) > Math.abs(steer)) { steer = Math.sign(ax) * Math.abs(ax) ** 1.4; analog = true; }
      if (pressed(14)) steer = -1; if (pressed(15)) steer = 1;
      gas = Math.max(gas, pg, pressed(12) ? 1 : 0); brake = Math.max(brake, pb, pressed(13) ? 1 : 0); hb = hb || pressed(0) || pressed(5) ? 1 : 0;
      const edge = (i, a) => { const now = !!pressed(i); if (now && !this.padPrev[i]) this.actions.push(a); this.padPrev[i] = now; };
      edge(9, 'menu'); edge(3, 'cam'); edge(2, 'reset'); edge(1, 'back');
      edge(12, 'up'); edge(13, 'down'); edge(0, 'ok');
      break;
    }
    Object.assign(this.K, { steer, gas, brake, hb, analog });
    return this.K;
  }
}
