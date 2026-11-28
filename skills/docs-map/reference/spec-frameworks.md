# Spec frameworks and plans

Some repos keep their plan and specs in a framework's layout. When you find one, show its folders as groups on the map (`trees` in `config.json`). Give its files the right load classes in `META`, and check the plan and the specs against each other and against the code.

Layouts change between versions of these tools. Detect what is actually there, read the framework's own instructions in the repo (its `AGENTS.md`, config or agent files), and follow them over this page.

## Detecting

| Framework | Signs |
|---|---|
| **OpenSpec** | `openspec/` with `specs/` and `changes/`, often `openspec/project.md` and `openspec/AGENTS.md`; an `<!-- OPENSPEC:START -->` block in the root `AGENTS.md` or `CLAUDE.md`; commands in `.claude/commands/openspec/` |
| **BMAD Method** | `.bmad-core/` (v4, with `core-config.yaml`), or `bmad/` / `_bmad/` (v6, with a module `config.yaml`); agents and tasks as Markdown; outputs such as `docs/prd.md`, `docs/architecture.md`, sharded `docs/prd/` and `docs/architecture/`, stories in `docs/stories/` (`1.2.<name>.md`); commands in `.claude/commands/BMad/` or similar |
| **Spec Kit** | `.specify/` with `memory/constitution.md` and `templates/`; one folder per feature in `specs/NNN-name/` with `spec.md`, `plan.md`, `tasks.md` (and `research.md`, `data-model.md`, `contracts/`); `speckit.*` or `specify` commands |
| **A plan of its own** | a roadmap, `docs/plan/`, `ROADMAP.md`, a decision log (`decisions.md`, `docs/adr/`), epics or milestones in Markdown |

Several can sit together, for example a roadmap plus OpenSpec. Note each one in `config.json` as `"specs": [{ "framework": "openspec", "root": "openspec" }, …]`, so a later check knows what to compare.

## Showing them

- **OpenSpec:**
  - Trees `openspec/specs` (one group per capability, headed by its `spec.md`) and `openspec/changes` (one group per change, headed by `proposal.md`, with its `tasks.md`, `design.md` and spec deltas as chips).
  - Leave `openspec/changes/archive` out with `exclude` unless the owner wants history. When it is left out, note it in the tagline.
- **BMAD:**
  - Cards for `docs/brief.md`, `docs/prd.md`, `docs/architecture.md` and `docs/front-end-spec.md`.
  - Trees for the sharded `docs/prd` and `docs/architecture`, and for `docs/stories`. A flat folder becomes one group of chips coloured by each story's `## Status`.
  - Add `core-config.yaml` (or the v6 `config.yaml`) through `extra`, because it names the files the dev agent always loads.
- **Spec Kit:**
  - Tree `specs` (one group per feature, headed by `spec.md`).
  - A card for `.specify/memory/constitution.md`.
- **Decision logs:** set `decisions` so each entry becomes a rule.

## Load classes

How these files reach Claude decides their class in `META`.

- **A framework's commands and agents** are `command`, typed by the user.
  - BMAD agent files under `.bmad-core/agents/` are loaded by those commands. Mark them `rule`, with a trigger such as "When you run /BMad:agents:dev".
- **Files an agent or a config always loads** are `rule`, with that as the trigger. Examples: BMAD's `devLoadAlwaysFiles`, OpenSpec's `project.md` and `AGENTS.md` (opened when the managed block in `CLAUDE.md`/`AGENTS.md` says so), and Spec Kit's constitution (read by its commands).
- **Specs, changes, stories and plans** are `rule` when a loaded doc or command tells Claude to read them, otherwise `manual`.
- **Rules:** extract them from the framework files that reach Claude, as from any other doc. For specs, the requirements are not rules for Claude; don't turn every "SHALL" into a rule.

## What to check

These are the findings worth raising, on top of the usual ones between instructions.

**The plan against the specs**
- Something the roadmap, plan or epics call done, planned or dropped while its spec, change or story says otherwise: status, phase, scope or order.
- A decision in the log that a spec contradicts, or a spec built on a superseded decision.
- Work in the specs that the plan doesn't mention at all, or plan items with no spec where the framework expects one. Raise these as gaps.

**OpenSpec**
- A delta whose `MODIFIED` or `REMOVED` requirement doesn't exist in the current spec under that exact header, or an `ADDED` requirement that already exists.
- Two active changes that touch the same requirement differently.
- A change whose `tasks.md` is all ticked but which isn't archived. An archived change whose deltas never reached `openspec/specs`.
- `project.md` conventions that contradict `CLAUDE.md` or the code.

**BMAD**
- A story's acceptance criteria that don't trace to the PRD or its epic, or contradict the architecture.
- A story marked `Done` whose tasks are unticked, or an epic's stories in an order that breaks their dependencies.
- The sharded files and the unsharded original both present and different.
- `devLoadAlwaysFiles` naming files that are missing, or coding standards that contradict `CLAUDE.md`.
- The architecture's tech stack or source tree disagreeing with the code (package manifests, folders).

**Spec Kit**
- A `plan.md` that breaks a constitution article without the justification its template asks for.
- `[NEEDS CLARIFICATION]` markers left in a spec whose plan or tasks already exist.
- `tasks.md` items ticked for code that isn't there, or a plan that drifts from its spec's requirements.

**All of them, against the code:** check a spec's or story's concrete facts (endpoints, file paths, commands, tech choices) with read-only looks at the code. Quote the spec as one side and say which side the code supports. Code isn't a doc, so it can't be a `side`. Name the file in `text`.

Use the usual roles: `outdated` and `current` when one side has clearly moved on, and `says` when the owner must decide.
