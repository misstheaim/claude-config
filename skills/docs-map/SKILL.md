---
name: docs-map
description: Builds and maintains a Docs Map artifact for any repo. It shows every doc Claude can load there (global and project CLAUDE.md, memory, skills, agents, docs, plans and specs such as OpenSpec, BMAD or Spec Kit), how the docs link, the rules each one gives Claude, and a list of conflicts the owner reviews and annotates on the page. Later runs apply the owner's notes and check again. Use when the user types /docs-map, optionally with a repo path or what changed.
argument-hint: "[repo path] [what changed | full | fill | conflicts | style]"
disable-model-invocation: true
---

# Docs Map

A Docs Map is a private claude.ai artifact for one repo:
- **Document map:** every doc as a card, grouped by when Claude loads it, with the links between them.
- **Session context pane:** what reaches Claude's context and in what order, plus a token estimate.
- **Things to check:** a list of findings (conflicts, overrides, gaps) that **Claude writes by reading the docs**. No script checks anything.
- **Red badges:** each doc and rule in a conflict gets one, and a click opens one window with the conflicting parts side by side, the quotes marked.
- **Notes:** the owner ticks items on the page and writes what to do (Tab fills in "Fix as suggested", "Keep as is" or "Fix the other doc instead"). They can also remove ticked items that need nothing. The page saves all of this to `findings.json`, published next to it, and the next run of this skill does what the notes say.

Arguments: `$ARGUMENTS`. They can be:
- a repo path;
- what changed (look at it first);
- `full`: re-read every doc, whatever the checkpoint says;
- `fill`: read the docs for a map that setup left empty;
- `conflicts`: turn the conflict check on for a map set up without it;
- `style`: redo only the look.

## Files

- `engine/build.cjs` and `engine/template.html` (this folder) assemble the page. The build only collects the docs and data and fills in the template. It judges nothing. `--list` prints the docs the map holds.
- `reference/theme.md`: how to write a map's look.
- `reference/spec-frameworks.md`: OpenSpec, BMAD, Spec Kit and plans: how to show them and what to check.
- `reference/fill-agent.md`: the prompt for the subagent that reads the docs.
- Each map lives in `~/.claude/docs-maps/<slug>/`, outside the repo, because it summarises the owner's personal files. `<slug>` is the repo's absolute path with every character that isn't a letter or digit replaced by `-` (as in `~/.claude/projects/`). The folder holds:
  - `config.json`: the repo, the artifact URL and the choices from setup (schema below).
  - `data.cjs`: `module.exports = { META, RULES, TOPICS }`.
  - `theme.css`: the map's look.
  - `findings.json`: your copy of the list. The page edits its own copy on claude.ai.
  - `checkpoint.json`: a content hash of every doc and the commit at the end of the last run, plus the hashes of each accepted item's docs from when it was accepted. `build.cjs --changes` compares against it, and `--checkpoint` rewrites it. It only compares; the judging is yours.

Find the repo first: the path in the arguments, otherwise `git rev-parse --show-toplevel` in the working directory. Then pick the mode:
- **Setup:** the map folder has no `config.json`.
- **Fill:** the argument is `fill`, or `config.fill` is `"pending"`.
- **Style:** the argument is `style`.
- **Check:** in every other case. `conflicts` is a check that also sets `config.findings` to `true`.

If the repo already has its own docs-check skill (for example WibeBlock's `/docs-check`), say so and ask whether the owner wants a second map.

---

## Setup

### 1. Look before asking

1. Run `git ls-files` in the repo.
2. Look for a plan or a spec framework, using the signs in `reference/spec-frameworks.md`.
3. Look for anything in the repo that tells you its look: a Tailwind config, a tokens file, a logo.
4. Count the Markdown files, so the scope question can warn about a large repo.

### 2. Ask

Use AskUserQuestion, in three rounds of up to four questions. Leave out any question the request already answers. Where the owner doesn't answer or picks "you decide", decide yourself and say what you chose.

**Round 1, what goes in:**

1. **Repository** (only if it isn't clear): "Which repository should the map cover?" Options: the current repo (by name), plus "Another path" (they type it).
2. **Personal files:** "Your global `~/.claude/CLAUDE.md` and everything loaded at session start are always included. How much of your personal `~/.claude` folder should the map show?"
   - All personal skills, agents and commands (Recommended)
   - Only some skills
   - None
   
   For "Only some skills", list the folders in `~/.claude/skills/` and ask which ones. Use a multiSelect question if there are four or fewer. Otherwise list the names in the question and let them type theirs.
3. **Which docs:** "Which repo files should the map hold? (<n> Markdown files found)"
   - All Markdown in the repo (Recommended, unless there are hundreds)
   - Only Claude files, `docs/` and the specs
   - Let me list folders or globs
   
   Claude files (`CLAUDE.md` anywhere, `.claude/skills`, `.claude/agents`, `.claude/commands`, `.claude/rules`) are always included.
4. **Who will open it:** "Who will open the page?"
   - Only me (Recommended)
   - Me and my team
   
   For a team, warn that the page shows summaries of their personal files and memory, and offer to leave memory and personal skills out.

**Round 2, the look.** Each page should look like its own project; never copy another map's look.

1. **Colours:** "Which colours should the map use?"
   - Match the repo's own colours (Recommended when step 1 found any)
   - Dark first, one bright accent
   - Light and airy, cool neutrals
   - You decide
   
   "Other" lets them name colours or a mood.
2. **Windows:** "How should the floating windows look?"
   - Floating cards
   - Classic title bar
   - Terminal
   - Glass
   
   Put a short ASCII sketch of each in its `preview`.
3. **Type:** "Which typefaces?"
   - Clean sans
   - Technical mono
   - Editorial serif headings
   - You decide
4. **Suggestion line:** "Should the repo's CLAUDE.md get one line that suggests `/docs-map` after a big docs change?"
   - Yes (Recommended)
   - No

**Round 3, filling the map.** Reading every doc and writing its rules is the long part.

1. **Who reads the docs:** "How should the map be filled with the docs' rules (and conflicts)?"
   - A subagent, now (Recommended): it reads in the background while this session finishes the look.
   - This session: slower here, but you can watch.
   - Later, in a session of my own: you publish the map with the docs only, and I run `/docs-map fill` in a fresh session, with the model and effort I pick there.
2. **Model** (subagent only): "Which model should the subagent use?"
   - Opus (Recommended)
   - Sonnet
   - Haiku
   
   Fable only if the owner types it. It needs their explicit permission for this use, and their hook asks too.
3. **Effort** (subagent only): "How much effort?"
   - High (Recommended)
   - Extra high
   - Max
   - Medium
4. **What to do:** "What should the reading produce?"
   - The docs, their rules and the conflicts (Recommended)
   - The docs and their rules only: no conflict list for now; `/docs-map conflicts` turns it on later.

Then ask, in plain text, about anything specific to this repo that changes the map.
- **Spec frameworks:** for every framework or plan step 1 found, say what you found and how you'd show it: "OpenSpec in `openspec/`: specs and changes as folder groups, checked against `ROADMAP.md` and the code. OK?"
- **Other things:** a decision log whose entries should become rules, or a generated HTML page that has a published URL.

Skip this when nothing stands out.

### 3. Write config.json

```json
{
  "repo": "C:/path/to/repo",
  "name": "<Repo> Docs Map",
  "tagline": "One sentence for the page header.",
  "command": "/docs-map",
  "artifact": "",
  "personal": "all | none | [\"skill-a\", \"skill-b\"]",
  "memory": true,
  "include": ["**/*.md"],
  "exclude": [],
  "extra": [],
  "trees": [{ "root": "openspec/specs", "title": "Specs", "note": "One folder per capability." }],
  "decisions": { "doc": "docs/decisions.md", "pattern": "^## (D-\\d+) (.+)$" },
  "specs": [{ "framework": "openspec", "root": "openspec" }],
  "htmlLinks": { "docs/map.html": "https://…" },
  "fonts": "https://fonts.googleapis.com/css2?family=…&display=swap",
  "audience": "me | team",
  "findings": true,
  "fill": "pending | done"
}
```

- `trees` shows a folder as groups, one per subfolder. A subfolder's `README.md`, `index.md`, `<folder>.md`, `spec.md` or `proposal.md` is its heading, and the other files are chips coloured by the status in their header (`Status:` or a `## Status` section). A flat folder with many files becomes one group.
- `decisions` turns each entry of a decision log into a rule (`dec-<id>`). Its `pattern` captures the id and the title.
- `extra` adds files the globs miss, such as a framework's YAML config. These show as source.
- Leave out `lanes` to get the default board: session start, skills, folder trees, read on demand, reference. Add `lanes` (`[{ title, note, ids, clusters: [{ label, prefix }], tree }]`) only when the defaults read badly.
- `memory: false` leaves out `~/.claude/projects/<slug>/memory/`, and `personal: "none"` leaves out personal skills. The global `~/.claude/CLAUDE.md` always stays.
- `findings: false` means: keep the list empty and don't judge conflicts.

Write `data.cjs` as `module.exports = { META: {}, RULES: [], TOPICS: {} };` and `findings.json` as `{ "updated": "<today>", "items": [], "accepted": [] }`. Then run `build.cjs --map <dir> --list` and check that the docs and their load classes look right.

### 4. Start the filling

- **Subagent:** start it now as `reference/fill-agent.md` says, and go on with step 5 while it runs. When it reports back:
  1. check that `data.cjs` loads;
  2. check the build passes;
  3. read a few of its findings against the docs;
  4. fix anything wrong yourself.
- **This session:** after step 5, do Fill (below), steps 1–3.
- **Later:** nothing to do here. `config.fill` stays `"pending"`.

### 5. Write the look

Load the `artifact-design` skill. Then read `reference/theme.md` and write `theme.css` and `fonts` from the owner's answers. The page has to work in light and dark and at phone width.

### 6. Build and publish

1. Run `node ~/.claude/skills/docs-map/engine/build.cjs --map <map folder> --out <scratchpad>/docs-map.html`. If it complains about size, narrow `include` and say so.
2. Copy `findings.json` into the scratchpad.
3. Publish a **new** artifact with the Artifact tool:
   - `file_path`: the built page.
   - `files`: `{"findings.json": "<scratchpad copy>"}`.
   - `capabilities`: `{"artifact": {}}`, which lets the page save its list.
   - `icon`: `"map"`.
   - `description`: one sentence.
   
   The owner asked for the map, so this publish needs no further approval.
4. Save the URL in `config.json` as `artifact`. Set `fill` to `"done"`, unless the owner chose "Later".
5. If the map was filled, run `build.cjs --map <dir> --checkpoint`, so the next check knows what this one read. With "Later", the fill run writes it instead.

### 7. The suggestion line

If the owner said yes, add one line to the repo's `CLAUDE.md`, in the section about how work is done (or at the end): "After a session that changed a big chunk of the docs (five or more docs, memory and skills included, or a restructure), end with a one-line suggestion to run `/docs-map`: it re-checks the docs for conflicts and republishes the [docs map](<url>)." Don't commit it.

### 8. Explain how to use it

Give the link, then explain the page in short lines:

- **Document map:**
  - Each card is a doc. Its coloured square says when Claude loads it; the legend is at the top.
  - Hover a card to see its links, and hold **Shift** to hide the tooltip.
  - Click a card to open the doc with its rules and links. Windows can be dragged and resized.
  - "All links" shows every link, and Ctrl+wheel or the buttons zoom.
- **Session context:** what loads at session start and later, in order. "By topic" groups the rules.
- **Things to check:**
  - A red badge opens the conflicting parts side by side.
  - Tick an item to write what Claude should do. **Tab** cycles "Fix as suggested", "Keep as is" and "Fix the other doc instead".
  - A note saves to `findings.json` on claude.ai a moment after you stop typing ("Saved to findings.json").
  - "Remove from list" drops ticked items that have no note: they stay as they are, and Claude won't raise them again. Undo puts them back.
- **Next step:** run `/docs-map` in a session in that repo (or `/docs-map <path>`). Claude reads the live list from claude.ai, does what the notes say, checks the docs again and republishes. Your local copy in `~/.claude/docs-maps/<slug>/` is updated then, not before.
- **If the owner chose "Later":** the map shows the docs but no rules or conflicts yet. Open a new session in the repo, pick the model with `/model` and the effort with `/effort`, and run `/docs-map fill`.
- **Privacy:** the page is private. Sharing it from its Share menu shows the summaries of personal files to whoever opens it.

End with any repo files you changed and the git commands to commit them, if the owner's rules say they commit by hand.

---

## Fill

1. Run `build.cjs --map <dir> --list`.
2. Read every doc whose class is `auto`, `recall`, `rule`, `skill` or `command` in full, and enough of the others to describe them. If `config.specs` names frameworks, read `reference/spec-frameworks.md` first.
3. Write `data.cjs`:
   - **`META[id] = { title, desc, load, trigger }`.** Fill it in where the build's guess is wrong or thin. This matters most for `load: "rule"` docs (a loaded doc says when to read them, so name the trigger), for framework files, and for docs nothing loads (`manual`).
     - Load classes: `auto` (session start), `recall` (memory), `rule` (read when told), `skill` (picked by Claude), `command` (typed), `manual` (only when opened), `none` (not for Claude at all).
     - Ids: repo files by their repo path, personal files as `~/.claude/...`, memory as `memory/<file>`.
   - **`RULES`:** `{ id, src, topic, sec, t, d }`, one per instruction a doc gives Claude.
     - `t` is the rule in a short line.
     - `d` is the detail or the reason.
     - `sec` is the heading it sits under.
     - Short unique ids (`c3`, `g12`, `m4`).
     - Cover every doc that reaches Claude, not the reference docs or the requirements inside specs.
   - **`TOPICS`:** `{ key: "Label" }` for the topics you used, such as workflow, git, code, plan, specs, tickets, tests, tone and memory.
4. If `config.findings` is true, do Check steps 3 and 4. Start the ids at `C1`, `O1` and `G1`.
5. Build, then publish to `config.artifact` as in "Publishing to an existing map" below (which writes the checkpoint). Set `config.fill` to `"done"`. Report as in Check step 6.

---

## Check

### 1. Read the page's list

Read the live list: Artifact `read` with `config.artifact` and `path: "findings.json"`.

- An item's `note` is the owner's instruction for it.
- Items that are in your local `findings.json` but missing from the live list were removed by the owner because they need nothing. Add them to `accepted`.

Then run `build.cjs --map <dir> --changes`. It lists the docs changed, new or removed since the last run (by content, so memory and personal files count too), and `reopen` lines for accepted items whose docs changed since they were accepted.

### 2. Apply the notes

Do what each note says:
- Edit the docs it names, memory included.
- Or move the item to `accepted` when the note says to keep things as they are.
- "Fix the other doc instead" means: change the side marked current or wins, not the outdated one.

If a note is unclear, or you think it would make things worse, ask the owner before acting. Anything the owner says in the chat counts as a note too. If `$ARGUMENTS` names what changed, look at those docs first.

### 3. Read and judge

Skip this step if `config.findings` is false.

**What to read.**
- **A full pass** reads every doc that reaches Claude, and the docs those point to. Do one when:
  - `--changes` says there is no checkpoint;
  - the argument is `full`;
  - about a third of the docs changed;
  - `config.json`, `data.cjs` or this skill changed in a way that alters what counts as a finding.
- **Otherwise, a focused pass:**
  - Read every changed and new doc in full.
  - Read the docs they link to or that link to them, where a changed part touches them.
  - Read the docs quoted by an open item whose doc changed.
  - Read every `reopen` item's docs.
  - Leave unchanged docs with no connection to a change alone.
  - Drop items whose doc was removed, and say so.
- **Code changes since the checkpoint's commit** (`git log --oneline <commit>..HEAD`, `git diff --stat <commit>`) can break facts in unchanged docs and specs. Check the docs that describe what changed.
- **Say which pass you did** in the report, and how many docs you read.

If `config.specs` names frameworks or a plan, read `reference/spec-frameworks.md`, and check the plan and the specs against each other and against the code too. A changed spec or plan doc means: re-check it against its counterparts on the other side, even unchanged ones.

A **reopened** accepted item: judge it again on the current text. If it still holds, keep it in `accepted` and leave its hashes as they are. If it is now a real finding, take it out of `accepted` and raise it again under its old id. Remove its entry from `checkpoint.json`'s `accepted` too, so it gets fresh hashes if the owner accepts it again.

Where a doc states a fact, check it against the code, git and the issue tracker (routes, scripts, closed issues). These checks are read-only.

- **conflict:** two parts give contradictory instructions or facts. Each side is `outdated`, `current`, or `says` when neither one wins. Conflicts get the red badges.
- **override:** a narrower rule wins on purpose (the project over the global rules, memory over a skill). Its sides are `rule` and `wins`.
- **gap:** a doc that nothing points to, a rule with no doc behind it, or plan work with no spec where the framework expects one.

These are not findings:
- history docs that are marked as history;
- superseded decisions that are marked as superseded;
- archived changes;
- planned work without files;
- wording.

### 4. Write the list

`findings.json` is `{ "updated", "items": [...], "accepted": [...] }`.

- **Item fields:** `id`, `kind`, `title` (the claim, short), `text` (what disagrees and why, 1–3 sentences), `fix` (the smallest edit that resolves it) and `sides` (`doc`, `quote`, `role`). It may also have `rules` (rule ids involved), `also` (related docs) and `note`.
- **Ids:** `C`, `O` or `G` plus a number. Keep existing ids, number new items after the highest one, and never reuse an id.
- **Quotes:** a `quote` is exact text from its doc, or a list of quotes. Copy it as it reads rendered, without `**` or backticks. For HTML, YAML and other non-Markdown files, copy the raw source.
- **Resolved items:** drop the ones you resolved in step 2. Keep a `note` only on an item you could not resolve yet, and say why in its `text`.
- **Accepted items:** `accepted` holds `{ id, title, docs }` for items the owner keeps as they are. `docs` is the item's side and `also` docs, so the checkpoint can watch them. Add `docs` to an older entry that lacks it when you know the item. Don't raise them again unless `--changes` reopens them.

Update `META` and `RULES` in `data.cjs` where the docs changed. Every rule's `src` must be a doc in the map, or the build stops.

### 5. Build and publish

Run the build as in Setup step 6, then publish as in "Publishing to an existing map" below. Typing `/docs-map` is the request to republish this artifact; nothing else outside the machine changes.

### 6. Report

In a few lines:
- which notes you applied and what changed;
- what is new on the list and what is gone.

Ask the owner to review the map, write their notes and run `/docs-map` again when done. If repo files changed, end with the git commands to commit them, if the owner's rules say they commit by hand.

---

## Style

Ask Round 2 of the setup questions again, leaving out the suggestion line. Rewrite `theme.css` and `fonts` following `reference/theme.md`, then rebuild and publish as below.

---

## Publishing to an existing map

The page saves the owner's notes by publishing a new version of itself. So the live version is almost always newer than anything this session has viewed, and a plain publish is refused with "a newer version … is live and this publish was not built on it". Reading `findings.json` with `path` doesn't count as viewing a version. Expect the refusal and handle it like this:

1. Publish:
   - `url`: `config.artifact`;
   - `file_path`: the built page;
   - `files`: `{"findings.json": "<scratchpad copy>"}`;
   - leave out `capabilities`, so the page keeps `{artifact: {}}`.
2. **If it is refused because of a newer version:**
   1. Read the live `findings.json` again (`path: "findings.json"`) and compare it with the one you read in Check step 1. The owner may have saved notes or removed items since.
   2. Merge anything new into your list:
      - a new note: apply it now if it's quick, otherwise keep it on its item;
      - a removed item: move it to `accepted`.
      
      Rewrite the scratchpad copy.
   3. Read the saved source file named in the refusal, only its last 10 lines (`offset` near the end, `limit: 10`). The page file is long, so never read it whole. This makes that version count as viewed. The page itself never changes there: it only saves `findings.json`.
   4. Publish again with the same arguments.
3. **If that is refused as "identical content … resent unchanged":** publish once more, unchanged. It goes through unless the owner saved again in the meantime. In that case repeat step 2.

Never pass `force`: it would throw away the owner's newest notes.

4. **Once the publish has gone through**, run `build.cjs --map <dir> --checkpoint`. The next run then compares against what this run checked. Don't write it after a failed publish, or after a run you stopped partway.
