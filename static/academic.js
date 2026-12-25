import { getLanguage, t } from "./i18n.js?edition=reader3b";

const source = await fetch(new URL("library.json", import.meta.url));
if (!source.ok) throw new Error("The academic library could not be loaded.");
export const library = await source.json();
export const paperById = id => library.find(paper => paper.id === id);
export const localized = field => field[getLanguage()] || field.en;
export const pdfUrl = id => new URL(`papers/${id}.pdf`, import.meta.url).href;

const peers = [
  ["Alex Rivera", "Trace what supports the central claim.", "Reading research methods", "Check the scope of the evidence.",
   "I want to connect the authors’ claim to the specific evidence they use.",
   "Which observation would count against this interpretation?",
   "I am distinguishing a supported claim from a possible implication.",
   "The exchange made me separate the strength of the evidence from how broadly it applies."],
  ["Sam Lee", "Look for assumptions and alternative readings.", "Comparing arguments", "Identify a limitation to discuss.",
   "I want to examine how changing an assumption could change the interpretation.",
   "What alternative explanation would need to be ruled out?",
   "I am looking for the scope of the authors’ argument.",
   "I would now test how the argument changes when the key assumption is relaxed."],
];

const ruleResponse = await fetch(new URL("assistant-rules.json", import.meta.url));
const rules = await ruleResponse.json();
export const strategies = rules.strategies;

function seedPeers(g, phase, now) {
  g.members.slice(1).forEach((member, index) => {
    const [, , , , initial, question, reflection, next] = peers[index];
    g.submissions.push({
      id: `S${String(g.submissions.length + 1).padStart(2, "0")}`, member: member.id, phase,
      understanding: t(phase === 1 ? initial : next), question: t(question), reflection: t(reflection),
      refs: ["P01"], at: now(), previous: null,
    });
  });
}

export function academicGroup(body, create, plan, version, stage, need, now) {
  const paper = paperById(body.paper);
  const local = body.local_document;
  need(paper || (local && /^local-[a-f0-9]{64}$/.test(local.id) && Number.isInteger(local.pages)
    && local.pages > 0 && local.pages <= 1000), "Choose a library paper or import a PDF.", 400);
  const document = paper ? { id: paper.id, title: paper.title, pages: paper.pages } : { id: local.id, title: local.title, pages: local.pages };
  const passages = paper?.passages || [
    { id: "P01", heading: "First page", page: 1, text: local.excerpt, origin: "reader import" },
  ];
  const attribution = paper
    ? `${paper.authors} (${paper.year}). ${paper.title}. ${paper.journal}. ${paper.source} · ${paper.license} ${paper.license_url}`
    : "PDF supplied by this browser. Confirm local use before sharing excerpts.";
  const solo = body.solo === true;
  const data = solo ? {
    ...body, name: `${t("Student reading circle")} · ${body.student?.name ?? ""}`,
    theme: t("Reading evidence and argument"),
    members: [body.student, ...peers.map(([name, goal, knowledge, expectation]) => ({
      name, goal: t(goal), knowledge: t(knowledge), expectation: t(expectation),
    }))], cleared: true,
  } : body;
  const group = create({ ...data, title: document.title.slice(0, 120), text: passages[0].text, rights: "See academic source." });
  Object.assign(group, { title: document.title, rights: attribution, document, passages: structuredClone(passages), solo,
    annotations: [], assistant: [] });
  if (solo) {
    for (const member of group.members.slice(1)) member.simulated = true;
    const draft = plan(group, getLanguage());
    if (paper) draft.questions1.push(localized(paper.question));
    version(group.plans, { data: draft, origin: "Guided rehearsal plan" }, true);
    stage(group, 1);
    seedPeers(group, 1, now);
  }
  return group;
}

export const academicActions = new Set(["solo.advance", "solo.report", "solo.manual", "annotation.save", "annotation.reply", "assistant.ask", "assistant.review"]);

export function academicAction(g, actor, body, { need, required, now, version, stage, report, code, latest }) {
  const phase = g.phase;
  const solo = g.solo && actor === "m1";
  const { action } = body;
  if (action === "solo.advance") {
    need(solo && (phase === 1 || phase === 2), "There is no open checkpoint.");
    need(latest(g, actor, phase), "Save your own reflection before advancing.");
    need(phase === 2 || g.posts.some(p => p.member === actor && p.phase === 1)
      || g.annotations.some(a => a.member === actor && a.kind === "discuss" && a.phase === 1),
    "Post at least one peer reply before opening post-discussion reflection.");
    stage(g, phase + 1);
    if (phase === 1) seedPeers(g, 2, now);
    return;
  }
  if (action.startsWith("solo.")) {
    need(solo && phase === 3, "Close both checkpoints before drafting the group report.");
    version(g.reports, { data: report(g), origin: action === "solo.manual" ? "Manual starter" : "Demo AI · simulated" });
    return;
  }
  if (action === "assistant.review") {
    need(actor === "facilitator", "Switch to Facilitator for that action.", 403);
    const turn = Number.isInteger(body.index) && g.assistant?.[body.index];
    need(turn && ["Checked by facilitator", "Needs follow-up"].includes(body.decision), "Choose an action.", 400);
    turn.review = { decision: body.decision, at: now() };
    return;
  }
  need(g.document && actor !== "facilitator" && [1, 2].includes(phase), "This checkpoint is closed.");
  if (action === "assistant.ask") {
    const anchor = g.annotations.find(a => a.id === body.annotation && a.member === actor && a.phase === phase && a.text);
    need(anchor, "Select text within a single page.", 400);
    need(Object.hasOwn(strategies, body.strategy), "Choose an action.", 400);
    need(g.assistant.length < 80, "This workspace reached its annotation or question limit.");
    const question = required(body.question, "Question", 1000);
    const goal = g.members.find(m => m.id === actor).goal;
    const cue = t("For your goal, “{goal}”, reread “{quote}” on page {page}.", { goal, quote: anchor.text.slice(0, 110), page: anchor.page });
    const focus = (anchor.text + " " + question).toLowerCase();
    const concept = Object.entries(rules.concepts).find(([key]) => focus.includes(key))?.[1];
    const guidance = body.strategy === "Explain" && concept ? concept : strategies[body.strategy];
    const answer = `${cue} ${t(guidance)} ${t("Use this prompt to investigate your question: “{question}”", { question })}`;
    g.assistant.push({
      data: { answer, pages: [anchor.page], evidence_gap: false }, origin: "Demo AI · simulated",
      member: actor, annotation: anchor.id, question, strategy: body.strategy, phase, page: anchor.page, at: now(),
    });
    return;
  }
  if (action === "annotation.reply") {
    const a = g.annotations.find(item => item.id === body.annotation && item.kind === "discuss" && item.phase === phase && item.member !== actor);
    need(a, "Select a peer reflection in the open checkpoint.", 400);
    const text = required(body.text, "Reply", 1000);
    a.replies ??= [];
    need(a.replies.length < 20 && g.posts.length < 80, "This local rehearsal supports up to 80 peer replies.");
    a.replies.push({ member: actor, text, at: now() });
    g.posts.push({ id: code("D", g.posts.length + 1), member: actor, target: a.evidence, text, phase, at: now() });
    return;
  }
  const { kind, page, rects, document } = body;
  need(["highlight", "note", "bookmark", "evidence", "discuss", "ask"].includes(kind)
    && Number.isInteger(page) && page >= 1 && page <= g.document.pages && document === g.document.id, "Invalid PDF metadata.", 400);
  need(Array.isArray(rects) && rects.length <= 80 && (rects.length || kind === "bookmark")
    && rects.every(rect => Array.isArray(rect) && rect.length === 4
      && rect.every(value => typeof value === "number" && value >= 0 && value <= 1)), "Select text within a single page.", 400);
  const text = kind === "bookmark" ? "" : required(body.text, "Reading material", 1500);
  const note = ["note", "discuss"].includes(kind) ? required(body.note, "Note", 1000) : "";
  if (body.edit) {
    const item = g.annotations.find(a => a.id === body.edit && a.member === actor && a.kind === kind);
    need(item && ["note", "discuss"].includes(kind), "Choose an action.", 400);
    Object.assign(item, { note, modified: now() });
    return;
  }
  need(g.annotations.length < 120, "This workspace reached its annotation or question limit.");
  const number = g.annotations.length + 1;
  const annotation = {
    id: code("A", number), member: actor, document, page, text, note, rects, kind, phase,
    color: ["amber", "mint", "lavender"].includes(body.color) ? body.color : "amber", at: now(), modified: now(),
  };
  if (["evidence", "discuss"].includes(kind)) {
    annotation.evidence = code("E", number);
    g.passages.push({ id: annotation.evidence, heading: "Selected PDF text", page, text,
      origin: "reader-selected excerpt", document });
  }
  g.annotations.push(annotation);
}
