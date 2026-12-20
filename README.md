# globalization-skills

Agent skills for localizing software projects. Each skill is a self-contained set of instructions that an AI coding agent can follow to set up or modify i18n in a target project.

The repo follows the [Agent Skills](https://github.com/vercel-labs/skills) open standard, so every skill is a flat top-level directory under `skills/` and installable via the standard tooling.

## Installation

### `npx skills` (recommended)

Install via the standard [`npx skills`](https://github.com/vercel-labs/skills) CLI:

```bash
# Install a single skill into the current project
npx skills add globalize-now/globalize-skills --skill globalize-guide -a claude-code

# Install all skills
npx skills add globalize-now/globalize-skills -a claude-code
```

### Manual install

Copy a skill directly into your project:

```bash
cp -r skills/globalize-guide /path/to/your/project/.claude/skills/globalize-guide
```

The skill will be available next time you start a Claude Code conversation.

### Lovable

`lovable-i18n` targets the [Lovable](https://lovable.dev) platform agent rather than Claude Code. Lovable imports a skill reliably only from a repository root, so import it from [globalize-now/lovable-i18n](https://github.com/globalize-now/lovable-i18n). The copy under this repo's `skills/lovable-i18n` is canonical: edit it here, and every merge to `main` that changes its `SKILL.md` is mirrored automatically to that repo's root (`.github/workflows/mirror-lovable-i18n.yml`). `globalize-now/lovable-i18n` takes no direct edits — the mirror overwrites its `SKILL.md` every time.

## Available skills

| Skill | Description |
|---|---|
| `globalize-guide` | Orchestrates the full i18n journey for a project: detect stack, recommend a library, install + configure, wrap existing strings, and connect Globalize.now for translation (on by default — account sign-in runs upfront, a Workflow for the GitHub or GitLab repo and its first translation at the end). Drives the work through subagents with shared progress tracking. |
| `globalize-now-account-setup` | Install the Globalize CLI and authenticate (account sign-in), before setting up a Workflow. |
| `globalize-now-project-setup` | Set up a Globalize Workflow for a GitHub or `gitlab.com` repository (preview, confirm, publish) and, driven by `globalize-guide`, start its first translation as a pull (merge) request. A repository a deprecated Project already translates stops with a pointer to move it to a Workflow. Assumes the CLI is installed and authenticated. |
| `globalize-now-cli-use` | Set up a Workflow for a GitHub or `gitlab.com` repository and start its translation, then manage Workflows, runs, glossaries, style guides, translation memories, team members and API keys. Projects are deprecated and not covered. |
| `globalize-visual-context` | Draft or update the repository's Image map (`docs/visual-context.yml`) from screenshots, mockups and character art the developer already has, so Globalize's AI translation and reviewers see where each string appears. Offered at the end of setup; run it again whenever screens change. |
| `css-i18n` | Audit and convert CSS to logical properties for RTL/bidirectional layout support. Library-agnostic — works with Tailwind, CSS Modules, vanilla CSS, CSS-in-JS. |
| `lovable-i18n` | Single-file i18n skill for the [Lovable](https://lovable.dev) agent (not Claude Code): Lingui + PO setup for both Lovable stacks (Vite SPA and TanStack Start), string wrapping, coding rules in `AGENTS.md`, a GitHub Actions extraction workflow, and Globalize.now connect. Experimental. This copy is canonical, mirrored automatically to [globalize-now/lovable-i18n](https://github.com/globalize-now/lovable-i18n) for import, which takes no direct edits (see the Lovable install note above). |

### MCP flavour (served by the hosted MCP)

The hosted Globalize MCP serves a second set of skills over the Skills over MCP extension, so a client that supports it gets them with nothing to install: `globalize-mcp-guide` (the same journey, connected through MCP instead of the CLI), its per-stack reference packs `globalize-mcp-stack-*`, `globalize-mcp-project-setup` (Workflow setup on MCP tools), `globalize-mcp-visual-context` (the Image map skill), and `css-i18n`. They are marked internal, so `npx skills add` doesn't list them. Most of their files are generated from `globalize-guide` — see [`mcp-flavour/README.md`](./mcp-flavour/README.md).

## MCP server

The skills handle the i18n work inside your codebase. The **Globalize MCP server** is the other half: it connects your agent to the Globalize platform API to create translation projects, add languages, manage glossaries and style guides, connect repositories, and track translation jobs.

### Hosted (recommended)

The production MCP server is built into the Globalize app as a remote Streamable HTTP endpoint — nothing to install:

```
https://api.globalize.now/mcp
```

Authenticate with OAuth (your MCP client will prompt) or an API key from the [dashboard](https://app.globalize.now). Published on the official MCP registry as `io.github.globalize-now/globalize`. Works with Claude Code (`claude mcp add --transport http globalize https://api.globalize.now/mcp`), Claude custom connectors, Cursor, and any other MCP client.

### Local package (this repo)

[`mcp-server/`](./mcp-server) contains the open-source TypeScript implementation, `@globalize-now/mcp-server`, which talks to the same Globalize API over stdio. See its [README](./mcp-server/README.md) for installation and configuration. The hosted endpoint is the maintained production path.

## Repository conventions

Each skill lives at `skills/<skill-name>/` and contains:

- `SKILL.md` — main skill file with `name` + `description` frontmatter (required)
- `metadata.json` — skill metadata (optional, used by `npx skills` ecosystem)
- `references/` — supporting guides loaded by the skill (optional; internal nesting is fine)
- `scripts/` — helper scripts (optional)

Skill name = directory name = `name:` field, all lowercase-with-hyphens.

See `CLAUDE.md` for the full convention guide.
