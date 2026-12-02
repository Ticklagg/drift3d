// Tuning-Teile wie in Rennspielen üblich: Gruppen (Motor, Aufladung, Antrieb, Fahrwerk, Reifen, Karosserie),
// jedes Teil in Stufen (Serie, Sport, Rennsport ...). Manche Teile schalten Einstellungen im Setup frei.
// e: Wirkung der Stufe. pow = Leistung (Faktor), red = Begrenzer (+U/min), grip, rear (Heckgrip-Faktor), mass (Faktor),
// steer (+Grad Lenkeinschlag), kick (Kupplungskick-Faktor), shift (Schaltzeit s), lag (Turboloch), unlock (Setup-Freigabe)
export const GROUPS = [
  ['motor', 'Motor'], ['turbo', 'Aufladung'], ['antrieb', 'Antrieb'], ['fahrwerk', 'Fahrwerk'], ['reifen', 'Reifen'], ['karosserie', 'Karosserie']
];
const S = (name, price, e = {}, desc = '') => ({ name, price, e, desc });
export const PARTS = [
  // Motor
  { id: 'filter', g: 'motor', name: 'Luftfilter', tiers: [S('Serie', 0), S('Sport', 600, { pow: 1.03 }), S('Rennsport', 1400, { pow: 1.06 })] },
  { id: 'intake', g: 'motor', name: 'Ansaugbrücke & Drosselklappe', tiers: [S('Serie', 0), S('Sport', 1200, { pow: 1.04 }), S('Rennsport', 2800, { pow: 1.08 })] },
  { id: 'cams', g: 'motor', name: 'Nockenwellen', tiers: [S('Serie', 0), S('Sport', 1800, { pow: 1.05, red: 100 }), S('Rennsport', 4200, { pow: 1.09, red: 250 })] },
  { id: 'valves', g: 'motor', name: 'Ventile & Ventilfedern', tiers: [S('Serie', 0), S('Rennsport', 2600, { red: 300 }, 'Mehr Drehzahl möglich')] },
  { id: 'pistons', g: 'motor', name: 'Kolben & Verdichtung', tiers: [S('Serie', 0), S('Sport', 3000, { pow: 1.06 }), S('Rennsport', 7000, { pow: 1.12 })] },
  { id: 'exhaust', g: 'motor', name: 'Abgasanlage', tiers: [S('Serie', 0), S('Sport', 1500, { pow: 1.04 }), S('Rennsport', 3600, { pow: 1.07 }, 'Lauter, mehr Fehlzündungen')] },
  { id: 'flywheel', g: 'motor', name: 'Schwungrad', tiers: [S('Serie', 0), S('Leichtbau', 1100, { rev: 1.2 }, 'Dreht schneller hoch'), S('Rennsport', 2400, { rev: 1.4 })] },
  { id: 'ecu', g: 'motor', name: 'Steuergerät', tiers: [S('Serie', 0), S('Stufe 1', 2500, { pow: 1.06, red: 200 }), S('Stufe 2', 6000, { pow: 1.12, red: 400 }),
    S('Frei programmierbar', 18000, { pow: 1.12, unlock: 'ecuFree' }, 'Begrenzer-Drehzahl und -Härte frei einstellbar')] },
  // Aufladung
  { id: 'turbo', g: 'turbo', name: 'Turbolader', tiers: [S('Serie (Biturbo)', 0), S('Sport-Turbos', 5500, { pow: 1.1, lag: 1 }), S('Rennsport-Turbos', 12000, { pow: 1.2, lag: 2 }, 'Viel Leistung, spürbares Turboloch')] },
  { id: 'intercooler', g: 'turbo', name: 'Ladeluftkühler', tiers: [S('Serie', 0), S('Sport', 1600, { pow: 1.03 }), S('Rennsport', 3500, { pow: 1.06 })] },
  // Antrieb
  { id: 'clutch', g: 'antrieb', name: 'Kupplung', tiers: [S('Serie', 0), S('Sport', 1400, { kick: 1.3 }), S('Rennsport', 3200, { kick: 1.6, shift: 0.12 }, 'Harter Kupplungskick')] },
  { id: 'gearbox', g: 'antrieb', name: 'Getriebe', tiers: [S('Serie (7-DKG)', 0), S('Sport', 3500, { shift: 0.12 }, 'Schneller schalten'), S('Rennsport', 9000, { shift: 0.08, unlock: 'gearbox' }, 'Übersetzung frei einstellbar')] },
  { id: 'driveshaft', g: 'antrieb', name: 'Kardanwelle', tiers: [S('Serie', 0), S('Carbon', 2200, { mass: 0.99, rev: 1.1 })] },
  { id: 'diff', g: 'antrieb', name: 'Sperrdifferenzial', tiers: [S('Serie (aktiv)', 0), S('Sport-Sperre', 2600, { rear: 0.97, unlock: 'diff' }), S('Rennsport-Sperre', 5200, { rear: 0.94, unlock: 'diff' }, 'Heck bricht kontrolliert aus')] },
  // Fahrwerk
  { id: 'springs', g: 'fahrwerk', name: 'Federn & Dämpfer', tiers: [S('Serie', 0), S('Sport (tiefer)', 2400, { grip: 1.03, fixed: { height: -2, springF: 1.15, springR: 1.15 } }), S('Gewindefahrwerk', 6500, { grip: 1.04, unlock: 'coilovers' }, 'Härte, Dämpfung, Höhe, Sturz frei einstellbar')] },
  { id: 'arb', g: 'fahrwerk', name: 'Stabilisatoren', tiers: [S('Serie', 0), S('Sport', 1300, { roll: 0.8 }), S('Rennsport', 2800, { roll: 0.6 })] },
  { id: 'brakes', g: 'fahrwerk', name: 'Bremsen', tiers: [S('Serie', 0), S('Sport', 2000, { brake: 1.15 }), S('Rennsport', 5000, { brake: 1.3, unlock: 'brakes' }, 'Bremsbalance einstellbar')] },
  { id: 'steerkit', g: 'fahrwerk', name: 'Lenkwinkel-Kit', tiers: [S('Serie', 0), S('Drift-Kit', 3000, { steer: 10 }), S('Pro-Kit', 7500, { steer: 20 }, 'Riesige Driftwinkel')] },
  // Reifen
  { id: 'tires', g: 'reifen', name: 'Reifenmischung', tiers: [S('Straße', 0), S('Sport', 1500, { grip: 1.05 }), S('Semi-Slick', 4000, { grip: 1.1 }), S('Drift-Reifen', 3000, { grip: 1.04, rear: 0.93 }, 'Hinten weniger Grip, viel Rauch'), S('Rennslick', 9000, { grip: 1.16 })] },
  { id: 'width', g: 'reifen', name: 'Reifenbreite', tiers: [S('Serie', 0), S('Breit', 2200, { grip: 1.03, mass: 1.01 }), S('Extra breit', 4500, { grip: 1.06, mass: 1.02 })] },
  // Karosserie
  { id: 'weight', g: 'karosserie', name: 'Leichtbau', tiers: [S('Serie', 0), S('Stufe 1', 2000, { mass: 0.96 }), S('Stufe 2', 5000, { mass: 0.92 }), S('Carbon', 11000, { mass: 0.87 })] },
  { id: 'aero', g: 'karosserie', name: 'Aerodynamik', tiers: [S('Serie (GTS-Flügel)', 0), S('Rennsport', 3800, { grip: 1.03, top: -2 }, 'Mehr Anpressdruck, etwas weniger Vmax')] }
];

// installed: { partId: tierIndex }
export function computeStats(st, installed = {}) {
  let pow = 1, grip = 1, mass = 1, rear = 1, red = 0, steer = 0, kick = 1, shift = 0.18, lag = 0, rev = 1, roll = 1, brake = 1, top = 0;
  const unlocks = new Set(), fixed = {};
  for (const p of PARTS) {
    const t = p.tiers[installed[p.id] || 0], e = t.e;
    if (e.pow) pow *= e.pow; if (e.grip) grip *= e.grip; if (e.mass) mass *= e.mass; if (e.rear) rear *= e.rear;
    if (e.red) red += e.red; if (e.steer) steer += e.steer; if (e.kick) kick = Math.max(kick, e.kick); if (e.shift) shift = Math.min(shift, e.shift);
    if (e.lag) lag = e.lag; if (e.rev) rev = Math.max(rev, e.rev); if (e.roll) roll = Math.min(roll, e.roll); if (e.brake) brake = e.brake; if (e.top) top += e.top;
    if (e.unlock) unlocks.add(e.unlock); if (e.fixed) Object.assign(fixed, e.fixed);
  }
  return {
    pow: st.pow * pow, hp: (st.hp || 150 * st.pow) * pow, tt: !!st.tt, grip: st.grip * grip, mass: st.mass * mass, rear,
    top: 62 + top + (pow - 1) * 12, steerAdd: steer, redline: (st.red || 7000) + red, turbo: lag, kick, shift, rev, roll, brake, unlocks, fixed
  };
}
// Welche Setup-Regler welches Teil brauchen
export const SETUP_NEEDS = { springF: 'coilovers', springR: 'coilovers', damp: 'coilovers', height: 'coilovers', camberF: 'coilovers', camberR: 'coilovers',
  diff: 'diff', brakeBal: 'brakes', final: 'gearbox', spread: 'gearbox', limiter: 'ecuFree', limCut: 'ecuFree' };
export const NEED_NAMES = { coilovers: 'Gewindefahrwerk', diff: 'Sperrdifferenzial', brakes: 'Rennsport-Bremsen', gearbox: 'Rennsport-Getriebe', ecuFree: 'frei programmierbares Steuergerät' };
