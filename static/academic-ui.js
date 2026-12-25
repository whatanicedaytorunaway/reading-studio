import { library, localized, pdfUrl, strategies } from "./academic.js?edition=reader3b";
import { t } from "./i18n.js?edition=reader3b";

export const e = value => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const txt = key => e(t(key));
export const act = (label, id, style = "secondary", extra = "") =>
  `<button type="button" class="button ${style}" data-action="${id}" ${extra}>${txt(label)}</button>`;
export const badge = key => `<span class="pill">${txt(key)}</span>`;

export function libraryList() {
  return `<div class="paper-list">${library.map(paper => `
    <article class="paper-card">
      <p class="paper-discipline">${e(localized(paper.category))}</p>
      <h3><a href="#paper/${paper.id}">${e(paper.title)}</a></h3>
      <p class="paper-authors">${e(paper.authors)} · ${paper.year} · ${e(paper.journal)}</p>
      <div class="paper-actions"><a class="button secondary" href="#paper/${paper.id}">${txt("Open PDF")}</a>
        <details class="paper-details"><summary>${txt("Paper details")}</summary>
          <p>${e(localized(paper.description))}</p><dl>
          <dt>${txt("Reading difficulty")}</dt><dd>${e(localized(paper.difficulty))}</dd>
          <dt>${txt("Recommended background")}</dt><dd>${e(localized(paper.background))}</dd>
          <dt>${txt("Suggested sections")}</dt><dd>${paper.sections.slice(0, 3).map(s => `${e(localized(s.name))} · p. ${s.page}`).join(" · ")}</dd>
          <dt>${txt("Discussion prompt")}</dt><dd>${e(localized(paper.question))}</dd></dl>
          <div class="button-row"><a class="text-link" href="${e(paper.source)}" target="_blank" rel="noreferrer">${txt("Publisher")}</a>
          <a href="${e(paper.license_url)}" target="_blank" rel="noreferrer">${e(paper.license)}</a>
          <a href="${pdfUrl(paper.id)}" download>${txt("Download PDF")}</a></div></details></div>
    </article>`).join("")}</div>`;
}

export function academicHome(groups, browserDemo, demoId) {
  const active = groups.filter(g => !g.simulated && !g.example);
  return `<main id="main" class="home academic-home">
    <header class="home-intro"><h1>${txt("Collaborative reading")}</h1>
      <p>${txt("Read a paper, compare interpretations, and revisit your own.")}</p></header>
    <section class="entry-grid" data-tour-roles aria-label="${txt("Choose a role")}">
      <article class="entry-card student-entry"><h2>${txt("Student")}</h2>
        <p>${txt("Read a paper with two simulated peers.")}</p>
        ${act("Start reading", "start-student", "primary")}</article>
      <article class="entry-card"><h2>${txt("Facilitator")}</h2>
        <p>${txt("Set the reading plan and review submissions.")}</p>
        ${act("Manage groups", "start-facilitator")}</article>
      <article class="entry-card"><h2>${txt("Completed example")}</h2>
        <p>${txt("See an annotated paper and the final report.")}</p>
        ${act("Open academic example", "academic-example")}</article>
    </section>
    ${active.length ? `<section class="groups"><div class="section-head"><h2>${txt("Your reading groups")}</h2></div>
      <div class="group-list">${active.map(g => `<a class="group-row" href="#${e(g.id)}/${g.solo ? "read" : "plan"}">
        <div class="group-label"><strong>${e(g.name)}</strong><span>${e(g.title)}</span></div>
        <span class="group-role">${txt(g.solo ? "Student" : "Facilitator")}</span><span aria-hidden="true">›</span></a>`).join("")}</div></section>` : ""}
    <section class="academic-library" id="library"><div class="section-head"><h2>${txt("Academic Reading Library")}</h2>
      <label class="button secondary file-label">${txt("Open local PDF")}<input data-library-upload type="file" accept=".pdf,application/pdf"></label></div>
      ${libraryList()}</section>
    <footer class="home-foot"><p>${txt(browserDemo ? "Demo AI · activity saved in this browser" : "Local workspace")}</p>
      <details class="extra-sources"><summary>${txt("Text-only workspaces")}</summary>
        <div class="button-row"><a class="text-link" href="#${e(demoId)}/plan">${txt("Load demo group")}</a>${act("Create group", "new", "quiet")}</div></details>
    </footer></main>`;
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
  return `<form data-form="academic-start">
    <label class="field">${txt("Choose a paper")}<select name="paper">${options(paper)}</select></label>
    <details class="identity-options"><summary>${txt("Use a sample identity")}</summary>
    <label class="field">${txt("Reader identity")}<select id="student-identity"><option value="own">${txt("Enter a rehearsal name")}</option>
      <option value="Jamie Park">Jamie Park · ${txt("Simulated")}</option><option value="Jordan Lin">Jordan Lin · ${txt("Simulated")}</option></select></label></details>
    ${intake(1, { name: "Jamie Park", goal: t("Trace what supports the central claim."),
      knowledge: t("Reading research methods"), expectation: t("Identify a limitation to discuss.") })}
    <div class="form-footer"><span class="small meta">${txt("Use a fictional name.")}</span>
      <button class="button primary">${txt("Begin reading")}</button></div></form>
    ${join ? `<details class="join-options"><summary>${txt("Join a local group")}</summary>${join}</details>` : ""}`;
}

export function facilitatorSetup() {
  return `<form data-form="academic-facilitator">
    <label class="field">${txt("Group name")}<input name="name" maxlength="100" required></label>
    <label class="field">${txt("Reading theme")}<input name="theme" maxlength="140" required></label>
    <label class="field">${txt("Choose a paper")}<select name="paper" id="fac-paper">${options("", true)}</select></label>
    <label class="field" id="fac-file" hidden>${txt("Import a local PDF")}<input type="file" accept=".pdf,application/pdf" name="pdf"></label>
    <label class="checkline"><input type="checkbox" name="cleared" required> ${txt("I confirm this material is cleared for local use.")}</label>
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

export function selectionToolbar() {
  return `<div class="selection-bar" data-selection-bar>
    <p data-selection-prompt>${txt("Select text to annotate or ask AI.")}</p>
    <div class="selection-live" data-selection-live hidden><span class="selection-page" data-selection-page></span>
      <div class="selection-actions" aria-label="${txt("Selection tools")}">
        ${act("Highlight", "pdf-annotation", "secondary", 'data-id="highlight" disabled')}
        ${act("Add Note", "pdf-annotation", "quiet", 'data-id="note" disabled')}
        ${act("Save Evidence", "pdf-annotation", "quiet", 'data-id="evidence" disabled')}
        ${act("Discuss", "pdf-annotation", "quiet", 'data-id="discuss" disabled')}
        ${act("Ask AI", "pdf-annotation", "primary", 'data-id="ask" disabled')}
        <label class="mark-color"><span class="sr">${txt("Highlight color")}</span><select id="mark-color" aria-label="${txt("Highlight color")}">
          <option value="amber">${txt("Amber")}</option><option value="mint">${txt("Mint")}</option>
          <option value="lavender">${txt("Lavender")}</option></select></label>
      </div>
    </div></div>`;
}

export function assistantPanel(group, teacher) {
  const turns = group.assistant || [];
  const open = !teacher && [1, 2].includes(group.phase);
  return `<section class="academic-assistant" id="pdf-actions">
    <h2>${txt("AI Reading Assistant")}</h2>
    <blockquote class="selection-excerpt" data-pdf-selection hidden></blockquote>
    ${open && readAssistantDraft(group.id) ? act("Resume AI question", "resume-ai", "secondary") : ""}
    ${turns.length ? `<div class="assistant-history">${turns.slice().reverse().map(item => `<article>
      <div class="section-head"><strong>${txt(item.strategy)}</strong>${badge(item.origin)}</div>
      <p class="assistant-question">${e(item.question)}</p>
      <p>${e(item.data.answer)}</p>${item.data.evidence_gap ? `<p class="small meta">${txt("Evidence gap")}</p>` : ""}
      ${item.data.pages.map(page => act("Open cited page", "pdf-page", "quiet", `data-id="${page}"`)).join("")}</article>`).join("")}</div>`
      : `<p class="small meta">${txt("Questions about PDF selections appear here.")}</p>`}
    </section>`;
}

export function annotationNotes(group) {
  const notes = (group.annotations || []).filter(a => a.kind !== "ask" && a.kind !== "discuss" && a.member === group.actor);
  return `<section class="notes-panel"><h2>${txt("Personal annotations")}</h2>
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
  return `<section class="pdf-discussion"><h2>${txt("Shared PDF discussion")}</h2>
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
    <div class="excerpt-context"><span>${txt("PDF page")} ${anchor.page}</span><blockquote class="excerpt-card">${e(anchor.text)}</blockquote></div>
    <label class="field">${txt("Teaching strategy")}<select name="strategy">${Object.keys(strategies).map(
      key => `<option value="${e(key)}" ${key === draft.strategy ? "selected" : ""}>${txt(key)}</option>`).join("")}</select></label>
    <label class="field">${txt("Your reading question")}<textarea name="question" required maxlength="1000" rows="4">${e(draft.question || "")}</textarea></label>
    ${live ? `<label class="checkline"><input name="consent" type="checkbox" required>
      ${txt("Send this excerpt and relevant reading records to the configured model.")}</label>`
    : ""}
    <button class="button primary">${txt("Request reading guidance")}</button></form>`;
}
