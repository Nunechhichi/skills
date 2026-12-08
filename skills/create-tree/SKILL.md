---
name: create-tree
description: Generate a visual file tree of the current project and save it to tree.md in the project root. Use when the user asks for a file tree, directory tree, folder structure, project map or codebase overview, or asks to create or update tree.md.
---

# Create Tree

Write a Markdown file tree of the project to `tree.md` in the project root.

## Steps

1. **Find the project root.** Use the root of the git repository if there is one (`git rev-parse --show-toplevel`); otherwise use the current working directory. If the user named a different folder, use that.

2. **Run the bundled script.** It lives at `scripts/generate-tree.js` inside this skill's folder (the folder that contains this `SKILL.md`). Use the absolute path, because the skill may be installed anywhere:

   ```bash
   node <this-skill-folder>/scripts/generate-tree.js --root <project-root>
   ```

   Pass options only when the user asks for them:

   | Option | Use when the user wants |
   |---|---|
   | `--out <file>` | A different output file than `tree.md` (relative to the root) |
   | `--depth <n>` | Only the top `n` levels |
   | `--ignore <a,b,c>` | Extra names, globs or paths left out, e.g. `docs,*.log,src/generated` |
   | `--no-git` | Files ignored by `.gitignore` included too |

   Inside a git repository the script lists files with `git ls-files`, so `.gitignore` is respected. Outside one it walks the folder and skips dependency, build and VCS folders such as `node_modules`, `dist` and `.git`. It overwrites any existing `tree.md`.

3. **Report back.** The script prints one line, for example `Wrote tree.md: 12 directories, 48 files (source: git)`. Tell the user the file was written and pass on those counts. Do not paste the whole tree into the reply unless the user asks.

## If the script cannot run

If `node` is not installed or the script fails, build the same file yourself:

1. List the files with the first of these that works:
   - `git ls-files --cached --others --exclude-standard` (in a git repository)
   - `tree -a -I '.git|node_modules|dist|build|.next|__pycache__|.venv' --noreport`
   - Your own file-listing tools, skipping the folders above.
2. Write `tree.md` in this format, with folders before files and each group sorted by name:

   ````markdown
   # File Tree

   3 directories, 5 files.

   ```text
   project-name/
   ├── src/
   │   ├── components/
   │   │   └── Button.tsx
   │   └── index.ts
   ├── package.json
   └── README.md
   ```
   ````

3. Report the counts to the user and say that you built the tree without the script, and why.
