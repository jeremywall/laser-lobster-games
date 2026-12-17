const log = document.getElementById('log')!;
window.addEventListener('error', (e) => { log.textContent += 'ERR ' + e.message + '\n'; });
import('../src/client.ts').then(({ game }) => {
  const mode = new URLSearchParams(location.search).get('mode');
  const g = game.mount({ root: document.getElementById('root')!, me: 'a', players: [{ id: 'a', name: 'A', color: '#4fc3f7' }], send() {}, audio: () => ({}) } as never);
  // Drive the camera with fake keys for the smoke shots.
  if (mode === 'third') setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v' })), 100);
  if (mode === 'scope') {
    setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', key: '2' })); }, 100);
    setTimeout(() => { document.querySelector('canvas')!.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', buttons: 2, button: 2, bubbles: true })); }, 400);
  }
  if (mode === 'car') {
    setTimeout(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', key: 'v' })), 50);
  }
  log.textContent += 'mounted\n';
  (window as never as { g: unknown }).g = g;
}).catch((e) => { log.textContent += 'ERR ' + e + '\n'; });
