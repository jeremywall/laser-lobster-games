import { execFile } from 'node:child_process';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** A package and its test files, as full paths. */
export interface Package {
  /** Its folder's name, such as "bonk-golf". */
  name: string;
  dir: string;
  files: string[];
}

export const isWorkspace = (dir: string): boolean => existsSync(path.join(dir, 'pnpm-workspace.yaml'));

/** Asks pnpm which packages the filters choose (every package, with none), so they mean the same as in `pnpm -r`. */
function listFolders(root: string, filters: string[]): Promise<string[]> {
  const args = ['ls', '-r', '--depth', '-1', '--json', ...filters.flatMap((f) => ['--filter', f])];
  // The pnpm that started this, which is a script in some installs and a program in others.
  const pnpm = process.env.npm_execpath ?? 'pnpm';
  const [command, first] = /\.[cm]?js$/.test(pnpm) ? [process.execPath, [pnpm]] : [pnpm, []];
  return new Promise((resolve, reject) => {
    execFile(command, [...first, ...args], { cwd: root, maxBuffer: 1 << 26 }, (error, stdout, stderr) => {
      if (error) return reject(new Error(`pnpm couldn't list the packages:\n${stderr || stdout || error.message}`));
      // With nothing to list, pnpm prints a sentence or nothing at all.
      const start = stdout.indexOf('[');
      const found = start < 0 ? [] : JSON.parse(stdout.slice(start)) as { path: string }[];
      resolve(found.map((p) => p.path));
    });
  });
}

function readPackage(dir: string): Package | undefined {
  const { scripts } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as { scripts?: Record<string, string> };
  if (!scripts?.test) return undefined;
  const files = globSync('test/*.test.ts', { cwd: dir }).sort().map((f) => path.join(dir, f));
  return { name: path.basename(dir), dir, files };
}

/**
 * The packages to test. Run from the root of the workspace that's every package, or the ones the
 * filters choose. Run from a package's own folder it's just that package.
 */
export async function findPackages(cwd: string, filters: string[]): Promise<Package[]> {
  if (!isWorkspace(cwd)) {
    if (filters.length) throw new Error('--filter only works from the root folder.');
    const own = readPackage(cwd);
    return own ? [own] : [];
  }
  const folders = await listFolders(cwd, filters);
  return folders
    // The root's own test command is this one.
    .filter((dir) => path.resolve(dir) !== path.resolve(cwd))
    .map(readPackage)
    .filter((p) => p !== undefined)
    // The ones with the most files take longest, so starting with them keeps every core busy to the end.
    .sort((a, b) => b.files.length - a.files.length || a.name.localeCompare(b.name));
}
