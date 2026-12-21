import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ServerGame } from '@lobster/game-sdk';
import type { BuildStamp, VersionInfo } from '@lobster/protocol';
import root from '../../../package.json' with { type: 'json' };

/** Written beside the built website by apps/web/vite.config.ts. */
export const BUILD_FILE = 'build.json';

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);

/**
 * The build stamp the website was built with, so the server reports the same build. Without a
 * built website (in development) the build is 'dev'.
 */
export function readBuildStamp(webDist: string, env: NodeJS.ProcessEnv = process.env): BuildStamp {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(readFileSync(join(webDist, BUILD_FILE), 'utf8'));
    if (parsed && typeof parsed === 'object') saved = parsed as Record<string, unknown>;
  } catch { /* No built website, so this is development. */ }
  return {
    version: root.version,
    build: text(saved.build) ?? 'dev',
    builtAt: text(saved.builtAt),
    environment: text(saved.environment) ?? text(env.RAILWAY_ENVIRONMENT_NAME),
  };
}

/**
 * What /version says. `turn` is only whether a TURN key is set, never the key; `voice` is whether
 * voice chat is on (VOICE isn't 0).
 */
export function versionInfo(
  stamp: BuildStamp, games: readonly ServerGame[], testTools = false, turn = false, voice = true,
): VersionInfo {
  return { ...stamp, games: Object.fromEntries(games.map((g) => [g.manifest.id, g.manifest.version])), testTools, turn, voice };
}
