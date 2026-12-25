import { library, localized, pdfUrl, strategies } from "./academic.js";
import { t } from "./i18n.js";

export const e = value => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const txt = key => e(t(key));
export const act = (label, id, style = "secondary", extra = "") =>
  `<button type="button" class="button ${style}" data-action="${id}" ${extra}>${txt(label)}</button>`;
export const badge = key => `<span class="pill">${txt(key)}</span>`;

export function libraryList() {
  return `<div class="paper-list">${library.map(paper => `
    <article class="paper-card panel">
      <div class="eyebrow">${e(localized(paper.category))}</div>
      <h3>${e(paper.title)}</h3>
      <p class="paper-authors">${e(paper.authors)} · ${paper.year} · ${e(paper.journal)}</p>
      <p>${e(localized(paper.description))}</p>
      <dl><dt>${txt("Reading difficulty")}</dt><dd>${e(localized(paper.difficulty))}</dd>
      <dt>${txt("Recommended background")}</dt><dd>${e(localized(paper.background))}</dd>
      <dt>${txt("Suggested sections")}</dt><dd>${paper.sections.slice(0, 3).map(s => `${e(localized(s.name))} · p. ${s.page}`).join(" · ")}</dd>
      <dt>${txt("Discussion prompt")}</dt><dd>${e(localized(paper.question))}</dd></dl>
      <div class="button-row"><a class="button primary" href="#paper/${paper.id}">${txt("Open PDF")}</a>
      ${act("Read as a student", "start-student", "secondary", `data-id="${paper.id}"`)}
      <a class="text-link" href="${e(paper.source)}" target="_blank" rel="noreferrer">${txt("Publisher")}</a></div>
      <small><a href="${e(paper.license_url)}" target="_blank" rel="noreferrer">${e(paper.license)}</a> · <a href="${pdfUrl(paper.id)}" download>${txt("Download PDF")}</a></small>
    </article>`).join("")}</div>`;
}

export function academicHome(groups, browserDemo, demoId) {
  const active = groups.filter(g => !g.simulated && !g.example);
  return `<main id="main" class="home academic-home">
    <div class="home-intro"><div class="eyebrow"><span class="dash"></span> ${txt("Faculty discussion prototype")}</div>
      <h1>${txt("Theme-Based")}<br>${txt("Collaborative Reading")}<span class="period">.</span></h1>
      <p>${txt("Read an academic paper, test your interpretation with peers, and trace how your thinking changes.")}</p></div>
    <section class="entry-grid" aria-label="${txt("Choose how to begin")}">
      <article class="entry-card student-entry"><div class="eyebrow">${txt("Student")}</div><h2>${txt("Experience as a Student")}</h2>
        <p>${txt("Choose a paper and begin with a guided reading plan and two simulated peers.")}</p>
        ${act("Start student experience", "start-student", "light")}</article>
      <article class="entry-card"><div class="eyebrow">${txt("Facilitator")}</div><h2>${txt("Manage a Reading Group")}</h2>
        <p>${txt("Set up a paper, approve a plan, and review submissions and the final report.")}</p>
        ${act("Open facilitator setup", "start-facilitator")}</article>
      <article class="entry-card"><div class="eyebrow">${txt("Walkthrough")}</div><h2>${txt("Explore a Completed Example")}</h2>
        <p>${txt("Inspect a completed academic reading with annotated evidence, simulated peers and a reviewed report.")}</p>
        <div class="button-row">${act("Open academic example", "academic-example")}
        <a class="text-link" href="#${demoId}/plan">${txt("Load demo group")}</a></div></article>
    </section>
    <div class="mode-banner"><strong>${txt(browserDemo ? "Browser rehearsal" : "Local workspace")}</strong>
      <span>${txt(browserDemo ? "AI prompts are simulated. Activity stays in this browser and does not sync across devices."
        : "The top bar shows whether new AI requests use templates or the configured model.")}</span></div>
    ${active.length ? `<section class="groups"><div class="section-head"><div><h2>${txt("Your reading groups")}</h2></div></div>
      <div class="group-list">${active.map(g => `<a class="group-row" href="#${e(g.id)}/${g.solo ? "read" : "plan"}">
        <div class="group-icon" aria-hidden="true">↳</div><div class="group-label"><strong>${e(g.name)}</strong>
        <span>${e(g.title)}</span></div>${badge(g.solo ? "Student" : "Facilitator")}</a>`).join("")}</div></section>` : ""}
    <section class="academic-library" id="library"><div class="section-head"><div><div class="eyebrow">${txt("Open access · original PDFs")}</div>
      <h2>${txt("Academic Reading Library")}</h2><p>${txt("Start with a recommended section, or open your own PDF on this device.")}</p></div>
      <label class="button secondary file-label">${txt("Open local PDF")}<input data-library-upload type="file" accept=".pdf,application/pdf"></label></div>
      ${libraryList()}</section>
    <section class="legacy-entry"><h2>${txt("Use a short text")}</h2><p>${txt("Create a classic text-only reading group.")}</p>
      ${act("Create group", "new")}</section></main>`;
}

const options = (chosen, includeLocal = false) => library.map(paper =>
  `<option value="${paper.id}" ${paper.id === chosen ? "selected" : ""}>${e(paper.title)}</option>`).join("")
  + (includeLocal ? `<option value="local">${txt("Import a local PDF")}</option>` : "");

function intake(index, values = {}, optional = false) {
  return `<fieldset class="member-fields" data-academic-reader><legend>${e(t("Reader {number}", { number: index }))}</legend>
    ${[["name", "Name", 60], ["goal", "Reading goal", 240], ["knowledge", "Prior knowledge", 240], ["expectation", "Personal expectation", 240]]
      .map(([name, title, limit]) => `<label class="field">${txt(title)}<input name="${name}" value="${e(values[name] || "")}" maxlength="${limit}" required></label>`).join("")}
    ${optional ? act("Remove reader", "remove-academic-reader", "quiet") : ""}</fieldset>`;
}

export function studentSetup(paper, groups = []) {
  const join = groups.filter(group => !group.simulated && !group.solo && !group.example)
    .map(group => act(group.name, "join-group", "quiet", `data-id="${e(group.id)}"`)).join("");
  return `${join ? `<div class="join-options"><h3>${txt("Join a local group")}</h3>${join}</div>` : ""}<form data-form="academic-start">
    <label class="field">${txt("Choose a paper")}<select name="paper">${options(paper)}</select></label>
    <label class="field">${txt("Reader identity")}<select id="student-identity"><option value="own">${txt("Enter a rehearsal name")}</option>
      <option value="Jamie Park">Jamie Park · ${txt("Simulated")}</option><option value="Jordan Lin">Jordan Lin · ${txt("Simulated")}</option></select></label>
    ${intake(1, { name: "Jamie Park", goal: t("Trace what supports the central claim."),
      knowledge: t("Reading research methods"), expectation: t("Identify a limitation to discuss.") })}
    <p class="small meta">${txt("Use a fictional name. Two simulated peers will join this rehearsal.")}</p>
    <button class="button primary">${txt("Begin reading")}</button></form>`;
}

export function facilitatorSetup() {
  return `<form data-form="academic-facilitator">
    <label class="field">${txt("Group name")}<input name="name" maxlength="100" required></label>
    <label class="field">${txt("Reading theme")}<input name="theme" maxlength="140" required></label>
    <label class="field">${txt("Choose a paper")}<select name="paper" id="fac-paper">${options("", true)}</select></label>
    <label class="field" id="fac-file" hidden>${txt("Import a local PDF")}<input type="file" accept=".pdf,application/pdf" name="pdf"></label>
    <label class="checkline"><input type="checkbox" name="cleared" required> ${txt("I confirm this material is cleared for local use.")}</label>
    <p>${txt("Add at least two readers and collect their goals before generating the plan.")}</p>
    <div id="academic-members">${intake(1)}${intake(2)}</div>
    <div class="button-row">${act("Add reader", "add-academic-reader")}<button class="button primary">${txt("Create academic group")}</button></div>
    </form>`;
}

export function addReader(index) {
  return intake(index, {}, true);
}

export function academicMembers(form) {
  return [...form.querySelectorAll("[data-academic-reader]")].map(fieldset =>
    Object.fromEntries([...fieldset.querySelectorAll("input")].map(input => [input.name, input.value])));
}

const captions = {
  highlight: "Highlight", note: "Personal note", bookmark: "Bookmark", evidence: "Saved evidence", discuss: "Shared PDF discussion",
};

export function readAssistantDraft(id) {
  try { return JSON.parse(sessionStorage.getItem("rs-assistant-draft:" + id)); } catch { return null; }
}

export function writeAssistantDraft(id, draft) {
  try {
    if (draft) sessionStorage.setItem("rs-assistant-draft:" + id, JSON.stringify(draft));
    else sessionStorage.removeItem("rs-assistant-draft:" + id);
  } catch {}
}

export function pdfSidebar(group, teacher) {
  const open = !teacher && [1, 2].includes(group.phase);
  return `<section class="panel academic-assistant" id="pdf-actions">
    <div class="section-head"><div><span class="eyebrow">${txt("Working with the source")}</span><h2>${txt("AI Reading Assistant")}</h2></div></div>
    ${open ? `${readAssistantDraft(group.id) ? act("Resume AI question", "resume-ai", "quiet") : ""}<p data-selection-prompt>${txt("Select text in the PDF to enable the tools below.")}</p>
      <blockquote data-pdf-selection hidden></blockquote>
      <label class="field color-field">${txt("Highlight color")}<select id="mark-color"><option value="amber">${txt("Amber")}</option>
      <option value="mint">${txt("Mint")}</option><option value="lavender">${txt("Lavender")}</option></select></label>
      <div class="button-row selection-actions">
      ${[["Highlight", "highlight"], ["Add Note", "note"], ["Save Evidence", "evidence"], ["Discuss", "discuss"], ["Ask AI", "ask"]]
        .map(([label, kind]) => act(label, "pdf-annotation", kind === "ask" ? "primary" : "secondary", `data-id="${kind}" disabled`)).join("")}</div>` : ""}
    ${group.assistant?.length ? `<div class="assistant-history">${group.assistant.slice().reverse().map(item => `<article>
      <div class="section-head"><strong>${txt(item.strategy)}</strong>${badge(item.origin)}</div>
      <p class="small"><strong>${txt("Question")}</strong> · ${e(item.question)}</p>
      <p>${e(item.data.answer)}</p>${item.data.evidence_gap ? `<p class="small meta">${txt("Evidence gap")}</p>` : ""}
      ${item.data.pages.map(page => act("Open cited page", "pdf-page", "quiet", `data-id="${page}"`)).join("")}</article>`).join("")}</div>` : ""}
    </section>${annotationNotes(group)}`;
}

export function annotationNotes(group) {
  const notes = (group.annotations || []).filter(a => a.kind !== "ask" && a.kind !== "discuss" && a.member === group.actor);
  return `<section class="panel notes-panel"><h2>${txt("Personal annotations")}</h2>
    ${notes.length ? notes.slice().reverse().map(a => `
      <article><div>${badge(captions[a.kind])} <span class="small meta">${txt("PDF page")} ${a.page}${a.evidence ? " · " + e(a.evidence) : ""}</span></div>
      ${a.text ? `<blockquote>${e(a.text)}</blockquote>` : ""}${a.note ? `<p>${e(a.note)}</p>` : ""}
      <div class="button-row">${act("Open cited page", "pdf-page", "quiet", `data-id="${a.page}"`)}
      ${a.kind === "note" && [1, 2].includes(group.phase) ? act("Edit note", "pdf-edit", "quiet", `data-id="${a.id}"`) : ""}</div>
      </article>`).join("") : `<p class="small meta">${txt("Highlights, notes, bookmarks and evidence will appear here.")}</p>`}</section>`;
}

export function pdfDiscussion(group, phase) {
  const shared = (group.annotations || []).filter(a => a.kind === "discuss" && a.phase === phase);
  const findName = id => group.members.find(m => m.id === id)?.name;
  return `<section class="panel pdf-discussion"><h2>${txt("Shared PDF discussion")}</h2>
    ${shared.length ? shared.map(item => `<article><div class="section-head">
      <strong>${e(findName(item.member))}</strong>${act("Open cited page", "pdf-page", "quiet", `data-id="${item.page}"`)}</div>
      <div class="small meta">${e(item.evidence)} · ${txt("PDF page")} ${item.page}</div>
      <blockquote>${e(item.text)}</blockquote><p>${e(item.note)}</p>
      ${(item.replies || []).map(reply => `<div class="reply"><strong>${e(findName(reply.member))}</strong><p>${e(reply.text)}</p></div>`).join("")}
      ${group.actor !== "facilitator" && item.member !== group.actor && group.phase === phase
        ? act("Reply to annotation", "reply-annotation", "quiet", `data-id="${item.id}"`) : ""}</article>`).join("")
      : `<p class="small meta">${txt("Use Discuss on a PDF selection to start a thread tied to that passage.")}</p>`}</section>`;
}

export function assistantForm(anchor, live, saved = "", draft = {}) {
  return `<form data-form="pdf-assistant" data-anchor="${e(saved)}">
    <blockquote class="excerpt-card">${e(anchor.text)}</blockquote>
    <label class="field">${txt("Teaching strategy")}<select name="strategy">${Object.keys(strategies).map(
      key => `<option value="${e(key)}" ${key === draft.strategy ? "selected" : ""}>${txt(key)}</option>`).join("")}</select></label>
    <label class="field">${txt("Your reading question")}<textarea name="question" required maxlength="1000" rows="4">${e(draft.question || "")}</textarea></label>
    ${live ? `<label class="checkline"><input name="consent" type="checkbox" required>
      ${txt("Send this excerpt and relevant reading records to the configured model.")}</label>`
    : `<p class="small meta">${txt("Demo Mode uses a template based on your selection and question.")}</p>`}
    <button class="button primary">${txt("Request reading guidance")}</button></form>`;
}

export function tour(group, teacher, hasReflection, dismissed) {
  if (!group.document) return "";
  if (dismissed) return `<div class="tour-closed">${act("Show walkthrough", "tour-show", "quiet")}</div>`;
  const items = teacher
    ? [["Review the paper and reader intake", "plan"], ["Approve the reading plan", "plan"], ["Review checkpoints and submissions", "teacher"], ["Review and export the report", "report"]]
    : [["Review the shared plan", "plan"], ["Select text, save evidence or ask AI", "read"], ["Submit your reflection", "read"], ["Compare interpretations in discussion", "discussion"], ["Open the reading report", "report"]];
  const current = teacher ? group.phase === 0 ? 1 : group.phase === 3 ? 3 : 2
    : group.phase === 3 ? 4 : hasReflection ? 3 : 1;
  return `<section class="panel walkthrough"><div class="section-head"><div><h2>${txt(teacher ? "Facilitator walkthrough" : "Student walkthrough")}</h2>
    <p>${txt(teacher ? "A two-checkpoint cycle with facilitator approval." : "Follow the source from first reading to a revised interpretation.")}</p></div>
    ${act("Skip walkthrough", "tour-hide", "quiet")}</div>
    <ol>${items.map(([label, route], index) => `<li class="${index === current ? "current-task" : ""}">
      ${index === 2 && !teacher ? `<a href="#${e(group.id)}/read" data-action="jump-reflection">${txt(label)}</a>` :
      `<a href="#${e(group.id)}/${route}">${txt(label)}</a>`}</li>`).join("")}</ol></section>`;
}
