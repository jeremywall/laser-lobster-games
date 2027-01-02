import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** A change to any of these can break every package, so it tests them all. */
const ROOT_SETUP = ['pnpm-workspace.yaml', 'tsconfig.json'];

function git(root: string, ...args: string[]): string[] {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: 'pipe' }).split('\0').filter(Boolean);
  } catch (error) {
    throw new Error(`--changed couldn't ask git what changed:\n${(error as { stderr?: string }).stderr || String(error)}`);
  }
}

/** The root package.json without its version, which no test depends on. */
function withoutVersion(text: string): string {
  const { version: _, ...rest } = JSON.parse(text) as Record<string, unknown>;
  return JSON.stringify(rest);
}

/**
 * The lockfile in two parts: what each package asks for, by its folder, and everything else, such as the
 * versions installed and what the root folder asks for.
 */
function readLock(text: string): { packages: Map<string, string>; rest: string } {
  const packages = new Map<string, string>();
  let rest = '';
  let section = '';
  let folder = '';
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) [section, folder] = [line, ''];
    else if (section === 'importers:' && /^ {2}\S/.test(line)) folder = line.trim().replace(/:.*$/, '').replace(/^'(.*)'$/, '$1');
    if (folder && folder !== '.') packages.set(folder, `${packages.get(folder) ?? ''}${line.trimEnd()}\n`);
    else rest += `${line}\n`;
  }
  return { packages, rest };
}

/**
 * What a change to the root package.json or the lockfile touches: 'all', or the folders of some packages.
 * A new site version touches nothing, and a new game only itself, so neither tests every game.
 */
function rootChange(root: string, from: string, file: 'package.json' | 'pnpm-lock.yaml'): string[] | 'all' {
  if (!existsSync(path.join(root, file)) || !git(root, 'ls-tree', '--name-only', '-z', from, file).length) return 'all';
  const before = git(root, 'show', `${from}:${file}`).join('');
  const after = readFileSync(path.join(root, file), 'utf8');
  if (file === 'package.json') return withoutVersion(before) === withoutVersion(after) ? [] : 'all';
  const [was, is] = [readLock(before), readLock(after)];
  if (was.rest !== is.rest) return 'all';
  return [...is.packages].filter(([folder, asks]) => was.packages.get(folder)?.trim() !== asks.trim()).map(([folder]) => folder);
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
 * 'all' means test everything; an empty list means no package changed. Claude uses it, and so does `checks.yml`.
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
  for (const file of ['package.json', 'pnpm-lock.yaml'] as const) {
    if (!files.includes(file)) continue;
    const touched = rootChange(root, from!, file);
    if (touched === 'all') return 'all';
    for (const dir of touched) if (existsSync(path.join(root, dir, 'package.json'))) dirs.add(dir);
  }
  return [...dirs].sort().map((dir) => `...{./${dir}}`);
}
