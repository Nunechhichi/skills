# Skills

A collection of agent skills that work with any AI coding agent.

Each skill is a folder with a `SKILL.md` file, in the open [Agent Skills](https://agentskills.io) format. Agents that support skills load them automatically. Agents that don't can still follow the skill if you point them at its `SKILL.md`.

## Skills

| Skill | What it does |
|---|---|
| [create-tree](skills/create-tree/SKILL.md) | Writes a visual file tree of the project to `tree.md`. |

## Install

Replace `<owner>/<repo>` with this repository's GitHub path.

### With the `skills` CLI

```bash
npx skills add <owner>/<repo>
```

It asks which skills and which agents to install them for.

### By hand

Clone the repository and copy the skill folders you want into your agent's skills folder:

```bash
git clone https://github.com/<owner>/<repo>.git
cp -r <repo>/skills/create-tree <your-agent-skills-folder>/
```

| Agent | Project skills folder | Personal skills folder |
|---|---|---|
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| Other agents | See your agent's documentation for where it loads skills from. | |

Copy the whole folder, not just `SKILL.md`, because some skills bundle scripts.

### Agents without skill support

Tell the agent to read the skill file and follow it, for example:

> Read `skills/create-tree/SKILL.md` and follow its instructions.

## Requirements

- **create-tree:** Node.js 14 or later to run the bundled script. Without Node, the skill tells the agent how to build the tree another way.

## Adding a skill

1. Create `skills/<skill-name>/SKILL.md`. The folder name and the `name` field must match and use lowercase letters, numbers and hyphens.
2. Start `SKILL.md` with frontmatter:

   ```markdown
   ---
   name: skill-name
   description: What the skill does and when an agent should use it.
   ---
   ```

3. Put bundled scripts in `skills/<skill-name>/scripts/` and refer to them by their path inside the skill folder, never by an install location.
4. Add the skill to the table above.
