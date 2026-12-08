#!/usr/bin/env node
/*
 * generate-tree.js — write a Markdown file tree of a project.
 *
 * Zero dependencies. Node 14+.
 *
 * Usage:
 *   node generate-tree.js [--root <dir>] [--out <file>] [--depth <n>]
 *                         [--ignore <a,b,c>] [--no-git] [--help]
 *
 * Inside a git repository, files come from `git ls-files`, so .gitignore is
 * respected. Otherwise the directory is walked and common build, dependency
 * and VCS folders are skipped.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const DEFAULT_IGNORES = [
  '.git', '.hg', '.svn',
  'node_modules', 'bower_components', 'vendor',
  'dist', 'build', 'out', 'target', 'coverage',
  '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache', '.parcel-cache',
  '__pycache__', '.pytest_cache', '.mypy_cache', '.ruff_cache', '.tox',
  '.venv', 'venv', 'env',
  '.idea', '.vscode',
  '.DS_Store', 'Thumbs.db',
];

const HELP = `Usage: node generate-tree.js [options]

Options:
  --root <dir>      Directory to map (default: current directory)
  --out <file>      Output file, relative to --root (default: tree.md)
  --depth <n>       Only show n levels deep (default: unlimited)
  --ignore <list>   Comma-separated extra names, globs or paths to skip,
                    e.g. "docs,*.log,src/generated"
  --no-git          Walk the filesystem even inside a git repository
  --help            Show this help
`;

function parseArgs(argv) {
  const opts = { root: process.cwd(), out: 'tree.md', depth: Infinity, ignore: [], git: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value === undefined) fail(`Missing value for ${arg}`);
      return value;
    };
    switch (arg) {
      case '--root': opts.root = path.resolve(next()); break;
      case '--out': opts.out = next(); break;
      case '--depth': {
        const n = Number(next());
        if (!Number.isInteger(n) || n < 1) fail('--depth must be a positive integer');
        opts.depth = n;
        break;
      }
      case '--ignore':
        opts.ignore.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
        break;
      case '--no-git': opts.git = false; break;
      case '--help': case '-h': process.stdout.write(HELP); process.exit(0); break;
      default: fail(`Unknown option: ${arg}\n\n${HELP}`);
    }
  }
  return opts;
}

function fail(message) {
  process.stderr.write(`create-tree: ${message}\n`);
  process.exit(1);
}

function globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  return new RegExp('^' + escaped.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
}

// A pattern without "/" matches any path segment (name or glob).
// A pattern with "/" matches a path prefix relative to the root.
function makeIgnoreMatcher(patterns) {
  const segmentPatterns = [];
  const pathPrefixes = [];
  for (const p of patterns) {
    const clean = p.replace(/^\.\//, '').replace(/\/+$/, '');
    if (!clean) continue;
    if (clean.includes('/')) pathPrefixes.push(clean);
    else segmentPatterns.push(globToRegExp(clean));
  }
  return (relPath) => {
    if (pathPrefixes.some((pre) => relPath === pre || relPath.startsWith(pre + '/'))) return true;
    return relPath.split('/').some((seg) => segmentPatterns.some((re) => re.test(seg)));
  };
}

function listWithGit(root) {
  try {
    const inside = execFileSync('git', ['rev-parse', '--is-inside-work-tree'], {
      cwd: root, stdio: ['ignore', 'pipe', 'ignore'],
    }).toString().trim();
    if (inside !== 'true') return null;
    const raw = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], {
      cwd: root, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 512 * 1024 * 1024,
    }).toString();
    return raw
      .split('\0')
      .filter(Boolean)
      // Skip tracked files that were deleted from the working tree.
      .filter((rel) => fs.existsSync(path.join(root, rel)));
  } catch (_) {
    return null; // git missing or not a repository
  }
}

function listWithWalk(root, isIgnored) {
  const files = [];
  const emptyDirs = [];
  const walk = (absDir, relDir) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch (_) {
      return; // unreadable directory
    }
    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (isIgnored(rel)) continue;
      if (entry.isDirectory()) walk(path.join(absDir, entry.name), rel);
      else files.push(rel); // files and symlinks (symlinks are not followed)
    }
    // Show truly empty folders, but not folders emptied by ignore rules.
    if (entries.length === 0 && relDir) emptyDirs.push(relDir);
  };
  walk(root, '');
  return { files, emptyDirs };
}

function buildTree(files, emptyDirs) {
  const root = { dirs: new Map(), files: [] };
  const getDir = (parts) => {
    let node = root;
    for (const part of parts) {
      if (!node.dirs.has(part)) node.dirs.set(part, { dirs: new Map(), files: [] });
      node = node.dirs.get(part);
    }
    return node;
  };
  for (const rel of files) {
    const parts = rel.split('/');
    getDir(parts.slice(0, -1)).files.push(parts[parts.length - 1]);
  }
  for (const rel of emptyDirs) getDir(rel.split('/'));
  return root;
}

function countTree(node) {
  let dirs = 0;
  let files = node.files.length;
  for (const child of node.dirs.values()) {
    const c = countTree(child);
    dirs += 1 + c.dirs;
    files += c.files;
  }
  return { dirs, files };
}

const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

function renderTree(node, maxDepth) {
  const lines = [];
  const render = (dir, prefix, depth) => {
    const children = [
      ...[...dir.dirs.keys()].sort(byName).map((name) => ({ name, dir: dir.dirs.get(name) })),
      ...dir.files.slice().sort(byName).map((name) => ({ name })),
    ];
    children.forEach((child, i) => {
      const last = i === children.length - 1;
      const branch = last ? '└── ' : '├── ';
      if (child.dir) {
        const hasChildren = child.dir.dirs.size > 0 || child.dir.files.length > 0;
        const truncated = depth >= maxDepth && hasChildren;
        lines.push(`${prefix}${branch}${child.name}/${truncated ? ' …' : ''}`);
        if (!truncated) render(child.dir, prefix + (last ? '    ' : '│   '), depth + 1);
      } else {
        lines.push(`${prefix}${branch}${child.name}`);
      }
    });
  };
  render(node, '', 1);
  return lines;
}

function plural(n, singular, pluralForm) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(opts.root) || !fs.statSync(opts.root).isDirectory()) {
    fail(`Not a directory: ${opts.root}`);
  }

  const outAbs = path.resolve(opts.root, opts.out);
  const outRel = path.relative(opts.root, outAbs).split(path.sep).join('/');

  const userIgnored = makeIgnoreMatcher(opts.ignore);
  const alwaysIgnored = makeIgnoreMatcher(['.git']);

  let source = 'filesystem';
  let files = null;
  let emptyDirs = [];
  if (opts.git) {
    files = listWithGit(opts.root);
    if (files) source = 'git';
  }
  if (!files) {
    const defaults = makeIgnoreMatcher(DEFAULT_IGNORES);
    ({ files, emptyDirs } = listWithWalk(opts.root, (rel) => defaults(rel) || userIgnored(rel)));
  }

  files = files.filter((rel) => rel !== outRel && !alwaysIgnored(rel) && !userIgnored(rel));

  const tree = buildTree(files, emptyDirs);
  const { dirs, files: fileCount } = countTree(tree);
  const rootName = path.basename(opts.root) || opts.root;

  const summary = `${plural(dirs, 'directory', 'directories')}, ${plural(fileCount, 'file', 'files')}`;
  const notes = [
    source === 'git'
      ? 'Files listed with `git ls-files`, so `.gitignore` rules apply.'
      : 'Files listed from the filesystem; dependency, build and VCS folders are skipped.',
  ];
  if (opts.depth !== Infinity) notes.push(`Shown ${opts.depth} level(s) deep; \`…\` marks folders with hidden contents.`);
  if (opts.ignore.length) notes.push(`Also skipped: ${opts.ignore.map((p) => `\`${p}\``).join(', ')}.`);

  const markdown = [
    '# File Tree',
    '',
    `${summary}. ${notes.join(' ')}`,
    '',
    '```text',
    `${rootName}/`,
    ...renderTree(tree, opts.depth),
    '```',
    '',
  ].join('\n');

  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  fs.writeFileSync(outAbs, markdown);

  const shownOut = outRel.startsWith('../') || path.isAbsolute(outRel) ? outAbs : outRel;
  process.stdout.write(`Wrote ${shownOut}: ${summary} (source: ${source})\n`);
}

main();
