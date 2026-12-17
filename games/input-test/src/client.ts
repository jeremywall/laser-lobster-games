import type { ClientGame } from '@lobster/game-sdk';
import { createInputs, STICK_RADIUS } from './input.ts';
import type { Device, Inputs } from './input.ts';
import { BUTTON_NAMES } from './pad.ts';
import { CAR, CONE, FIELD, MG, PLAYER, SNIPER, TARGET, World } from './world.ts';
import './style.css';

/** How many metres fit across the longer side of the screen, by what you're doing. */
export const VIEW = { foot: 30, mgScope: 40, sniperScope: 64, car: 38, carPerSpeed: 0.6 };
/** The longest a frame may count for, so a hidden tab doesn't fire a burst when it comes back. */
const MAX_DT = 0.05;
/** How often the readout panel redraws, ms. */
const READOUT_MS = 66;

const HINTS: Record<Device, { foot: string; car: string }> = {
  keyboard: {
    foot: 'WASD or arrows move · mouse aims · click or Space fires · right-click or Shift scopes · Q, 1, 2 or wheel swaps · E gets in the car',
    car: 'W/S or ↑/↓ gas and brake · A/D or ←/→ steer · Space handbrake · E gets out',
  },
  mouse: {
    foot: 'Mouse aims · click fires · right-click scopes · wheel swaps · WASD moves · E gets in the car',
    car: 'W/S or ↑/↓ gas and brake · A/D or ←/→ steer · Space handbrake · E gets out',
  },
  touch: {
    foot: 'Left thumb moves · right thumb aims, push it far to fire · buttons swap, scope and get in the car',
    car: 'Left thumb steers, push up for gas and down to brake · hold 🛑 to drift · 🚗 gets out',
  },
  gamepad: {
    foot: 'Left stick moves · right stick aims · RT fires · LT scopes · X swaps · Y gets in the car',
    car: 'Left stick steers · RT or A gas · LT brake and reverse · B handbrake · Y gets out',
  },
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

export const game: ClientGame<unknown, never> = {
  mount({ root, me, players }) {
    const color = players.find((p) => p.id === me)?.color ?? '#ffd34d';
    const wrap = el('div', 'it', root);
    const canvas = el('canvas', 'it-canvas', wrap);
    canvas.setAttribute('aria-label', 'Test ground');
    const hud = el('div', 'it-hud', wrap);
    const status = el('div', 'it-status', hud);
    const stats = el('div', 'it-stats', hud);
    const hint = el('div', 'it-hint', hud);

    const panel = el('div', 'it-panel', wrap);
    const toggle = el('button', 'it-toggle', panel, 'Inputs ▾');
    toggle.type = 'button';
    const readout = el('div', 'it-readout', panel);
    toggle.addEventListener('click', (e) => {
      readout.hidden = !readout.hidden;
      toggle.textContent = readout.hidden ? 'Inputs ▸' : 'Inputs ▾';
      // Give the keyboard back to the game, or Space would press this again.
      if (e.detail > 0) toggle.blur();
    });

    const pad = el('div', 'it-pad', wrap);
    const buttons = {
      swap: el('button', 'it-btn', pad, '🔁'),
      scope: el('button', 'it-btn', pad, '🔭'),
      car: el('button', 'it-btn', pad, '🚗'),
      handbrake: el('button', 'it-btn', pad, '🛑'),
    };
    buttons.swap.setAttribute('aria-label', 'Swap weapon');
    buttons.scope.setAttribute('aria-label', 'Scope');
    buttons.car.setAttribute('aria-label', 'Get in or out of the car');
    buttons.handbrake.setAttribute('aria-label', 'Handbrake');
    for (const b of Object.values(buttons)) b.tabIndex = -1;

    const world = new World();
    const inputs = createInputs(canvas, buttons);
    // Touch buttons show on touch screens, and on anything once a finger is used.
    const coarse = matchMedia('(pointer: coarse)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const camera = { x: world.player.x, y: world.player.y, view: VIEW.foot };
    const scale = () => Math.max(width, height) / camera.view;
    const toWorld = (x: number, y: number) => ({
      x: camera.x + (x - width / 2) / scale(),
      y: camera.y + (y - height / 2) / scale(),
    });
    const aimAt = (x: number, y: number): [number, number] => {
      const p = toWorld(x, y);
      return [p.x - world.player.x, p.y - world.player.y];
    };

    const ctx = canvas.getContext('2d')!;
    let last = performance.now();
    let lastReadout = 0;
    let frame = 0;
    /** How far the front wheels are drawn turned, -1 to 1. */
    let steerShown = 0;

    function loop(now: number) {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(MAX_DT, (now - last) / 1000);
      last = now;
      const intent = inputs.read(dt, world.inCar, aimAt);
      world.step(dt, intent);
      for (const e of world.events) {
        if (e === 'mg') inputs.rumble(0.15, 0.4, 40);
        if (e === 'sniper') inputs.rumble(0.8, 0.5, 120);
        if (e === 'pop') inputs.rumble(0.5, 0.8, 90);
        if (e === 'bump') inputs.rumble(1, 0.6, 160);
      }

      // The camera follows you, and pulls back for scopes and speed.
      const at = world.position;
      const view = world.inCar ? VIEW.car + world.carSpeed * VIEW.carPerSpeed
        : world.scoped ? (world.weapon === 'sniper' ? VIEW.sniperScope : VIEW.mgScope) : VIEW.foot;
      const ease = 1 - Math.exp(-8 * dt);
      camera.x += (at.x - camera.x) * ease;
      camera.y += (at.y - camera.y) * ease;
      camera.view += (view - camera.view) * (1 - Math.exp(-5 * dt));

      draw();
      wrap.classList.toggle('is-touch', coarse || inputs.last === 'touch');
      wrap.classList.toggle('is-driving', world.inCar);
      buttons.scope.classList.toggle('is-on', inputs.touchScope);
      buttons.handbrake.classList.toggle('is-on', inputs.touchHeld.has('handbrake'));
      if (now - lastReadout > READOUT_MS) {
        lastReadout = now;
        drawHud();
        drawReadout(inputs, world, readout);
      }
    }
    frame = requestAnimationFrame(loop);

    function drawHud() {
      if (world.inCar) {
        status.textContent = `🚗 Driving · ${Math.round(world.carSpeed * 3.6)} km/h`;
      } else if (world.weapon === 'mg') {
        status.textContent = `🔫 Machine gun${world.scoped ? ' · scoped' : ''}`;
      } else {
        status.textContent = `🎯 Sniper rifle${world.scoped ? ' · scoped' : ''}${world.cooldown > 0 ? ' · reloading…' : ''}`;
      }
      stats.textContent = `Shots ${world.stats.shots} · Hits ${world.stats.hits} · Targets popped ${world.stats.pops}`;
      const device = inputs.last ?? (coarse ? 'touch' : 'keyboard');
      hint.textContent = HINTS[device][world.inCar ? 'car' : 'foot'];
    }

    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#1b2a16';
      ctx.fillRect(0, 0, width, height);
      const s = scale();
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.scale(s, s);
      ctx.translate(-camera.x, -camera.y);
      ctx.lineWidth = 1 / s;

      // Grass, the sandy firing range along the top, and a tarmac pad for the car.
      ctx.fillStyle = '#5c9440';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#d8c48a';
      ctx.fillRect(0, 0, FIELD.width, 9);
      ctx.fillStyle = '#4b4f55';
      ctx.beginPath();
      ctx.roundRect(36, 22, 42, 26, 6);
      ctx.fill();
      ctx.strokeStyle = '#ffffff22';
      ctx.beginPath();
      for (let x = 5; x < FIELD.width; x += 5) { ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); }
      for (let y = 5; y < FIELD.height; y += 5) { ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); }
      ctx.stroke();
      ctx.strokeStyle = '#2b4a1e';
      ctx.lineWidth = 0.6;
      ctx.strokeRect(-0.3, -0.3, FIELD.width + 0.6, FIELD.height + 0.6);

      for (const k of world.cones) {
        ctx.fillStyle = '#ff8c1a';
        ctx.beginPath();
        ctx.arc(k.x, k.y, CONE.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(k.x, k.y, CONE.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const t of world.targets) {
        if (t.down > 0) {
          ctx.strokeStyle = '#ffffff55';
          ctx.lineWidth = 0.08;
          ctx.setLineDash([0.3, 0.3]);
          ctx.beginPath();
          ctx.arc(t.x, t.y, TARGET.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          continue;
        }
        const rings = t.flash > 0 ? ['#fff', '#fff', '#fff'] : ['#e53935', '#fff', '#e53935'];
        rings.forEach((c, i) => {
          ctx.fillStyle = c;
          ctx.beginPath();
          ctx.arc(t.x, t.y, TARGET.radius * (1 - i * 0.3), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = '#0008';
        ctx.fillRect(t.x - 0.9, t.y - 1.4, 1.8, 0.2);
        ctx.fillStyle = '#7cff6b';
        ctx.fillRect(t.x - 0.9, t.y - 1.4, 1.8 * (t.hp / TARGET.hp), 0.2);
      }

      drawCar();

      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 0.12;
      ctx.beginPath();
      for (const b of world.bullets) {
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012);
      }
      ctx.stroke();
      for (const tr of world.traces) {
        ctx.strokeStyle = `rgba(255,255,255,${tr.life / 0.3})`;
        ctx.lineWidth = 0.15;
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();
      }

      if (!world.inCar) drawPlayer();
      ctx.restore();
      drawOverlay();
    }

    function drawCar() {
      const c = world.car;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      const [l, w] = [CAR.length, CAR.width];
      // Wheels, the front ones turned by how far you're steering.
      ctx.fillStyle = '#111';
      for (const [x, y, front] of [[1.3, -1, true], [1.3, 1, true], [-1.3, -1, false], [-1.3, 1, false]] as const) {
        ctx.save();
        ctx.translate(x, y);
        if (front && world.inCar) ctx.rotate(steerShown * 0.5);
        ctx.fillRect(-0.4, -0.18, 0.8, 0.36);
        ctx.restore();
      }
      ctx.fillStyle = '#d93a3a';
      ctx.beginPath();
      ctx.roundRect(-l / 2, -w / 2, l, w, 0.5);
      ctx.fill();
      ctx.fillStyle = '#9fd8ff';
      ctx.fillRect(0.3, -0.75, 0.7, 1.5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(l / 2 - 0.25, -0.8, 0.2, 0.4);
      ctx.fillRect(l / 2 - 0.25, 0.4, 0.2, 0.4);
      if (world.inCar) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(-0.3, -0.35, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Tell the player they can get in.
      const p = world.player;
      if (!world.inCar && Math.hypot(p.x - c.x, p.y - c.y) <= CAR.enterRange) {
        const device = inputs.last ?? 'keyboard';
        const key = device === 'gamepad' ? 'Y' : device === 'touch' ? '🚗' : 'E';
        ctx.save();
        ctx.translate(c.x, c.y - 2.6);
        ctx.scale(1 / scale(), 1 / scale());
        ctx.font = '800 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#000a';
        ctx.lineWidth = 4;
        ctx.strokeText(`Press ${key} to drive`, 0, 0);
        ctx.fillText(`Press ${key} to drive`, 0, 0);
        ctx.restore();
      }
    }
    function drawPlayer() {
      const p = world.player;
      const [dx, dy] = [Math.cos(p.angle), Math.sin(p.angle)];
      // The sniper's laser sight while scoped, out to whatever it would hit.
      if (world.weapon === 'sniper' && world.scoped) {
        ctx.strokeStyle = world.cooldown > 0 ? '#ff525255' : '#ff5252cc';
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.moveTo(p.x + dx, p.y + dy);
        ctx.lineTo(p.x + dx * SNIPER.range, p.y + dy * SNIPER.range);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = '#222';
      if (world.weapon === 'mg') ctx.fillRect(0.1, -0.14, 0.95, 0.28);
      else ctx.fillRect(0.1, -0.07, 1.5, 0.14);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0006';
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.arc(0, 0, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (world.scoped && world.weapon === 'mg') {
        // The machine gun's cone of wander, tighter while scoped.
        ctx.strokeStyle = '#ffffff44';
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        for (const side of [-1, 1]) {
          const a = p.angle + side * MG.scopedSpread;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(a) * MG.range, p.y + Math.sin(a) * MG.range);
        }
        ctx.stroke();
      }
    }

    /** Screen-space extras: the mouse crosshair, touch sticks and every finger. */
    function drawOverlay() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      steerShown = world.inCar ? steerOf() : 0;
      if (inputs.mouse.inside && inputs.mouse.aiming && !world.inCar) {
        const { x, y } = inputs.mouse;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.moveTo(x - 15, y); ctx.lineTo(x - 5, y);
        ctx.moveTo(x + 5, y); ctx.lineTo(x + 15, y);
        ctx.moveTo(x, y - 15); ctx.lineTo(x, y - 5);
        ctx.moveTo(x, y + 5); ctx.lineTo(x, y + 15);
        ctx.stroke();
      }
      for (const s of inputs.sticks.values()) {
        ctx.fillStyle = '#ffffff22';
        ctx.strokeStyle = '#ffffff88';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x0, s.y0, STICK_RADIUS, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (s.side === 'aim') {
          ctx.strokeStyle = '#ff525288';
          ctx.beginPath();
          ctx.arc(s.x0, s.y0, STICK_RADIUS * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        }
        const dx = s.x - s.x0;
        const dy = s.y - s.y0;
        const d = Math.hypot(dx, dy);
        const k = d > STICK_RADIUS ? STICK_RADIUS / d : 1;
        ctx.fillStyle = '#ffffffcc';
        ctx.beginPath();
        ctx.arc(s.x0 + dx * k, s.y0 + dy * k, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      let n = 1;
      for (const f of inputs.fingers.values()) {
        ctx.strokeStyle = '#7cf';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#7cf';
        ctx.fillText(String(n++), f.x, f.y - 36);
      }
    }

    /** How far the wheels look turned: whatever the car is being told this frame. */
    function steerOf() {
      const k = inputs.keys;
      const keys = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      if (keys) return keys;
      const stick = [...inputs.sticks.values()].find((s) => s.side === 'move');
      if (stick) return Math.max(-1, Math.min(1, (stick.x - stick.x0) / STICK_RADIUS));
      return inputs.padState.move[0];
    }

    return {
      update() { /* Nothing comes from the server: the whole test ground runs here. */ },
      destroy() {
        cancelAnimationFrame(frame);
        observer.disconnect();
        inputs.destroy();
        wrap.remove();
      },
    };
  },
};

/** Fills the readout panel with what every device is doing right now. */
function drawReadout(inputs: Inputs, world: World, into: HTMLElement) {
  if (into.hidden) return;
  const rows: HTMLElement[] = [];
  const row = (label: string, ...parts: (string | HTMLElement)[]) => {
    const r = document.createElement('div');
    r.className = 'it-row';
    const b = document.createElement('b');
    b.textContent = label;
    r.append(b, ...parts);
    rows.push(r);
    return r;
  };
  const chip = (text: string, on: boolean) => {
    const c = document.createElement('span');
    c.className = on ? 'it-chip is-on' : 'it-chip';
    c.textContent = text;
    return c;
  };

  row('Last used', inputs.last ?? 'nothing yet');
  row('Keys', ...(inputs.keys.size ? [...inputs.keys.values()].map((k) => chip(k, true)) : ['—']));

  const m = inputs.mouse;
  const wheel = performance.now() - m.wheelAt < 300 ? (m.wheel < 0 ? ' · wheel ↑' : ' · wheel ↓') : '';
  row('Mouse', chip('L', (m.buttons & 1) !== 0), chip('M', (m.buttons & 4) !== 0), chip('R', (m.buttons & 2) !== 0),
    m.inside ? ` ${Math.round(m.x)}, ${Math.round(m.y)}${wheel}` : ` off the screen${wheel}`);

  const fingers = [...inputs.fingers.values()];
  row('Touch', fingers.length ? fingers.map((f, i) => `#${i + 1} ${Math.round(f.x)}, ${Math.round(f.y)}`).join(' · ') : '—');

  if (!inputs.padsSupported) {
    row('Controllers', 'The browser only offers them on https or localhost');
  } else if (inputs.pads.length === 0) {
    row('Controllers', 'None yet: press a button on one to wake it up');
  }
  for (const p of inputs.pads) {
    row(`Pad ${p.index + 1}`, `${p.id.slice(0, 48)}${p.mapping === 'standard' ? '' : ' (not standard layout)'}`);
    const axes = p.axes.map((v, i) => {
      const bar = document.createElement('span');
      bar.className = 'it-axis';
      bar.title = `Axis ${i}: ${v.toFixed(2)}`;
      const fill = document.createElement('i');
      fill.style.left = `${50 + Math.min(0, v) * 50}%`;
      fill.style.width = `${Math.abs(v) * 50}%`;
      bar.append(fill);
      return bar;
    });
    row('Axes', ...axes, ` ${p.axes.map((v) => v.toFixed(2)).join(' ')}`);
    row('Buttons', ...p.buttons.map((b, i) => {
      const name = p.mapping === 'standard' ? (BUTTON_NAMES[i] ?? String(i)) : String(i);
      return chip(b.value > 0 && b.value < 1 ? `${name} ${b.value.toFixed(1)}` : name, b.pressed || b.value > 0.1);
    }));
  }

  const degrees = (a: number) => ((Math.round((a * 180) / Math.PI) % 360) + 360) % 360;
  const { x, y } = world.position;
  row('Game', world.inCar
    ? `driving at ${x.toFixed(1)}, ${y.toFixed(1)} · ${Math.round(world.carSpeed * 3.6)} km/h · facing ${degrees(world.car.angle)}°`
    : `on foot at ${x.toFixed(1)}, ${y.toFixed(1)} · facing ${degrees(world.player.angle)}°`);
  into.replaceChildren(...rows);
}
