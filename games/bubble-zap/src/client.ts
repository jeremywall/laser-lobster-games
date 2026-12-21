import type { ClientGame } from '@lobster/game-sdk';
import { cuesFor } from './cues.ts';
import { createSounds } from './sounds.ts';
import type { Action, State } from './types.ts';
import './style.css';

function el(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  parent.append(node);
  return node;
}

export const game: ClientGame<State, Action> = {
  mount({ root, me, players, send, audio, voice }) {
    const play = createSounds(audio());
    const wrap = el('bz', root);
    const top = el('bz-top', wrap);
    const scoreList = el('bz-scores', top);
    const clock = el('bz-clock', top);
    const board = el('bz-board', wrap);
    const banner = el('bz-banner', board);
    banner.setAttribute('role', 'status');

    const colorOf = new Map(players.map((p) => [p.id, p.color]));
    const chips = new Map(players.map((p) => {
      const chip = el('bz-chip', scoreList);
      chip.style.setProperty('--player', p.color);
      if (p.id === me) chip.classList.add('is-me');
      el('bz-chip-name', chip, 'span').textContent = p.id === me ? 'You' : p.name;
      const score = el('bz-chip-score', chip, 'span');
      // Voice chat (beta): a 🗣️ on the chip while they talk.
      const talk = el('bz-chip-talk', chip, 'span');
      talk.textContent = '🗣️';
      talk.setAttribute('role', 'img');
      talk.setAttribute('aria-label', 'Talking');
      talk.hidden = true;
      return [p.id, { chip, score, talk }] as const;
    }));
    const stopTalking = voice.onSpeaking((speaking) => {
      for (const [id, { talk }] of chips) talk.hidden = !speaking.has(id);
    });

    const bubbleNodes = new Map<number, HTMLElement>();
    let latest: State | null = null;
    let phase: State['phase'] = 'ready';
    let lastSecond = 0;
    let endsAt = 0;

    function setBanner(text: string) {
      if (banner.textContent !== text) banner.textContent = text;
      banner.hidden = text === '';
    }
    function tick() {
      const seconds = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
      clock.textContent = phase === 'zapping' ? `${seconds}s` : '';
      clock.classList.toggle('is-low', phase === 'zapping' && seconds <= 5);
      // Count down to the start, and through the last few seconds.
      if (seconds !== lastSecond && seconds >= 1) {
        if (phase === 'ready' || (phase === 'zapping' && seconds <= 5)) play('tick');
      }
      lastSecond = seconds;
      if (phase === 'ready') setBanner(seconds > 0 ? `Claws ready… ${seconds}` : 'Zap!');
    }
    const timer = setInterval(tick, 100);

    function addBubble(b: State['bubbles'][number]) {
      const node = el(`bz-bubble${b.gold ? ' is-gold' : ''}`, board, 'button');
      node.setAttribute('aria-label', b.gold ? 'Gold bubble' : 'Bubble');
      node.style.left = `${b.x}%`;
      node.style.top = `${b.y}%`;
      const zap = () => send({ zap: b.id });
      // pointerdown is quicker than click; click still covers the keyboard.
      node.addEventListener('pointerdown', zap);
      node.addEventListener('click', (e) => { if (e.detail === 0) zap(); });
      bubbleNodes.set(b.id, node);
    }

    function removeBubble(id: number, node: HTMLElement, zap: State['lastZap']) {
      bubbleNodes.delete(id);
      if (zap?.bubbleId !== id) return node.remove();
      node.style.setProperty('--player', colorOf.get(zap.playerId) ?? '#fff');
      node.classList.add('is-zapped');
      node.setAttribute('disabled', '');
      setTimeout(() => node.remove(), 260);
    }

    return {
      update(state) {
        if (latest) cuesFor(latest, state, me).forEach(play);
        latest = state;
        phase = state.phase;
        endsAt = performance.now() + state.msLeft;

        const alive = new Set(state.bubbles.map((b) => b.id));
        for (const [id, node] of bubbleNodes) if (!alive.has(id)) removeBubble(id, node, state.lastZap);
        for (const b of state.bubbles) if (!bubbleNodes.has(b.id)) addBubble(b);

        const best = Math.max(0, ...Object.values(state.scores));
        for (const [id, { chip, score }] of chips) {
          const points = state.scores[id];
          chip.classList.toggle('is-gone', points === undefined);
          chip.classList.toggle('is-best', best > 0 && points === best);
          score.textContent = String(points ?? '–');
        }

        if (phase === 'zapping') setBanner('');
        if (phase === 'done') {
          const won = players.filter((p) => best > 0 && state.scores[p.id] === best);
          if (won.length === 0) setBanner('No bubbles zapped!');
          else if (won.length > 1) setBanner(`Tie! ${won.map((p) => p.name).join(' & ')}`);
          else setBanner(won[0]!.id === me ? 'You win!' : `${won[0]!.name} wins!`);
        }
        tick();
      },
      destroy() {
        clearInterval(timer);
        stopTalking();
        wrap.remove();
      },
    };
  },
};
