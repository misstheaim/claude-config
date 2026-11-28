# Filling a map with a subagent

Setup hands the reading to a subagent when the owner chose that. Start it with the Agent tool:
- `subagent_type: "general-purpose"`;
- the owner's `model` and `effort`;
- `description: "Fill the docs map"`.

Pass the prompt below with the placeholders filled in. The subagent starts cold, so everything it needs is in the prompt or in files it can read.

**Fable** needs the owner's explicit permission for this specific use. Ask before starting the agent; the owner's hook will ask too.

**A big repo** (more than about 150 docs reach Claude, or several spec frameworks): split the work between two or three agents by area. Each one writes `data.part-<n>.cjs` with its own `META` and `RULES`, and the first one, or one more agent after them, judges the findings across all of them. Then merge the parts into `data.cjs` yourself. Otherwise use one agent.

---

```
You are filling a Docs Map for the repo at <REPO>. The map's folder is <MAP_DIR>.
Read <SKILL_DIR>/SKILL.md first: the sections "3. Read the docs and write data.cjs" and "Check → 3. Read and judge" / "4. Write the list" are your instructions, and their formats are binding.
<IF SPECS> Also read <SKILL_DIR>/reference/spec-frameworks.md: this repo uses <FRAMEWORKS>. </IF>

Steps:
1. Run `node <SKILL_DIR>/engine/build.cjs --map <MAP_DIR> --list` to see every doc in the map, its load class and size.
2. Read every doc whose class is auto, recall, rule, skill or command in full; read enough of the others to describe them.
   Repo paths are relative to <REPO>; ~/ is the home folder; memory/<f> is <MEMORY_DIR>/<f>.
3. Write <MAP_DIR>/data.cjs: module.exports = { META, RULES, TOPICS }.
   Check it loads: `node -e "require('<MAP_DIR>/data.cjs')"`, and run the build with --list again: it fails if a rule's src is not in the map.
4. <IF FINDINGS> Judge the docs and write <MAP_DIR>/findings.json ({ "updated": "<TODAY>", "items": [...], "accepted": [] }), ids from C1, O1, G1. Quotes must be exact text from the doc. </IF>
   <IF NO FINDINGS> Write <MAP_DIR>/findings.json as { "updated": "<TODAY>", "items": [], "accepted": [] }. Don't judge conflicts. </IF>
Read-only everywhere else: don't edit the repo, memory or any doc, don't run git commands that change anything, don't publish anything.

Reply in under 15 lines: how many docs got META, how many rules, the topics, and (if you judged) each finding's id and title. Mention anything you were unsure how to classify.
```
