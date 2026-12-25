/* Browser-only rehearsal transport for GitHub Pages. Flask remains the local API. */

import { t } from "./i18n.js?edition=reader3b";
import { academicAction, academicActions, academicGroup } from "./academic.js?edition=reader3b";

const response = await fetch(new URL("pages-data.json", import.meta.url));
if (!response.ok) throw new Error("Unable to load the public reading pack.");
const data = await response.json();
const DEMO = "campus-futures";
const TEACHER = "facilitator";
const KEY = "reading-studio-pages-v1:" + new URL("../", import.meta.url).pathname;
const authored = data.seed.en;
const mode = (text, manual) => ({ data: text, origin: manual ? "Manual starter" : "Demo AI · simulated" });
const now = () => new Date().toISOString();
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const latest = (group, actor, phase) => group.submissions.findLast(s => s.member === actor && s.phase === phase);

function reject(message, status = 400, values = {}) {
  const error = new Error(t(message, values));
  error.status = status;
  throw error;
}

function need(condition, message, status = 409) {
  if (!condition) reject(message, status);
}

function required(value, label, limit) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit) {
    reject("{label} is required and must be at most {limit} characters.", 400, { label: t(label), limit });
  }
  return value.trim();
}

function starter(replay) {
  const group = structuredClone(authored);
  if (replay) Object.assign(group, { phase: 0, plans: [], submissions: [], posts: [], reports: [], feedback: {}, transitions: [] });
  return group;
}

let temporary;
function load() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return JSON.parse(saved);
  } catch {
    if (temporary) return structuredClone(temporary);
  }
  return { groups: { [DEMO]: { revision: 1, group: starter(false) } }, actors: {} };
}

function persist(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (error) {
    if (error.name !== "SecurityError") reject("Browser storage is full. Export your report or reset the demo before continuing.", 507);
    temporary = structuredClone(state);
  }
}

function edition(group, locale) {
  if (!group.simulated || locale === "en") return group;
  const translated = data.seed[locale];
  const result = { ...group };
  for (const key of ["name", "title", "theme", "rights", "passages", "members"]) result[key] = translated[key];
  function records(current, originals, translations) {
    return current.map(record => {
      const index = originals.findIndex(item => same(record, item));
      return index < 0 ? record : translations[index];
    });
  }
  for (const key of ["plans", "submissions", "posts", "reports"]) {
    result[key] = records(group[key], authored[key], translated[key]);
  }
  result.feedback = Object.fromEntries(Object.entries(group.feedback).map(([id, list]) => [
    id, records(list, authored.feedback[id] || [], translated.feedback[id] || []),
  ]));
  return result;
}

function view(id, info, actor, locale) {
  const g = edition(info.group, locale);
  const facilitator = actor === TEACHER;
  const phases = new Set(g.submissions.filter(record => record.member === actor).map(record => record.phase));
  const submissions = g.submissions.filter(record => facilitator || phases.has(record.phase));
  const own = new Set(submissions.filter(record => facilitator || record.member === actor).map(record => record.id));
  const progress = Object.fromEntries(g.members.map(member => [
    member.id, Object.fromEntries([1, 2].map(phase => {
      const records = g.submissions.filter(s => s.member === member.id && s.phase === phase);
      return [phase, { count: records.length, last: records.at(-1)?.at ?? null }];
    })),
  ]));
  return {
    ...g, id, revision: info.revision, actor, progress, submissions,
    members: g.members.map(m => facilitator || m.id === actor ? m : { id: m.id, name: m.name, simulated: m.simulated }),
    posts: g.posts.filter(post => facilitator || phases.has(post.phase)),
    feedback: Object.fromEntries(Object.entries(g.feedback).filter(([id]) => own.has(id))),
    plans: g.plans.filter(record => facilitator || record.approved),
    reports: g.reports.filter(record => facilitator || record.approved || (g.solo && actor === "m1")),
    annotations: g.annotations?.filter(a => a.member === actor || a.kind === "discuss"),
    assistant: g.assistant?.filter(a => facilitator || a.member === actor),
  };
}

function create(body) {
  need(Array.isArray(body.members) && body.members.length >= 2 && body.members.length <= 8,
    "Add between two and eight rehearsal members.", 400);
  const members = body.members.map((person, index) => ({
    id: "m" + (index + 1), name: required(person?.name, "Member name", 60),
    goal: required(person?.goal, "Reading goal", 240), knowledge: required(person?.knowledge, "Prior knowledge", 240),
    expectation: required(person?.expectation, "Personal expectation", 240),
  }));
  need(new Set(members.map(m => m.name.toLowerCase())).size === members.length, "Use a distinct name for each member.", 400);
  const paragraphs = required(body.text, "Reading material", 22000).split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  need(paragraphs.length <= 40, "Use at most 40 paragraphs in the approved source pack.", 400);
  need(body.cleared === true, "Confirm that the text is cleared for local use.", 400);
  return {
    name: required(body.name, "Group name", 100), theme: required(body.theme, "Theme", 140),
    title: required(body.title, "Reading title", 120), rights: required(body.rights, "Source and permission note", 400),
    members, passages: paragraphs.map((text, index) => ({ id: code("P", index + 1), heading: "", text })),
    simulated: false, phase: 0, plans: [], submissions: [], posts: [], feedback: {}, reports: [], transitions: [],
  };
}

const code = (prefix, number) => prefix + String(number).padStart(2, "0");
const ids = list => new Set(list.map(item => item.id));
const validRefs = (refs, allowed, max = 40) =>
  Array.isArray(refs) && refs.length > 0 && refs.length <= max
  && new Set(refs).size === refs.length && refs.every(id => allowed.has(id));

function plan(group, locale) {
  if (group.simulated) return data.plan[locale];
  return {
    objectives: group.members.map(m => m.goal),
    outcomes: [
      t("Support an interpretation with a numbered passage."),
      t("Explain how a peer's perspective affected your reading and name an unresolved question."),
    ],
    outline: [
      t("Identify the text's central claim and note where it draws on evidence."),
      t("Compare interpretations, then revisit one assumption after discussion."),
    ],
    questions1: [t("Which passage best supports your interpretation, and where does its support end?")],
    questions2: [t("What changed after hearing a peer, and what evidence would change your view again?")],
    differences: group.members.map(({ name, expectation }) => t("{name} hopes to explore {expectation}", { name, expectation })),
    sources: group.passages.slice(0, 6).map(p => p.id),
  };
}

function feedback(group, submission, locale) {
  const focus = submission.question.toLowerCase();
  const score = ref => [...data.keywords[ref], ...data.cjkKeywords[ref]].filter(word => focus.includes(word)).length;
  const ref = group.simulated
    ? submission.refs.reduce((best, candidate) => score(candidate) > score(best) ? candidate : best)
    : submission.refs[0];
  let [question, move] = group.simulated ? data.angles[ref] : [
    "What would a peer need to find in this paragraph to agree with your interpretation?",
    "Identify one sentence that supports your claim and one element the paragraph leaves open.",
  ];
  move = t(move);
  const join = locale === "en" ? " " : "";
  if (submission.phase === 2) move += join + t("Use the result to decide which part of your initial view you would keep.");
  else if (submission.previous) move += join + t("Compare your revised claim with your earlier version and name one remaining uncertainty.");
  const goal = group.members.find(m => m.id === submission.member).goal.replace(/[.!?。！？]+$/, "").slice(0, 160);
  return { items: [
    { kind: "Probing question", text: t("For your goal, “{goal}”: {question}", { goal, question: t(question) }), refs: [ref] },
    { kind: "Evidence prompt", text: t("Revisit your question, “{focus}” {move}", { focus: submission.question.slice(0, 150), move }), refs: [ref] },
  ] };
}

function field(label, value) {
  return `${t(label)}: ${value}`;
}

function report(group) {
  const result = { findings: [], perspectives: [], changes: [], questions: [], directions: [] };
  const names = {};
  for (const reader of group.members) {
    const own = group.submissions.filter(s => s.member === reader.id);
    const initial = own.find(s => s.phase === 1);
    const final = own.findLast(s => s.phase === 2);
    const intermediate = own.filter(s => s !== initial && s !== final);
    const refs = [final.id, ...final.refs];
    const changes = [field("Initial", initial.understanding), field("After discussion", final.understanding),
      field("Reader's reflection", final.reflection)];
    if (intermediate.length) changes.push(field("Other saved versions",
      intermediate.map(s => `${s.id}: ${s.understanding.slice(0, 40)}`).join(" · ")));
    names[reader.id] = reader.name;
    result.findings.push({ text: t("{name} reports: “{understanding}”", { name: reader.name, understanding: final.understanding }), refs });
    result.perspectives.push({ member: reader.id, text: final.understanding, refs });
    result.changes.push({ member: reader.id, text: changes.join("\n"), refs: [initial.id, final.id, ...intermediate.map(s => s.id)] });
    result.questions.push({ text: `${reader.name}: ${final.question}`, refs: [final.id] });
  }
  for (const a of (group.annotations || []).filter(a => a.kind === "discuss").slice(0, 8)) {
    result.findings.push({ text: a.note, refs: [a.evidence] });
  }
  for (let start = 0; start < group.posts.length && result.findings.length < 30; start += 8) {
    const posts = group.posts.slice(start, start + 8);
    result.findings.push({
      text: field("Peer reply excerpts", "\n" + posts.map(p => `${names[p.member]} (${p.id}): ${p.text.slice(0, 220)}`).join("\n")),
      refs: [...new Set(posts.flatMap(p => [p.id, p.target]))],
    });
  }
  result.directions.push({
    text: t("Choose one unresolved question and specify what observation or passage would help the group investigate it."),
    refs: result.questions.map(q => q.refs[0]),
  });
  return result;
}

function validatePlan(value, group) {
  const lists = ["objectives", "outcomes", "outline", "questions1", "questions2", "differences"];
  for (const key of lists) {
    const items = value?.[key];
    if (!Array.isArray(items) || items.length > 20 || (!items.length && key !== "differences")
        || items.some(item => typeof item !== "string" || !item.trim() || item.length > 3200)) {
      reject("Check the required fields and format ({fields}).", 422, { fields: key });
    }
  }
  need(validRefs(value.sources, ids(group.passages)), "Plan source IDs must be unique passage IDs from this text.", 422);
}

function validateReport(value, group) {
  const allowed = ids([...group.passages, ...group.submissions, ...group.posts]);
  for (const key of Object.keys(data.reportSections)) {
    const notes = value?.[key];
    if (!Array.isArray(notes) || !notes.length || notes.length > (key === "findings" ? 30 : 20)
        || notes.some(note => typeof note?.text !== "string" || !note.text.trim() || note.text.length > 3200)) {
      reject("Check the required fields and format ({fields}).", 422, { fields: key });
    }
    need(notes.every(note => validRefs(note.refs, allowed)), "Report references must be unique and resolve to this group's records.", 422);
    if (key !== "perspectives" && key !== "changes") continue;
    const members = ids(group.members);
    need(notes.length === members.size && new Set(notes.map(note => note.member)).size === members.size
      && notes.every(note => members.has(note.member)), "Perspectives and changes must each cover every member once.", 422);
    for (const note of notes) {
      const phases = new Set(group.submissions.filter(s => s.member === note.member && note.refs.includes(s.id)).map(s => s.phase));
      need(phases.size && (key !== "changes" || phases.size === 2),
        "A viewpoint needs the member's own submission and a change needs both checkpoints.", 422);
    }
  }
}

function version(collection, content, approved = false) {
  collection.push({ ...content, approved, at: now(), version: collection.length + 1 });
}

function stage(group, phase) {
  group.phase = phase;
  group.transitions.push({ phase, at: now() });
}

function update(group, actor, body, locale) {
  const { action } = body;
  const phase = group.phase;
  const facilitator = actor === TEACHER;
  if (academicActions.has(action)) {
    academicAction(group, actor, body, { need, required, now, version, stage, report, code, latest });
    return group;
  }
  if (action.startsWith("plan.") || action.startsWith("report.") || ["advance", "demo.reset"].includes(action)) {
    need(facilitator, "Switch to Facilitator for that action.", 403);
  }
  switch (action) {
    case "plan.generate":
    case "plan.manual":
    case "plan.save":
    case "plan.approve": {
      need(phase === 0, "The approved reading plan is locked for this cycle.");
      const approved = action === "plan.approve";
      const generated = action === "plan.generate" || action === "plan.manual";
      const draft = generated
        ? mode(plan(edition(group, locale), locale), action === "plan.manual")
        : { data: body.data, origin: approved ? "Facilitator approved" : "Facilitator edited" };
      validatePlan(draft.data, group);
      version(group.plans, draft, approved);
      if (approved) stage(group, 1);
      break;
    }
    case "advance": {
      need(phase === 1 || phase === 2, "There is no open checkpoint.");
      const missing = edition(group, locale).members.filter(m => !latest(group, m.id, phase));
      if (missing.length) reject("Waiting for {names}.", 409, { names: new Intl.ListFormat(locale).format(missing.map(m => m.name)) });
      need(phase === 2 || group.posts.some(p => p.phase === 1) || group.annotations?.some(a => a.phase === 1 && a.kind === "discuss"), "Post at least one peer reply before opening post-discussion reflection.");
      stage(group, phase + 1);
      break;
    }
    case "reflection.save": {
      need(!facilitator, "Choose a reader identity to submit a reflection.", 403);
      need((phase === 1 || phase === 2) && body.phase === phase, "This checkpoint is closed.");
      need(body.previous === (latest(group, actor, phase)?.id ?? null),
        "A newer reflection is already saved. Reload before submitting another version.");
      need(validRefs(body.refs, ids(group.passages), 8), "Select one to eight distinct passages.", 400);
      need(group.submissions.filter(s => s.member === actor && s.phase === phase).length < 12,
        "This rehearsal supports up to 12 saved versions per reader per checkpoint.");
      group.submissions.push({
        id: code("S", group.submissions.length + 1), member: actor, phase, previous: body.previous, refs: body.refs, at: now(),
        understanding: required(body.understanding, "Interpretation", 650),
        question: required(body.question, "Question", 650), reflection: required(body.reflection, "Reflection", 650),
      });
      break;
    }
    case "feedback.generate": {
      const submission = group.submissions.find(s => s.id === body.submission);
      need(!facilitator && submission?.member === actor, "Select one of your own saved reflections.", 403);
      need(submission.phase === phase, "New feedback is available within the open checkpoint.");
      group.feedback[submission.id] ??= [];
      group.feedback[submission.id].push({ ...mode(feedback(edition(group, locale), submission, locale)), language: locale, at: now() });
      break;
    }
    case "discussion.reply": {
      need(!facilitator, "Choose a reader identity to reply.", 403);
      need((phase === 1 || phase === 2) && body.phase === phase, "This checkpoint is closed.");
      need(latest(group, actor, phase), "Save your own reflection before replying.", 403);
      const target = group.submissions.find(s => s.id === body.target && s.phase === phase);
      need(target && target.member !== actor, "Select a peer reflection in the open checkpoint.", 400);
      need(group.posts.length < 80, "This local rehearsal supports up to 80 peer replies.");
      group.posts.push({
        id: code("D", group.posts.length + 1), member: actor, phase, target: target.id, at: now(),
        text: required(body.text, "Reply", 1000),
      });
      break;
    }
    case "report.generate":
    case "report.manual":
    case "report.save":
    case "report.approve": {
      need(phase === 3, "Close both checkpoints before drafting the group report.");
      const approved = action === "report.approve";
      const generated = action === "report.generate" || action === "report.manual";
      const draft = generated
        ? mode(report(edition(group, locale)), action === "report.manual")
        : { data: body.data, origin: approved ? "Facilitator reviewed" : "Facilitator edited" };
      validateReport(draft.data, group);
      if (approved) need(body.reviewed === true, "Confirm that the group reviewed evidence and dissent before approval.", 400);
      version(group.reports, draft, approved);
      break;
    }
    case "demo.reset":
      need(group.simulated, "Only the preset rehearsal can be reset.", 403);
      return starter(body.replay === true);
    default:
      reject("Unknown action.", 404);
  }
  return group;
}

async function request(path, body, locale) {
  const state = load();
  if (path === "/api/groups") {
    if (body === undefined) return {
      mode: "demo", demo_id: DEMO,
      groups: Object.entries(state.groups).map(([id, { revision, group }]) => {
        const g = edition(group, locale);
        return { id, revision, name: g.name, theme: g.theme, title: g.title,
          count: g.members.length, phase: g.phase, simulated: g.simulated, solo: g.solo, example: g.example };
      }),
    };
    const id = crypto.randomUUID();
    const group = body.example === "academic"
      ? await fetch(new URL("academic-example.json", import.meta.url)).then(response => response.json())
      : body.paper || body.local_document ? academicGroup(body, create, plan, version, stage, need, now) : create(body);
    state.groups[id] = { revision: 1, group };
    if (group.solo) state.actors[id] = "m1";
    persist(state);
    return { id };
  }
  const match = path.match(/^\/api\/groups\/([a-zA-Z0-9_-]+)(?:\/(actor|action))?$/);
  const id = match?.[1];
  const entry = Object.hasOwn(state.groups, id) ? state.groups[id] : null;
  need(entry, "Reading group was not found.", 404);
  let actor = state.actors[id] ?? TEACHER;
  if (match[2] === "actor") {
    need(body.actor === TEACHER || entry.group.members.some(m => m.id === body.actor),
      "That rehearsal identity is unavailable.", 403);
    actor = state.actors[id] = body.actor;
    persist(state);
  }
  if (match[2] === "action") {
    need(body.actor === actor && body.revision === entry.revision,
      "This workspace changed. Reload it before retrying so your draft can be applied safely.");
    need(typeof body.action === "string", "Choose an action.", 400);
    entry.group = update(entry.group, actor, body, locale);
    entry.revision += 1;
    persist(state);
  }
  return view(id, entry, actor, locale);
}

export function browserApi(path, body, locale) {
  return body !== undefined && navigator.locks
    ? navigator.locks.request(KEY, () => request(path, body, locale))
    : request(path, body, locale);
}

export function browserExport(id, locale, plain) {
  const state = load();
  const entry = state.groups[id];
  const group = edition(entry.group, locale);
  const actor = state.actors[id] ?? TEACHER;
  const draftAllowed = group.solo && actor === "m1";
  const report = draftAllowed ? group.reports.at(-1) : group.reports.findLast(item => item.approved);
  need(report && (actor === TEACHER || draftAllowed), "Export requires a facilitator and an approved report.", 403);
  const names = Object.fromEntries(group.members.map(m => [m.id, m.name + (m.simulated ? " · " + t("Simulated") : "")]));
  const prefix = plain ? "" : "## ";
  const lines = [
    (plain ? "" : "# ") + t("Group reading report"), group.name, field("Reading", group.title),
    field("Theme", group.theme), field("Review", `${t(report.origin)} · ${report.at}`),
    t(report.approved ? "Approved synthesis" : "Draft awaiting review"),
  ];
  if (group.simulated || group.example) lines.push(t("SIMULATED REHEARSAL · No real student records or experimental results."));
  lines.push("", prefix + t("Shared learning objectives"), ...group.plans.at(-1).data.objectives.map(item => "- " + item));
  const refs = new Set(group.submissions.flatMap(s => s.refs));
  for (const [key, label] of Object.entries(data.reportSections)) {
    lines.push("", prefix + t(label));
    for (const note of report.data[key]) {
      note.refs.forEach(ref => refs.add(ref));
      const author = note.member ? names[note.member] + ": " : "";
      lines.push(`- ${author}${note.text.replaceAll("\n", "\n  ")} [${note.refs.join(", ")}]`);
    }
  }
  lines.push("", prefix + t("Evidence and group record index"), field("Source and permission", group.rights));
  if (group.simulated) lines.push(field("License", "https://creativecommons.org/licenses/by/4.0/"));
  for (const passage of group.passages) {
    if (refs.has(passage.id)) lines.push(`- ${passage.id} ${passage.heading}${passage.page ? " · " + t("PDF page") + " " + passage.page : ""} · ${passage.text}`);
  }
  for (const record of group.submissions) {
    lines.push(`- ${record.id} · ${names[record.member]} · ${t(data.phases[record.phase])} · ${record.at}`,
      "  " + field("Interpretation", record.understanding), "  " + field("Question", record.question),
      "  " + field("Reflection", record.reflection), "  " + field("Cited passages", record.refs.join(", ")));
  }
  if (group.document) {
    lines.push("", prefix + t("Shared PDF discussion"));
    for (const annotation of group.annotations.filter(a => a.kind === "discuss")) {
      lines.push(`- ${annotation.evidence} · ${names[annotation.member]} · ${t("PDF page")} ${annotation.page} · ${annotation.note}`);
    }
    lines.push("", prefix + t("AI interaction log"));
    for (const item of group.assistant) {
      lines.push(`- ${t(item.origin)} · ${names[item.member]} · ${t("PDF page")} ${item.page} · ${item.question} · ${item.data.answer}`);
    }
  }
  for (const post of group.posts) {
    lines.push(`- ${post.id} · ${names[post.member]} · ${t("reply to {id}", { id: post.target })} · ${post.text}`);
  }
  return lines.join("\n") + "\n";
}
