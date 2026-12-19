import { useState } from 'react';
import type { FormEvent } from 'react';
import { cleanCode, cleanName, COLORS, MAX_NAME_LENGTH } from '@lobster/protocol';
import { Lobster } from './Lobster.tsx';
import { enterLobby } from './connection.ts';
import { BuildFooter, EnvironmentBadge } from './version.tsx';

const COLOR_NAMES = ['Red', 'Orange', 'Pink', 'Purple', 'Blue', 'Green', 'White', 'Brown'];
const PROFILE_KEY = 'laser-lobster-profile';

function loadProfile(): { name: string; color: string } {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '{}');
    return {
      name: typeof saved.name === 'string' ? saved.name : '',
      color: COLORS.find((c) => c === saved.color) ?? COLORS[0],
    };
  } catch {
    return { name: '', color: COLORS[0] };
  }
}

export function Home({ busy }: { busy: boolean }) {
  const [{ name, color }, setProfile] = useState(loadProfile);
  // Invite links look like laserlobster.com/#TACO-4827.
  const [code, setCode] = useState(() => cleanCode(location.hash) ?? '');
  const [problem, setProblem] = useState<{ field: 'name' | 'code'; text: string } | null>(null);

  function enter(event: FormEvent, how: 'create' | 'join') {
    event.preventDefault();
    const nickname = cleanName(name);
    if (!nickname) {
      setProblem({ field: 'name', text: 'Pick a nickname first.' });
      document.getElementById('name')?.focus();
      return;
    }
    const tidyCode = cleanCode(code);
    if (how === 'join' && !tidyCode) {
      setProblem({ field: 'code', text: 'A code looks like TACO-4827.' });
      document.getElementById('code')?.focus();
      return;
    }
    setProblem(null);
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: nickname, color }));
    } catch { /* Storage is blocked; they'll just type it again next time. */ }
    if (location.hash) history.replaceState(null, '', location.pathname);
    if (how === 'join') enterLobby({ type: 'join', code: tidyCode!, name: nickname, color });
    else enterLobby({ type: 'create', name: nickname, color });
  }

  return (
    <main className="home">
      <header className="hero">
        <EnvironmentBadge />
        <h1><span>Laser</span> <span>Lobster</span> <small>Games</small></h1>
        <Lobster color={color} lasers />
      </header>

      <div className="home-forms">
        <section aria-labelledby="you-title">
          <h2 id="you-title">Your lobster</h2>
          <label htmlFor="name">Nickname</label>
          <input
            id="name" value={name} maxLength={MAX_NAME_LENGTH} autoComplete="off" spellCheck={false}
            aria-describedby="name-hint" aria-invalid={problem?.field === 'name'}
            onChange={(e) => setProfile({ name: e.target.value, color })}
          />
          <p id="name-hint" className={problem?.field === 'name' ? 'hint is-problem' : 'hint'}>
            {problem?.field === 'name' ? problem.text : 'Make one up! Don’t use your real full name.'}
          </p>
          <fieldset className="colors">
            <legend>Color</legend>
            {COLORS.map((c, i) => (
              <label key={c} style={{ background: c }} title={COLOR_NAMES[i]}>
                <input
                  type="radio" name="color" aria-label={COLOR_NAMES[i]} checked={c === color}
                  onChange={() => setProfile({ name, color: c })}
                />
              </label>
            ))}
          </fieldset>
        </section>

        <form onSubmit={(e) => enter(e, 'join')} aria-labelledby="join-title">
          <h2 id="join-title">Join a friend’s lobby</h2>
          <label htmlFor="code">Lobby code</label>
          <div className="join-row">
            <input
              id="code" className="code-input" value={code} placeholder="TACO-4827" maxLength={14}
              autoComplete="off" autoCapitalize="characters" spellCheck={false}
              aria-describedby="code-hint" aria-invalid={problem?.field === 'code'}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
            <button className="button is-main" disabled={busy} data-pad-default={code.trim() ? '' : undefined}>Join</button>
          </div>
          <p id="code-hint" className={problem?.field === 'code' ? 'hint is-problem' : 'hint'}>
            {problem?.field === 'code' ? problem.text : 'Ask your friend for it.'}
          </p>
        </form>

        <form onSubmit={(e) => enter(e, 'create')} aria-labelledby="make-title">
          <h2 id="make-title">Or make your own</h2>
          <button className="button is-wide" disabled={busy} data-pad-default="">Make a new lobby</button>
          <p className="hint">Only friends with your code can get in.</p>
        </form>
      </div>

      <footer className="home-footer"><BuildFooter /></footer>
    </main>
  );
}
