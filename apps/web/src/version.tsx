import type { BuildStamp } from '@lobster/protocol';

/** Filled in by apps/web/vite.config.ts when the site is built or served. */
declare const __BUILD_STAMP__: BuildStamp;

export const stamp: BuildStamp = __BUILD_STAMP__;

/** Any named environment that isn't prod, such as beta, gets a badge so nobody mistakes it for the real site. */
const badge =
  stamp.environment && !['prod', 'production'].includes(stamp.environment.toLowerCase())
    ? stamp.environment.toUpperCase()
    : null;

/** Like "v1.2.0 · build 305f23b · beta", or "v1.2.0 · dev" for a local build. */
export function buildLine({ version, build, environment }: BuildStamp): string {
  return [`v${version}`, build === 'dev' ? 'dev' : `build ${build}`, environment].filter(Boolean).join(' · ');
}

export function EnvironmentBadge() {
  return badge && <span className="env-badge" title={`This is the ${stamp.environment} site, not the real one`}>{badge}</span>;
}

/** The small, quiet line at the bottom of the home and lobby pages. */
export function BuildFooter() {
  const built = stamp.builtAt && new Date(stamp.builtAt);
  return (
    <p className="build-line" title={built ? `Built ${built.toLocaleString()}` : undefined}>
      {buildLine(stamp)}
    </p>
  );
}
