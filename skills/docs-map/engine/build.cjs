// Docs Map engine: assembles one repo's map page from its docs, the map's data file and its theme.
// It checks nothing. Claude writes findings.json, and the page loads it at runtime.
//   node build.cjs --map <map dir> [--out <page.html>]
// The map dir holds config.json, data.cjs, theme.css and findings.json (see ../SKILL.md).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execSync } = require("child_process");

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const mapDir = path.resolve(arg("--map") || ".");
const cfg = JSON.parse(fs.readFileSync(path.join(mapDir, "config.json"), "utf8"));
const home = os.homedir();
const P = (p) => p.replace(/\\/g, "/");
const repoAbs = path.resolve(cfg.repo);
const repo = P(repoAbs);
const slug = repoAbs.replace(/[^A-Za-z0-9]/g, "-");
const dataFile = path.join(mapDir, "data.cjs");
const { META = {}, RULES = [], TOPICS = {} } = fs.existsSync(dataFile) ? require(dataFile) : {};
const out = path.resolve(arg("--out") || path.join(os.tmpdir(), slug + "-docs-map.html"));
const CMD = cfg.command || "/docs-map";

// ---- ids: repo files by repo path, home files as ~/..., memory as memory/...
const lower = (s) => (process.platform === "win32" ? s.toLowerCase() : s);
const idOf = (abs) => {
  const a = P(path.resolve(abs)), h = P(home);
  if (lower(a).startsWith(lower(repo) + "/")) return a.slice(repo.length + 1);
  if (lower(a).startsWith(lower(h) + "/")) return "~/" + a.slice(h.length + 1);
  return a;
};
const docs = [];
const byId = new Map();
const add = (id, abs, o = {}) => {
  if (byId.has(id)) return byId.get(id);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return null;
  const d = { id, abs, content: fs.readFileSync(abs, "utf8").replace(/\r\n/g, "\n"), ...o };
  docs.push(d); byId.set(id, d);
  return d;
};
const walk = (dir, skip = /^(\.git|node_modules|dist|build|out|coverage|\.next|\.turbo|vendor|bin|obj)$/) => {
  const res = [];
  const go = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (skip.test(e.name)) continue; const p = path.join(d, e.name); e.isDirectory() ? go(p) : res.push(p); } };
  if (fs.existsSync(dir)) go(dir);
  return res;
};
const glob = (g) => {
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") { i++; if (g[i + 1] === "/") { i++; re += "(?:.*/)?"; } else re += ".*"; } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "$", "i");
};

// ---- 1. what Claude loads at session start: global, the folders above the repo, the repo, imports, memory
const G = "~/.claude/CLAUDE.md";
add(G, path.join(home, ".claude", "CLAUDE.md"), { origin: "global" });
const parents = [];
for (let d = path.dirname(repoAbs); ; d = path.dirname(d)) { parents.unshift(d); if (path.dirname(d) === d) break; }
for (const dir of parents) for (const n of ["CLAUDE.md", "CLAUDE.local.md"]) add(idOf(path.join(dir, n)), path.join(dir, n), { origin: "parent" });

// ---- 2. the repo's files: the include globs (all Markdown by default) plus every Claude file
let files;
try { files = execSync("git ls-files --cached --others --exclude-standard", { cwd: repoAbs, maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).toString().split(/\r?\n/).filter(Boolean); }
catch { files = walk(repoAbs).map((f) => P(path.relative(repoAbs, f))); }
const inc = (cfg.include && cfg.include.length ? cfg.include : ["**/*.md"]).map(glob);
const exc = (cfg.exclude || []).map(glob);
const claudeFile = /(^|\/)(CLAUDE(\.local)?\.md|\.claude\/(skills\/[^/]+\/SKILL\.md|agents\/.+\.md|commands\/.+\.md|rules\/.+\.md))$/i;
for (const f of files) if ((claudeFile.test(f) || inc.some((r) => r.test(f))) && !exc.some((r) => r.test(f))) add(f, path.join(repoAbs, f));
for (const f of cfg.extra || []) add(P(f), path.join(repoAbs, f));
add("CLAUDE.local.md", path.join(repoAbs, "CLAUDE.local.md")); // usually git-ignored

// ---- 3. memory for this repo
const memDir = path.join(home, ".claude", "projects", slug, "memory");
const MI = "memory/MEMORY.md";
if (cfg.memory !== false && fs.existsSync(memDir)) for (const f of fs.readdirSync(memDir).filter((n) => n.endsWith(".md")).sort()) add("memory/" + f, path.join(memDir, f));

// ---- 4. personal skills, agents and commands: all, a chosen list of skills, or none
const want = Array.isArray(cfg.personal) ? new Set(cfg.personal) : null;
if (cfg.personal && cfg.personal !== "none") {
  const sk = path.join(home, ".claude", "skills");
  if (fs.existsSync(sk)) for (const n of fs.readdirSync(sk).sort()) if (!want || want.has(n)) add(`~/.claude/skills/${n}/SKILL.md`, path.join(sk, n, "SKILL.md"));
  if (cfg.personal === "all") {
    for (const f of walk(path.join(home, ".claude", "agents"))) if (f.endsWith(".md")) add(idOf(f), f);
    for (const f of walk(path.join(home, ".claude", "commands"))) if (f.endsWith(".md")) add(idOf(f), f);
  }
}

// ---- 5. @imports in the docs loaded at start (Claude Code loads them too, up to five levels deep)
const importsOf = (d) => {
  const res = [];
  let fence = false;
  for (const line of d.content.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence) continue;
    for (const m of line.replace(/`[^`]*`/g, "").matchAll(/(?:^|\s)@((?:~\/|\.{1,2}\/|\/)?[\w.\-/]+\.\w+)/g)) {
      const p = m[1];
      const abs = p.startsWith("~/") ? path.join(home, p.slice(2)) : path.isAbsolute(p) ? p : path.join(path.dirname(d.abs), p);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) res.push(abs);
    }
  }
  return res;
};
const autoBase = [G, ...docs.filter((d) => d.origin === "parent").map((d) => d.id), "CLAUDE.md", "CLAUDE.local.md"];
const rulesAuto = docs.filter((d) => /^\.claude\/rules\//.test(d.id)).map((d) => d.id);
const startOrder = [];
const visit = (id, depth) => {
  const d = byId.get(id);
  if (!d || startOrder.includes(id)) return;
  startOrder.push(id);
  if (depth >= 5) return;
  for (const abs of importsOf(d)) {
    const iid = idOf(abs);
    const nd = add(iid, abs);
    if (!nd || startOrder.includes(iid)) continue;
    if (!nd.origin) Object.assign(nd, { origin: "import", importedBy: id });
    visit(iid, depth + 1);
  }
};
for (const id of autoBase) visit(id, 0);

// ---- checkpoint: a content hash per doc, so the next run knows what changed. It compares; it judges nothing.
//   --changes      lists the docs changed, added or removed since the last checkpoint, and accepted items whose docs changed
//   --checkpoint   records the current state (run it after a successful publish)
if (process.argv.includes("--changes") || process.argv.includes("--checkpoint")) {
  const crypto = require("crypto");
  const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);
  const cpFile = path.join(mapDir, "checkpoint.json"), fFile = path.join(mapDir, "findings.json");
  const now = Object.fromEntries(docs.map((d) => [d.id, hash(d.content)]));
  const cp = fs.existsSync(cpFile) ? JSON.parse(fs.readFileSync(cpFile, "utf8")) : null;
  if (process.argv.includes("--changes")) {
    if (!cp) { console.log("No checkpoint yet: read everything."); process.exit(0); }
    const changed = Object.keys(now).filter((id) => cp.docs[id] && cp.docs[id] !== now[id]);
    const added = Object.keys(now).filter((id) => !cp.docs[id]);
    const removed = Object.keys(cp.docs).filter((id) => !now[id]);
    console.log(`Checkpoint ${cp.at}${cp.commit ? ` at commit ${cp.commit.slice(0, 7)}` : ""}: ${changed.length} changed, ${added.length} new, ${removed.length} removed, of ${docs.length} docs.`);
    for (const id of changed) console.log("changed  " + id);
    for (const id of added) console.log("new      " + id);
    for (const id of removed) console.log("removed  " + id);
    for (const [item, hs] of Object.entries(cp.accepted || {})) {
      const moved = Object.keys(hs).filter((id) => now[id] !== hs[id]);
      if (moved.length) console.log(`reopen   ${item}: ${moved.join(", ")} changed since it was accepted`);
    }
    process.exit(0);
  }
  // accepted items keep the hashes from when they were accepted; newly accepted ones take today's
  const f = fs.existsSync(fFile) ? JSON.parse(fs.readFileSync(fFile, "utf8")) : {};
  const accepted = {};
  for (const a of f.accepted || []) accepted[a.id] = cp?.accepted?.[a.id] || Object.fromEntries((a.docs || []).filter((id) => now[id]).map((id) => [id, now[id]]));
  let commit = null;
  try { commit = execSync("git rev-parse HEAD", { cwd: repoAbs, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch {}
  fs.writeFileSync(cpFile, JSON.stringify({ at: new Date().toISOString(), commit, docs: now, accepted }, null, 2) + "\n");
  console.log(`Checkpoint written: ${docs.length} docs, ${Object.keys(accepted).length} accepted items, commit ${commit ? commit.slice(0, 7) : "none"}.`);
  process.exit(0);
}

// ---- titles, descriptions, kinds and load classes (META in data.cjs wins)
const plain = (s) => s.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
const firstSentences = (s, max = 230) => {
  s = plain(s);
  let cut = "";
  for (const part of s.split(/(?<=[.!?])\s+(?=[A-Z(])/)) {
    if ((cut + " " + part).trim().length > max && cut) break;
    cut = (cut + " " + part).trim();
    if (cut.length > 120) break;
  }
  return cut.length > max ? cut.slice(0, max - 1).trimEnd() + "…" : cut;
};
const front = (md) => {
  const m = md.match(/^---\n([\s\S]*?)\n---/), o = {};
  if (m) for (const l of m[1].split("\n")) { const k = l.match(/^([\w-]+):\s*(.*)$/); if (k) o[k[1]] = k[2].replace(/^["']|["']$/g, "").trim(); }
  return o;
};
const firstPara = (md) => {
  for (const p of md.replace(/^---\n[\s\S]*?\n---\n?/, "").split(/\n\s*\n/)) {
    const t = p.trim();
    if (!t || /^(#|\||```|~~~|<!--|<|---|===)/.test(t)) continue;
    return firstSentences(t.replace(/^>\s?/gm, ""));
  }
  return "";
};
for (const d of docs) {
  const md = d.content, f = front(md), meta = META[d.id] || {};
  const h1 = (md.replace(/^---\n[\s\S]*?\n---\n?/, "").match(/^#\s+(.+)$/m) || [])[1] || "";
  const scope = d.id.startsWith("~/") ? "Personal" : "Project";
  d.name = d.id.split("/").pop();
  d.size = md.length;
  d.lang = /\.mdx?$/i.test(d.id) ? "md" : /\.html?$/i.test(d.id) ? "html" : "text"; // YAML, JSON… show as source
  let m, kind = "doc", load, trigger, title, desc = f.description;
  if (d.id === G) { kind = "claude"; load = "auto"; trigger = "Always: your global instructions, loaded first in every session"; }
  else if (d.origin === "parent") { kind = "claude"; load = "auto"; trigger = "At session start: a folder above the repo"; }
  else if (d.origin === "import") { load = "auto"; trigger = `At session start: imported by ${d.importedBy}`; }
  else if (d.id === "CLAUDE.md") { kind = "claude"; load = "auto"; trigger = "At session start: the project's instructions"; }
  else if (d.id === "CLAUDE.local.md") { kind = "claude"; load = "auto"; trigger = "At session start: your local project instructions (not committed)"; }
  else if (/(^|\/)CLAUDE(\.local)?\.md$/.test(d.id) && !d.id.startsWith("~") && !d.id.includes(":")) { kind = "claude"; load = "rule"; trigger = `When Claude reads files in ${path.posix.dirname(d.id)}/`; }
  else if (d.id === MI) { kind = "memindex"; load = "auto"; trigger = "At session start: the memory index (one line per memory)"; }
  else if (d.id.startsWith("memory/")) { kind = "memory"; load = "recall"; trigger = "When relevant: Claude reads it from its MEMORY.md pointer"; }
  else if ((m = d.id.match(/(?:^|\/)\.claude\/skills\/([^/]+)\/SKILL\.md$/))) {
    Object.assign(d, { cmd: m[1], scope }); kind = "skill"; title = f.name || m[1];
    load = /^true$/i.test(f["disable-model-invocation"] || "") ? "command" : "skill";
    trigger = load === "command" ? `Only when you type /${m[1]}` : `When the task matches its description${/^false$/i.test(f["user-invocable"] || "") ? "" : `, or when you type /${m[1]}`}`;
  } else if ((m = d.id.match(/(?:^|\/)\.claude\/agents\/(.+)\.md$/))) {
    Object.assign(d, { cmd: m[1].split("/").pop(), scope }); kind = "agent"; load = "skill";
    title = (f.name || d.cmd) + " agent"; trigger = `When Claude hands a task to the ${f.name || d.cmd} agent`;
  } else if ((m = d.id.match(/(?:^|\/)\.claude\/commands\/(.+)\.md$/))) {
    Object.assign(d, { cmd: m[1].replace(/\//g, ":"), scope }); kind = "command"; load = "command";
    title = "/" + d.cmd; trigger = `Only when you type /${d.cmd}`;
  } else if (/^\.claude\/rules\//.test(d.id)) {
    kind = "claude";
    if (f.paths) { load = "rule"; trigger = `When Claude works on files matching ${f.paths}`; }
    else { load = "auto"; trigger = "At session start: a project rule file"; }
  }
  const head = md.split("\n").slice(0, 15).join("\n");
  // status: a "Status:" line near the top, or a "## Status" section (BMAD stories)
  const st = f.status || (head.match(/\bStatus:\s*\**\s*([A-Za-z][A-Za-z -]{1,20}?)\s*(?:[·|*\n]|$)/) || md.match(/^#{2,3}\s+Status\s*\n+\s*\**([A-Za-z][A-Za-z -]{1,20}?)\**\s*$/m) || [])[1];
  Object.assign(d, {
    kind,
    load: meta.load || load || "manual",
    trigger: meta.trigger || trigger || "Only when opened",
    desc: meta.desc || desc || firstPara(md),
    status: (meta.status || st || "").toLowerCase().trim() || undefined,
  });
  d.title = (meta.title || title || h1 || d.name).replace(/`/g, "");
}
for (const id of rulesAuto) if (byId.get(id).load === "auto" && !startOrder.includes(id)) startOrder.push(id);
if (byId.has(MI)) startOrder.push(MI);
for (const d of docs) if (d.load === "auto" && !startOrder.includes(d.id) && META[d.id]?.load === "auto") startOrder.push(d.id);

// ---- links: Markdown links, `path` mentions, repo paths in the text, [[memory]] links, skill and command names
const pathIds = docs.map((d) => d.id).filter((i) => i.includes("/") && !i.startsWith("~") && !i.startsWith("memory/") && !i.includes(":"));
const named = docs.filter((d) => d.cmd);
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameRe = new Map(named.map((d) => [d.id, new RegExp(String.raw`(^|[^\w/-])/${reEsc(d.cmd)}(?![\w-])|\x60${reEsc(d.cmd)}\x60|\b${reEsc(d.cmd)} (skill|agent|command)\b`)]));
const norm = (p) => path.posix.normalize(p).replace(/^\.\//, "");
for (const d of docs) {
  const set = new Set();
  const dir = d.id.startsWith("~") || d.id.startsWith("memory/") ? path.posix.dirname(d.id) : path.posix.dirname(d.id);
  const tryAdd = (raw) => {
    if (!raw || /^[a-z]+:/i.test(raw) || raw.startsWith("#")) return;
    const p = decodeURIComponent(raw.split("#")[0]);
    for (const cand of [norm(path.posix.join(dir === "." ? "" : dir, p)), norm(p)]) if (byId.has(cand) && cand !== d.id) return void set.add(cand);
  };
  const md = d.lang === "html" ? "" : d.content; // YAML configs name the docs they load, too
  for (const m of md.matchAll(/\]\(([^)\s]+)\)/g)) tryAdd(m[1]);
  for (const m of md.matchAll(/`([^`\s]+\.(?:md|mdx|html))`/g)) tryAdd(m[1]);
  for (const m of md.matchAll(/\[\[([\w-]+)\]\]/g)) tryAdd("memory/" + m[1] + ".md");
  for (const m of md.matchAll(/(?:^|\s)@([\w.\-/~]+\.\w+)/g)) tryAdd(m[1]);
  if (md) for (const s of pathIds) if (s !== d.id && md.includes(s)) set.add(s);
  if (md) for (const n of named) if (n.id !== d.id && nameRe.get(n.id).test(md)) set.add(n.id);
  d.links = [...set];
}

// ---- decisions: one rule per entry of a decision log, when the config names one
const decRules = [];
const dec = cfg.decisions;
if (dec && byId.has(dec.doc)) {
  const lines = byId.get(dec.doc).content.split("\n");
  const re = new RegExp(dec.pattern || String.raw`^#{2,3}\s+((?:D|ADR)-?\d+)[:.\s—-]+(.+)$`);
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const body = cur.body.join("\n");
    const decision = (body.match(/\*\*Decision\.?\*\*:?\s*([^\n]+)/) || [])[1] || firstPara(body);
    const sup = (body.match(/[^\n]*\b[Ss]uperseded\b[^\n]*/) || [])[0] || "";
    decRules.push({ id: "dec-" + cur.id, src: dec.doc, topic: "decision", sec: cur.id, t: cur.id + " " + plain(cur.title), d: firstSentences(decision, 420), sup: sup ? plain(sup).slice(0, 300) : "" });
  };
  for (const l of lines) { const m = l.match(re); if (m) { flush(); cur = { id: m[1], title: m[2], body: [] }; } else if (cur) { if (/^#{1,2}\s/.test(l) && !re.test(l)) { flush(); cur = null; } else cur.body.push(l); } }
  flush();
}
const rules = [...RULES, ...decRules];
const topics = { decision: "Decision", ...TOPICS };
for (const r of rules) {
  if (!byId.has(r.src)) throw new Error(`rule ${r.id}: no doc ${r.src} in this map`);
  if (!topics[r.topic]) topics[r.topic] = r.topic;
}

// ---- lanes on the board: the config's, or session start / skills / read on demand / folder trees / reference
const placed = new Set();
const tagOf = (d) => d.id === G ? "Global" : d.origin === "parent" ? "Parent" : d.origin === "import" ? "Import" : d.id === MI ? "Memory" : d.id === "CLAUDE.local.md" ? "Local" : d.scope;
const fileOf = (d) => d.id === G ? G : d.kind === "skill" ? d.id.replace(/SKILL\.md$/, "") : d.id.includes("/") ? d.id : undefined;
const cardIt = (id) => { placed.add(id); const d = byId.get(id); return { t: "card", id, tag: tagOf(d), file: fileOf(d) }; };
const clusterIt = (label, ids, rel = "") => { ids.forEach((i) => placed.add(i)); return { t: "cluster", label, ids, labels: Object.fromEntries(ids.map((i) => [i, rel && i.startsWith(rel) ? i.slice(rel.length) : byId.get(i).title])) }; };
const treeIt = (root) => {
  root = root.replace(/\/$/, "");
  const under = docs.filter((d) => d.id.startsWith(root + "/") && !placed.has(d.id));
  const cards = [], groups = new Map();
  for (const d of under) {
    const rel = d.id.slice(root.length + 1), i = rel.indexOf("/");
    if (i < 0) { cards.push(d.id); continue; }
    const g = rel.slice(0, i);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(d);
  }
  under.forEach((d) => placed.add(d.id));
  // a flat folder (BMAD stories, a list of specs) becomes one group of chips instead of a row of cards
  if (cards.length > 6) { groups.set(root.split("/").pop(),cards.map((id) => byId.get(id))); cards.length = 0; }
  return {
    t: "tree", root, cards,
    groups: [...groups].map(([g, list]) => {
      const heads = ["README.md", "index.md", g + ".md", "spec.md", "proposal.md"].map((x) => `${root}/${g}/${x}`.toLowerCase());
      const head = list.find((d) => heads.includes(d.id.toLowerCase()));
      const ids = list.filter((d) => d !== head).map((d) => d.id);
      // a chip shows the file name; the path inside the group only where two names clash
      const base = (id) => id.split("/").pop().replace(/\.mdx?$/i, "");
      const dup = new Set(ids.map(base).filter((x, i, l) => l.indexOf(x) !== i));
      return { label: g, head: head && head.id, ids, labels: Object.fromEntries(ids.map((id) => [id, dup.has(base(id)) ? id.slice(root.length + g.length + 2).replace(/\.mdx?$/i, "") : base(id)])) };
    }),
  };
};
const lanes = [];
const memFiles = docs.filter((d) => d.kind === "memory").map((d) => d.id);
if (cfg.lanes && cfg.lanes.length) {
  for (const L of cfg.lanes) {
    const items = [];
    for (const id of L.ids || []) if (byId.has(id) && !placed.has(id)) items.push(cardIt(id));
    for (const c of L.clusters || []) { const ids = docs.filter((d) => d.id.startsWith(c.prefix) && !placed.has(d.id)).map((d) => d.id); if (ids.length) items.push(clusterIt(c.label || c.prefix, ids, c.prefix)); }
    if (L.tree) items.push(treeIt(L.tree));
    lanes.push({ title: L.title, note: L.note || "", items });
  }
} else {
  const start = startOrder.filter((id) => id !== MI).map(cardIt);
  if (byId.has(MI)) start.push(cardIt(MI));
  if (memFiles.length) start.push(clusterIt(`memory/ · outside the repo`, memFiles.filter((i) => i !== MI)));
  lanes.push({ title: "Loaded at session start", note: "In context before you type anything.", items: start });
  const sk = docs.filter((d) => ["skill", "agent", "command"].includes(d.kind) && !placed.has(d.id)).sort((a, b) => (a.scope === b.scope ? a.title.localeCompare(b.title) : a.scope === "Project" ? -1 : 1));
  lanes.push({ title: "Skills, agents and commands", note: "Commands you type, and skills and agents Claude picks when the task matches. Only their descriptions load up front.", items: sk.map((d) => cardIt(d.id)) });
  for (const t of cfg.trees || []) lanes.push({ title: t.title || t.root, note: t.note || "", items: [treeIt(t.root)] });
  lanes.push({ title: "Read when a rule says so", note: "A loaded doc points Claude here, or Claude reads them when it works in their folder.", items: docs.filter((d) => d.load === "rule" && !placed.has(d.id)).map((d) => cardIt(d.id)) });
  const rest = docs.filter((d) => !placed.has(d.id));
  const items = [];
  const top = new Map();
  for (const d of rest) {
    if (!d.id.includes("/")) { items.push(cardIt(d.id)); continue; }
    const k = d.id.startsWith("~/") ? d.id.split("/").slice(0, 3).join("/") : d.id.split("/")[0];
    if (!top.has(k)) top.set(k, []);
    top.get(k).push(d.id);
  }
  for (const [k, ids] of top) {
    if (ids.length <= 3) ids.forEach((id) => items.push(cardIt(id)));
    else items.push(clusterIt(k + "/", ids, k + "/"));
  }
  lanes.push({ title: "Reference", note: "Nothing loads these on its own. Claude reads them when a task leads there.", items });
}

// --list: the docs the map holds, for the agent that fills data.cjs
if (process.argv.includes("--list")) {
  for (const d of docs) console.log([d.load.padEnd(7), String(Math.round(d.size / 4)).padStart(6) + " tok", d.id, d.status ? `[${d.status}]` : ""].join("  "));
  process.exit(0);
}

// ---- the page
const size = docs.reduce((a, d) => a + d.size, 0);
if (size > 11 * 1024 * 1024) throw new Error(`The docs add up to ${Math.round(size / 1048576)} MB, too much for one page (16 MB). Narrow "include" or add "exclude" globs in config.json.`);
for (const d of docs) delete d.abs;
const data = { docs, rules, topics, lanes, startOrder, htmlLinks: cfg.htmlLinks || {}, built: new Date().toISOString().slice(0, 10) };
const BS = String.fromCharCode(92);
const json = JSON.stringify(data)
  .replace(/</g, BS + "u003c")
  .replace(new RegExp(String.fromCharCode(0x2028), "g"), BS + "u2028")
  .replace(new RegExp(String.fromCharCode(0x2029), "g"), BS + "u2029");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const themeFile = path.join(mapDir, "theme.css");
const theme = fs.existsSync(themeFile) ? fs.readFileSync(themeFile, "utf8") : "";
if (/<\/style/i.test(theme)) throw new Error("theme.css must not contain </style>");
const fonts = cfg.fonts && /^https:\/\/fonts\.googleapis\.com\//.test(cfg.fonts)
  ? `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link rel="stylesheet" href="${esc(cfg.fonts)}">`
  : "";
const repoName = path.basename(repoAbs);
let tpl = fs.readFileSync(path.join(__dirname, "template.html"), "utf8");
const put = (k, v) => { tpl = tpl.split(k).join(v); };
put("__TITLE__", esc(cfg.name || `${repoName} Docs Map`));
put("__TAGLINE__", esc(cfg.tagline || "Every doc Claude can load here, how the docs link, and which rules reach Claude's context in a session started in this repo."));
put("__REPO__", esc(repoName));
put("__CMD__", esc(CMD));
put("__FONTS__", fonts);
put("/*__THEME__*/", theme);
fs.writeFileSync(out, tpl.replace("__DATA__", () => json));
const loads = docs.reduce((a, d) => ((a[d.load] = (a[d.load] || 0) + 1), a), {});
console.log(`Built ${out}: ${docs.length} docs (${Object.entries(loads).map(([k, v]) => `${v} ${k}`).join(", ")}), ${rules.length} rules, ${Math.round(fs.statSync(out).size / 1024)} KB`);
