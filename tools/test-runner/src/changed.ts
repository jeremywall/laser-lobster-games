import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

/** A change to any of these can break every package, so it tests them all. `checks.yml` has the same list. */
const ROOT_SETUP = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.json'];

function git(root: string, ...args: string[]): string[] {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: 'pipe' }).split('\0').filter(Boolean);
  } catch (error) {
    throw new Error(`--changed couldn't ask git what changed:\n${(error as { stderr?: string }).stderr || String(error)}`);
  }
}

/** The package folder a file is in, from the root, or undefined for a file outside every package. */
function packageOf(root: string, file: string): string | undefined {
  for (let dir = path.posix.dirname(file); dir !== '.'; dir = path.posix.dirname(dir)) {
    if (existsSync(path.join(root, dir, 'package.json'))) return dir;
  }
  return undefined;
}

/**
 * Filters for the packages changed since the branch left `base`, and the packages that use them.
 * Unlike pnpm's own `...[base]` it counts new files git doesn't know yet, so it works before a commit.
 * 'all' means test everything; an empty list means no package changed.
 */
export function changedFilters(root: string, base: string): string[] | 'all' {
  const [from] = git(root, 'merge-base', base, 'HEAD').map((line) => line.trim());
  const files = [
    // A moved file counts in both places.
    ...git(root, 'diff', '--name-only', '--no-renames', '-z', from!),
    ...git(root, 'ls-files', '--others', '--exclude-standard', '-z'),
  ];
  if (files.some((file) => ROOT_SETUP.includes(file))) return 'all';
  const dirs = new Set(files.map((file) => packageOf(root, file)).filter((dir) => dir !== undefined));
  return [...dirs].sort().map((dir) => `...{./${dir}}`);
}
