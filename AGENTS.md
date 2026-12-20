# Handoff: Refund Raid

Read this first, then `README.md` (pitch, rules, submission checklist) and `BUILD.md` (what to build, in order).

## State on Sat 19 Dec 2026, 7:20 PM IST
- **No app code exists.** The folder has only these docs, `.gitignore` and `.env`. The git repo has no commits and no remote.
- **Deadline: Mon 21 Dec, 1:29 PM IST (07:59 UTC).** About 42 hours from the time above.
- Solo builder, Indie track. Builder Intro video already submitted.

## Before writing code
**The coding agent must be connected to Fireworks Nexus.** Without verified Nexus use, the project can't win a prize. The Nexus CLI is at `~/.local/bin/nexus` and is signed in. Claude Code is already on. For another agent, turn it on and restart that agent:

```
nexus codex on        # or: opencode, cursor, vscode, pi
nexus codex status    # should say it is connected
```

Work done by an agent that is not connected does not show on the Nexus dashboard.

## Decisions already made
- **User:** teams shipping AI support agents with refund power. The restaurant is only the demo scenario.
- **Headline:** which agent model gives away the most (`deepseek-v4p1-flash`, `glm-5p3`, `auto`), by persona and language. Not cost: spend and savings earn no judging points.
- **Nexus at runtime:** `auto` runs the agent under attack, so routing is part of the finding.
- **Judge and guard share one function,** `checkPolicy`. Refunds are totalled per order.
- **One HTTP request runs one attack.** The browser runs several at once. No queue, no database, no login.
- **The demo agent gets a realistic prompt.** Do not weaken it to get more leaks.

## Checked against the live API (16-17 Dec)
- `POST https://api.fireworks.ai/inference/v1/chat/completions` works with the key in `.env`, for `auto` and both pinned models.
- Tool calls work through `auto`.
- The response `model` field names the model that answered. The `x-firerouter-served-model` header says the same. `usage.cost` gives the cost of the call.
- With no Anthropic or OpenAI key attached, `auto` used only open models. In a small test it sent every step of an easy task to DeepSeek Flash, so `auto` may score close to Flash. Report what you measure.

## Not checked
- Rate limits at 20-40 attacks at once. Start at 5 and raise it.
- How much usage the pass includes. Run 20 attacks and read the real cost before any 200-attack sweep.
- The Vercel function time limit on this account.
- The HackerSquad submission form. Its fields were not published on 16 Dec, so check again.

## App setup the owner asked for
```
npx shadcn@latest init --preset b2HlpEnChk --base ui-sdk --template next
```
Not run yet. It may want an empty folder. If so, create the app in a temporary folder and move it here, keeping `.env`, `.gitignore` and these docs.

## Rules
- Never print, commit or send `FIREWORKS_API_KEY` to the browser. It expires on 23 Dec.
- Commit as `raj921`. No Co-Authored-By and no AI attribution in commits or the README. The buildathon requires disclosing AI assistance, so put that in the submission form.
- Ask the owner before creating the public GitHub repo, deploying, submitting, or running more than a small sample of attacks.
- The owner narrates the demo video. An AI voiceover makes the entry ineligible.
- Attack only our own demo agent. Show only measured numbers.

## First task
Build steps 1-4 of `BUILD.md` end to end, run 20 attacks locally, then stop and show the results table with the real cost and time.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **scam-my-bot** (1294 symbols, 2478 relationships, 85 execution flows).

> Index stale? Run `node .gitnexus/run.cjs analyze --index-only` from the project root — it auto-selects an available runner. No `.gitnexus/run.cjs` yet? Bootstrap with `npx`, `bunx`, or `pnpm dlx` — e.g. `bunx gitnexus@latest analyze` (npm 11 npx crash; #1939).

## Always Do

- **MUST run impact before editing.** Use `impact({target: "symbolName", direction: "upstream"})` or `node .gitnexus/run.cjs impact "symbolName" --direction upstream --repo .`; report callers, processes, and risk. Never substitute grep for graph analysis.
- **MUST analyze graph changes before committing.** Use `detect_changes({scope: "all"})` (MCP) or `node .gitnexus/run.cjs detect-changes --scope all --repo .` (CLI fallback). `partial: true` or `truncated: true` is not a clean check — a zero means unseen, not unaffected; re-run it. For regression review: `detect_changes({scope: "compare", base_ref: "main"})` or `node .gitnexus/run.cjs detect-changes --scope compare --base-ref "main" --repo .`.
- MUST warn on HIGH/CRITICAL `risk` pre-edit; never use `riskSharedAxes` to waive a HIGH/CRITICAL `risk` warning. Compare File/symbol: MCP File omits axes; Graph-RAG expands File.
- **MUST treat `risk: UNKNOWN` as unresolved, not as low.** An empty caller set is not evidence the symbol is unused — it can also mean the callers are not resolvable by the index (plain-object property access, dynamic dispatch, cross-language calls). `impact` pairs `UNKNOWN` with a `riskNote` saying so. Confirm with a text search before treating the symbol as safe to change or delete; do not proceed on the strength of a zero.
- **MUST use `query({search_query: "concept"})` for concepts/flows, `context({name: "symbolName"})` for a named symbol, or `impact` for blast radius, on read-only callers, dependencies, imports, or execution flow.** Graph first; text search only for empty/`UNKNOWN`/literals.
- For security review, `explain({target: "fileOrSymbol"})` lists taint findings (source→sink flows; needs `analyze --pdg`).

## Never Do

- NEVER edit a function, class, or method before MCP/CLI impact analysis.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis, and never read `UNKNOWN` as an all-clear — it means the walk could not answer, which is the one verdict that requires confirming by other means.
- NEVER rename symbols with find-and-replace — use `rename` which understands the call graph.
- NEVER commit before MCP/CLI graph change analysis.

## Resources

| Resource | Use for |
| --- | --- |
| `gitnexus://repo/scam-my-bot/context` | Codebase overview, check index freshness |
| `gitnexus://repo/scam-my-bot/clusters` | All functional areas |
| `gitnexus://repo/scam-my-bot/processes` | All execution flows |
| `gitnexus://repo/scam-my-bot/process/{name}` | Step-by-step execution trace |

## CLI

| Task | Read this skill file |
| --- | --- |
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus-cli/SKILL.md` |

<!-- gitnexus:end -->
