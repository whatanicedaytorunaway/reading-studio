import { getLanguage, setLanguage, t, languageOptions } from "./i18n.js";

const browserDemo = document.documentElement.dataset.runtime === "browser";
const browserTransport = browserDemo ? await import("./pages-api.js") : null;
const app = document.querySelector("#app");
const modal = document.querySelector("#modal");
const notice = document.querySelector("#notice");
const phases = ["Planning", "Initial reading", "Post-discussion reflection", "Cycle complete"];
const nav = [
  ["plan", "Reading plan", "01"], ["read", "Read & reflect", "02"],
  ["discussion", "Group discussion", "03"], ["report", "Group report", "04"],
];
const planFields = {
  objectives: "Shared objectives", outcomes: "Intended learning outcomes", outline: "Reading outline",
  questions1: "Checkpoint 1 questions", questions2: "Checkpoint 2 questions", differences: "Different priorities",
};
const reportFields = {
  findings: "Main reading findings", perspectives: "Member perspectives", changes: "Changes after discussion",
  questions: "Open questions", directions: "Further exploration",
};
const state = { index: null, group: null, page: "home", phase: null, busy: false, route: 0 };
const escape = value => String(value ?? "").replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const e = escape;
const lines = list => list.map(v => `<li>${e(v)}</li>`).join("");
const current = list => list.at(-1);
const initials = name => name.trim().split(/\s+/).slice(0, 2).map(part => [...part][0]).join("");
const avatar = (name, n = 0) => `<span class="avatar tone-${n % 4}" aria-hidden="true">${e(initials(name))}</span>`;
const title = (kicker, heading, detail, action = "") => `<header class="page-head"><div>
  <div class="eyebrow">${e(t(kicker))}</div><h1>${e(t(heading))}</h1><p>${e(t(detail))}</p>
  </div>${action}</header>`;
const pill = (text, tone = "") => `<span class="pill ${tone}">${e(t(text))}</span>`;
const tagFor = origin => pill(origin, origin.includes("AI") ? "ai-tag" : origin.includes("approved") || origin.includes("reviewed") ? "approved" : "");
const action = (label, id, style = "secondary", extra = "") =>
  `<button type="button" class="button ${style}" data-action="${id}" ${extra}>${e(t(label))}</button>`;
const group = () => state.group;
const teacher = () => group().actor === "facilitator";
const nameOf = id => group().members.find(m => m.id === id)?.name ?? "Facilitator";
const memberIndex = id => group().members.findIndex(m => m.id === id);
const date = timestamp => timestamp ? new Intl.DateTimeFormat(getLanguage(), {
  month: "short", day: "numeric", year: "numeric", timeZone: "UTC",
}).format(new Date(timestamp)) : "—";
const link = (page, id = group().id) => `#${id}/${page}`;
const phase = () => state.phase ?? (group().phase === 3 ? 2 : Math.max(1, group().phase));
const work = () => group().phase === phase();
const ownLatest = selected => group().submissions.findLast(s => s.member === group().actor && s.phase === selected);
const cite = ref => `<button type="button" class="cite" data-action="evidence" data-id="${e(ref)}" aria-label="${e(t("View evidence {ref}", { ref }))}">${e(ref)}</button>`;
const refs = list => `<span class="refs">${list.map(cite).join("")}</span>`;
const empty = (heading, text, cta = "") => `<div class="panel empty"><h2>${e(t(heading))}</h2><p>${e(t(text))}</p>${cta}</div>`;

async function api(path, body) {
  if (browserTransport) return browserTransport.browserApi(path, body, getLanguage());
  const url = new URL(path, location.href);
  url.searchParams.set("lang", getLanguage());
  const response = await fetch(url, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || t("The request could not be completed."));
    error.status = response.status;
    throw error;
  }
  return result;
}

function showError(error, target = app) {
  const box = target.querySelector("[data-error]");
  if (box) {
    box.textContent = error.message;
    box.hidden = false;
    box.focus();
  } else {
    announce(error.message);
  }
}

let noticeTimer;
function announce(message) {
  notice.textContent = t(message);
  notice.classList.add("visible");
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => notice.classList.remove("visible"), 4500);
}

function busy(value, label = "Working…") {
  state.busy = value;
  document.body.classList.toggle("working", value);
  for (const scope of [app, modal]) {
    scope.querySelectorAll("button, select, input, textarea").forEach(control => {
      if (value && !control.disabled) {
        control.dataset.busyDisabled = "1";
        control.disabled = true;
      } else if (!value && control.dataset.busyDisabled) {
        control.disabled = false;
        delete control.dataset.busyDisabled;
      }
    });
  }
  const indicator = document.querySelector("#working-label");
  if (indicator) indicator.textContent = value ? t(label) : "";
}

function topbar() {
  const mode = state.index.mode === "live" ? "Live AI Mode" : "Demo Mode";
  return `<header class="topbar"><div class="top-inner">
    <a class="brand" href="#home"><span class="logo" aria-hidden="true"><i></i><i></i></span><span>${e(t("Reading Studio"))}</span></a>
    <div class="top-tools">${languageOptions()}<span id="working-label" role="status"></span><span class="mode"><span></span>${e(t(mode))}</span>
      ${state.group ? `<label class="role"><span>${e(t("Viewing as"))}</span><select id="actor" aria-label="${e(t("Viewing as"))}">
        <option value="facilitator"${teacher() ? " selected" : ""}>${e(t("Facilitator"))}</option>
        ${group().members.map(m => `<option value="${e(m.id)}"${group().actor === m.id ? " selected" : ""}>${e(m.name)}</option>`).join("")}
      </select></label>` : ""}
    </div></div></header>`;
}

function home() {
  const demo = state.index.groups.find(g => g.simulated);
  return `<main id="main" class="home">
    <div class="home-intro"><span class="eyebrow"><span class="dash"></span> ${e(t("Faculty discussion prototype"))}</span>
      <h1>${e(t("Theme-Based"))}<br>${e(t("Collaborative Reading"))}<span class="period">.</span></h1>
      <p>${e(t("A shared reading workspace with AI assistance for planning, evidence-based reflection, and peer discussion."))}</p>
    </div>
    <section class="feature" aria-label="${e(t("Preset demonstration"))}">
      <div class="feature-copy"><div class="eyebrow">${e(t("Simulated reading case"))}</div>
      <h2>${e(t("A Cooler Walk"))}<br>${e(t("to Class"))}</h2>
      <p>${e(t("How should a campus spend its first year of funding for shade? Three readers test different priorities against the same text."))}</p>
      <a class="button light" href="${link("plan", demo.id)}">${e(t("Load demo group"))} <span aria-hidden="true">↗</span></a></div>
      <div class="feature-art" aria-hidden="true"><div class="rings"></div><div class="paper back-paper"></div>
        <div class="paper front-paper"><span>${e(t("READING PACK"))}</span><b>${e(t("A Cooler Walk"))}<br>${e(t("to Class"))}</b><div class="paper-rule"></div><div class="paper-rule short"></div><div class="paper-rule"></div>
        <span class="paper-foot">P01 — P06</span></div>
      </div>
    </section>
    ${browserDemo ? `<p class="browser-note">${e(t("Online demo. Activity stays in this browser. Use fictional information."))}</p>` : ""}
    <section class="groups"><div class="section-head"><div><h2>${e(t("Reading groups"))}</h2><p>${e(t("Open a local rehearsal workspace or set up a group with your own text."))}</p></div>
      ${action("Create group", "new", "primary")}</div>
      <div class="group-list">${state.index.groups.map(g => `<a class="group-row" href="${link("plan", g.id)}">
        <div class="group-icon" aria-hidden="true">↳</div><div class="group-label"><strong>${e(g.name)}</strong><span>${e(g.theme)} · ${e(t("{count} readers", { count: g.count }))}${g.simulated ? " · " + e(t("Simulated")) : ""}</span></div>
        ${pill(phases[g.phase], g.phase === 3 ? "approved" : "")}<span class="arrow" aria-hidden="true">↗</span></a>`).join("")}</div>
    </section>
  </main>`;
}

function sidebar() {
  const g = group();
  return `<aside class="sidebar" aria-label="${e(t("Reading group navigation"))}">
    <a class="back-link" href="#home">${e(t("← All groups"))}</a>
    <div class="side-group"><div class="eyebrow">${e(t("Reading group"))}</div><strong>${e(g.name)}</strong>
      ${g.simulated ? pill("Simulated data", "sim") : pill("Local rehearsal")}
      ${browserDemo ? `<small class="meta">${e(t("Activity saved in this browser"))}</small>` : ""}</div>
    <nav class="side-nav" aria-label="${e(t("Workspace"))}">
      ${[...nav, ...(teacher() ? [["teacher", "Facilitator view", "↳"]] : [])].map(([id, label, icon]) =>
        `<a href="${link(id)}" ${state.page === id ? 'aria-current="page"' : ""}><span aria-hidden="true">${icon}</span>${e(t(label))}</a>`).join("")}
    </nav>
    <div class="side-cycle"><div class="eyebrow">${e(t("Reading cycle"))}</div>
      ${["Plan approval", "Initial reading", "Post-discussion reflection", "Group synthesis"].map((label, index) =>
        `<div class="cycle-step ${index < g.phase ? "done" : index === g.phase ? "active" : ""}">
          <span aria-hidden="true">${index < g.phase ? "✓" : index + 1}</span>${e(t(label))}
          ${index === g.phase ? `<span class="sr">${e(t("Current step"))}</span>` : ""}</div>`).join("")}
    </div>
    ${g.simulated && teacher() ? `<div class="side-actions">${action("Start replay", "replay", "quiet")}${action("Reset demo data", "reset", "quiet")}</div>` : ""}
  </aside>`;
}

function nextAction() {
  const g = group();
  if (g.phase === 0) return teacher()
    ? action("Review plan", "scroll-plan", "primary")
    : pill("Awaiting facilitator approval");
  if (g.phase === 3) return `<a class="button primary" href="${link("report")}">${e(t("View group report"))} <span aria-hidden="true">→</span></a>`;
  return `<a class="button primary" href="${link("read")}">${e(t("Open checkpoint"))} <span aria-hidden="true">→</span></a>`;
}

function history(records, label) {
  if (!records.length) return "";
  return `<details class="history"><summary>${e(t(label))} · ${records.length}</summary><div class="history-list">
    ${records.map((r, index) => `<div><strong>${e(t("Version {number}", { number: index + 1 }))}</strong> ${tagFor(r.origin)} <time datetime="${e(r.at)}">${date(r.at)}</time>
      ${r.approved ? pill("Approved", "approved") : ""}${action("View version", "history", "quiet", `data-index="${index}"`)}</div>`).join("")}</div></details>`;
}

function planPage() {
  const g = group();
  const plan = current(g.plans);
  const editable = teacher() && g.phase === 0;
  return title("Planning", "Reading plan", "Set shared goals and decide what the group will look for in each checkpoint.", nextAction())
    + `<section class="reading-banner"><div><span class="eyebrow">${e(t("Source pack"))}</span><h2>${e(g.title)}</h2>
      <p>${e(g.theme)} · ${e(t("{count} numbered passages", { count: g.passages.length }))}</p></div>
      <a class="button secondary" href="${link("read")}">${e(t("Open reading"))}</a></section>`
    + (!plan && !editable ? empty("Plan awaiting approval", "The facilitator will publish the goals, outline and checkpoint questions here.") : "")
    + (editable ? `<section class="panel plan-controls" id="plan-editor"><div><h2>${e(t("Draft the plan"))}</h2>
      <p>${e(t("The draft uses the source pack and intake from all {count} readers.", { count: g.members.length }))}</p></div><div class="button-row">
      ${action(plan ? "Generate new draft" : "Generate AI draft", "plan-generate", "primary")}
      ${action("Use manual starter", "plan-manual")}</div></section>` : "")
    + (plan ? `<section class="panel plan-panel"><div class="section-head"><div><h2>${e(t("Group plan"))}</h2>
      <p>${e(t(editable ? "Review the draft with the group. Use one item per line." : "Use these goals and questions to guide your reading."))}</p></div>${tagFor(plan.origin)}</div>
      ${editable ? `<form data-form="plan"><div class="plan-grid">${Object.entries(planFields).map(([key, label]) =>
        `<label class="field">${e(t(label))}<textarea name="${key}" rows="3" ${key === "differences" ? "" : "required"}>${e(plan.data[key].join("\n"))}</textarea></label>`).join("")}</div>
        <label class="field">${e(t("Approved passage IDs"))}<input name="sources" value="${e(plan.data.sources.join(", "))}" required></label>
        <div class="button-row"><button class="button secondary" value="save">${e(t("Save edits"))}</button>
        <button class="button primary" value="approve">${e(t("Approve & open checkpoint 1"))}</button></div></form>`
        : `<div class="plan-grid">${Object.entries(planFields).map(([key, label]) => plan.data[key].length
          ? `<section><h3>${e(t(label))}</h3><ul>${lines(plan.data[key])}</ul></section>` : "").join("")}</div>
          <div class="evidence-row"><strong>${e(t("Source passages"))}</strong>${refs(plan.data.sources)}</div>`}
      ${history(g.plans, "Plan history")}</section>` : "")
    + (teacher() ? `<section class="panel"><div class="section-head"><div><h2>${e(t("Reader intake"))}</h2><p>${e(t("Goals, prior knowledge and expectations captured at setup."))}</p></div></div>
        <div class="roster">${g.members.map((m, index) => `<article><header>${avatar(m.name, index)}<h3>${e(m.name)}</h3></header>
        <dl><dt>${e(t("Goal"))}</dt><dd>${e(m.goal)}</dd><dt>${e(t("Prior knowledge"))}</dt><dd>${e(m.knowledge)}</dd><dt>${e(t("Expectation"))}</dt><dd>${e(m.expectation)}</dd></dl></article>`).join("")}</div></section>` : "");
}

function tabs() {
  return `<div class="checkpoint-tabs" aria-label="${e(t("Select a checkpoint"))}">
    ${[1, 2].map(p => `<button type="button" data-action="phase" data-id="${p}" aria-label="0${p} ${e(t(phases[p]))}" aria-pressed="${phase() === p}">
      <span>0${p}</span>${e(t(phases[p]))}</button>`).join("")}</div>`;
}

function reflectionContent(s) {
  return `<dl class="reflection-content"><dt>${e(t("Interpretation"))}</dt><dd>${e(s.understanding)}</dd>
    <dt>${e(t("Question"))}</dt><dd>${e(s.question)}</dd><dt>${e(t("Reflection"))}</dt><dd>${e(s.reflection)}</dd></dl>`;
}

function readPage() {
  const g = group();
  const own = g.submissions.filter(s => s.member === g.actor && s.phase === phase());
  const latest = current(own);
  const plan = current(g.plans)?.data;
  return title("Reading workspace", "Read & reflect", "Read the source, ground your interpretation in a passage, and use feedback to test your thinking.")
    + tabs() + `<div class="reading-grid"><article class="panel article">
      <header><span class="eyebrow">${e(t("Reading material"))}</span><h2>${e(g.title)}</h2><p>${e(g.theme)} · ${e(t("{count} passages", { count: g.passages.length }))}</p></header>
      ${g.passages.map(p => `<section class="paragraph" id="para-${e(p.id)}"><span class="passage-id">${e(p.id)}</span>
        <div>${p.heading ? `<h3>${e(p.heading)}</h3>` : ""}<p>${e(p.text)}</p></div></section>`).join("")}
      <footer>${e(g.rights)} ${g.simulated ? `<a class="text-link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">${e(t("License"))}</a>` : ""}</footer></article>
      <div class="read-side">
      ${plan ? `<section class="panel prompts"><span class="eyebrow">${e(t("Checkpoint {number}", { number: "0" + phase() }))}</span><h2>${e(t("Reflection prompts"))}</h2>
        <ul>${lines(plan[`questions${phase()}`])}</ul></section>` : ""}
      ${teacher() ? empty("Reader workspace", "Switch to a reader to submit or review their reflection.", `<a class="text-link" href="${link("teacher")}">${e(t("View group progress →"))}</a>`) :
        `${phase() === 2 && ownLatest(1) ? `<details class="panel compact"><summary>${e(t("Your checkpoint 1 reflection"))}</summary>${reflectionContent(ownLatest(1))}${refs(ownLatest(1).refs)}</details>` : ""}
        ${latest ? `<section class="panel reflection-card"><div class="section-head"><div><span class="eyebrow">${e(t("Student input"))}</span><h2>${e(t("{name}’s reflection", { name: nameOf(g.actor) }))}</h2></div>${pill(latest.previous ? "Revised" : "Submitted", "approved")}</div>
          ${reflectionContent(latest)}${refs(latest.refs)}<div class="small meta">${e(latest.id)} · ${date(latest.at)}</div>
          ${work() ? `<div class="button-row">${action("Revise reflection", "revise")}${action(g.feedback[latest.id]?.length ? "Request fresh feedback" : "Get AI feedback", "feedback", "primary", `data-id="${e(latest.id)}"`)}</div>` : ""}</section>` : ""}
        ${work() && !latest ? reflectionForm() : ""}
        ${!work() && !latest ? empty("No reflection here yet", g.phase < phase() ? "Wait for the facilitator to open this checkpoint." : "There is no saved reflection for this checkpoint.") : ""}
        ${own.slice().reverse().flatMap(s => (g.feedback[s.id] || []).slice().reverse().map(record => feedbackCard(s, record, latest))).join("")}
        ${own.length > 1 ? `<details class="panel compact"><summary>${e(t("Reflection version history"))} · ${own.length}</summary>
          ${own.slice().reverse().map((s, index) => `<div class="history-version"><h3>${e(t("Version {number}", { number: own.length - index }))} · ${e(s.id)}</h3>
            <div class="small meta">${date(s.at)}${s.previous ? ` · ${e(t("Revises {id}", { id: s.previous }))}` : ""}</div>${reflectionContent(s)}${refs(s.refs)}</div>`).join("")}</details>` : ""}
        ${latest ? `<a class="button secondary full" href="${link("discussion")}">${e(t("Open group discussion"))} <span aria-hidden="true">→</span></a>` : ""}
      `}
      </div></div>`;
}

function feedbackCard(s, record, latest) {
  return `<section class="panel feedback-card"><div class="section-head"><div><span class="eyebrow">${e(t("Guidance for {id}", { id: s.id }))}</span>
    <h2>${e(t("AI reading feedback"))}</h2></div>${tagFor(record.origin)}</div>
    ${s !== latest ? `<p class="small meta">${e(t("This guidance refers to an earlier version."))}</p>` : ""}
    ${record.data.items.map(item => `<div class="feedback-item"><h3>${e(t(item.kind))}</h3><p>${e(item.text)}</p>${refs(item.refs)}</div>`).join("")}</section>`;
}

function reflectionForm(s = null) {
  return `<form data-form="reflection" class="${s ? "" : "panel"}" data-previous="${e(s?.id || "")}">
    ${s ? "" : `<span class="eyebrow">${e(t("Student input"))}</span><h2>${e(t("Your reflection"))}</h2><p>${e(t("Save a first interpretation before requesting AI feedback."))}</p>`}
    ${[["understanding", "Your interpretation", "What do you think the text is saying?"], ["question", "A question you still have", "What would you like to test or clarify?"], ["reflection", "Reflection on your reading", "What assumption or reading strategy shaped your view?"]].map(([key, label, placeholder]) =>
      `<label class="field">${e(t(label))}<textarea name="${key}" rows="3" required maxlength="650" placeholder="${e(t(placeholder))}">${e(s?.[key] || "")}</textarea></label>`).join("")}
    <fieldset class="passage-select"><legend>${e(t("Evidence from the reading"))}</legend>${group().passages.map(p =>
      `<label><input type="checkbox" name="refs" value="${e(p.id)}"${s?.refs.includes(p.id) ? " checked" : ""}><span>${e(p.id)}</span></label>`).join("")}</fieldset>
    <button class="button primary">${e(t(s ? "Save revision" : "Save reflection"))}</button>
    </form>`;
}

function discussionPage() {
  const g = group();
  const accessible = teacher() || ownLatest(phase());
  const posts = g.posts.filter(p => p.phase === phase());
  const authors = g.members.map(m => ({
    member: m, records: g.submissions.filter(s => s.member === m.id && s.phase === phase()),
  }));
  return title("Peer exchange", "Group discussion", "Compare interpretations and use replies to surface what the group sees differently.",
    teacher() ? `<a class="button secondary" href="${link("teacher")}">${e(t("View progress"))}</a>` : "")
    + tabs()
    + (!accessible ? empty("Submit before viewing peer reflections", "Save your own interpretation for this checkpoint to open the discussion.", `<a class="button primary" href="${link("read")}">${e(t("Go to reading"))}</a>`)
      : `<div class="discussion-layout"><div class="thread-list">
        ${authors.filter(({ records }) => records.length).map(({ member, records }) => {
          const s = current(records);
          return `<article class="panel thread"><header>${avatar(member.name, memberIndex(member.id))}
            <div><h2>${e(member.name)}</h2><span class="small meta">${e(s.id)} · ${date(s.at)}${s.previous ? " · " + e(t("Revised")) : ""}</span></div></header>
            ${reflectionContent(s)}${refs(s.refs)}
            ${records.length > 1 ? `<details class="previous"><summary>${e(t("Earlier versions"))} · ${records.length - 1}</summary>
              ${records.slice(0, -1).map(r => `<div class="history-version"><h3>${e(r.id)}</h3>${reflectionContent(r)}${refs(r.refs)}</div>`).join("")}</details>` : ""}
            <div class="replies"><h3>${e(t("Replies"))}</h3>${posts.filter(p => records.some(r => r.id === p.target)).map(p =>
              `<div class="reply"><div>${avatar(nameOf(p.member), memberIndex(p.member))}<strong>${e(nameOf(p.member))}</strong>
              <span class="small meta">${e(p.id)} · ${e(t("on {id}", { id: p.target }))} · ${date(p.at)}</span></div><p>${e(p.text)}</p></div>`).join("") ||
              `<p class="small meta">${e(t("No replies yet."))}</p>`}
              ${!teacher() && work() && member.id !== g.actor ? action("Reply to reflection", "reply", "secondary", `data-id="${e(s.id)}"`) : ""}</div></article>`;
        }).join("") || empty("Discussion will appear here", "Reflections open the peer exchange.")}
        </div><aside class="panel participation"><span class="eyebrow">${e(t("Checkpoint {number}", { number: "0" + phase() }))}</span><h2>${e(t("Participation"))}</h2>
        ${g.members.map((m, i) => {
          const count = g.progress[m.id][phase()].count;
          return `<div>${avatar(m.name, i)}<span><strong>${e(m.name)}</strong><small>${e(count ? t(count === 1 ? "{count} saved version" : "{count} saved versions", { count }) : t("Awaiting reflection"))}</small></span></div>`;
        }).join("")}</aside></div>`);
}

function teacherPage() {
  const g = group();
  const open = g.phase === 1 || g.phase === 2;
  const waiting = open ? g.members.filter(m => !g.progress[m.id][g.phase].count).map(m => m.name) : [];
  const needsReply = g.phase === 1 && !g.posts.some(p => p.phase === 1);
  let next = "";
  if (open) {
    next = waiting.length ? t("Waiting for {names}.", { names: new Intl.ListFormat(getLanguage()).format(waiting) })
      : needsReply ? "The group needs at least one peer reply before checkpoint 2."
      : g.phase === 1 ? "All readers submitted and a peer reply is recorded." : "All readers submitted their post-discussion reflection.";
  }
  return title("Facilitator", "Group progress", "Review saved submissions and control when the group moves to the next checkpoint.")
    + `<section class="reading-banner"><div><span class="eyebrow">${e(t("Current stage"))}</span><h2>${e(t(phases[g.phase]))}</h2>
      <p>${e(t(next || (g.phase === 3 ? "Both checkpoints are complete. Review the group’s synthesis." : "Approve the reading plan to open checkpoint 1.")))}</p></div>
      ${open ? action(g.phase === 1 ? "Open checkpoint 2" : "Close reading cycle", "advance", "primary", waiting.length || needsReply ? "disabled" : "") : nextAction()}</section>
      <section class="panel"><div class="section-head"><div><h2>${e(t("Checkpoint records"))}</h2><p>${e(t("Saved versions and latest submission date per reader."))}</p></div></div>
        <div class="table-scroll"><table><thead><tr><th scope="col">${e(t("Reader"))}</th><th scope="col">${e(t("01 · Initial reading"))}</th><th scope="col">${e(t("02 · Post-discussion reflection"))}</th></tr></thead>
        <tbody>${g.members.map((m, i) => `<tr><th scope="row"><span class="table-person">${avatar(m.name, i)}${e(m.name)}</span></th>
          ${[1, 2].map(p => { const entry = g.progress[m.id][p]; return `<td>${pill(entry.count ? "Submitted" : "Pending", entry.count ? "approved" : "")}
            <div class="small meta cell-meta">${e(entry.count ? t(entry.count === 1 ? "{count} version" : "{count} versions", { count: entry.count }) + " · " + date(entry.last) : t("No submission"))}</div></td>`; }).join("")}</tr>`).join("")}
        </tbody></table></div></section>
      <section class="panel"><div class="section-head"><div><h2>${e(t("Review records"))}</h2><p>${e(t("Inspect what readers wrote and identify gaps before approving the group report."))}</p></div></div>
      <div class="button-row"><a class="button secondary" href="${link("discussion")}">${e(t("Review discussions"))}</a>
      <a class="button secondary" href="${link("report")}">${e(t("Open group report"))}</a></div></section>`;
}

function reportDisplay(report) {
  return `<div class="report-sections">${Object.entries(reportFields).map(([key, label]) => `<section><h3>${e(t(label))}</h3>
    ${report[key].map(note => `<div class="report-note">${note.member ? `<strong>${e(nameOf(note.member))}</strong>` : ""}
      <p>${e(note.text)}</p>${refs(note.refs)}</div>`).join("")}</section>`).join("")}</div>`;
}

function reportForm(record) {
  return `<form data-form="report">
    <p>${e(t("Review every claim and its evidence with the group. Use comma-separated passage, submission or reply IDs."))}</p>
    ${Object.entries(reportFields).map(([section, label]) => `<fieldset class="report-field" data-section="${section}"><legend>${e(t(label))}</legend>
      ${record.data[section].map((note, index) => `<div class="note-edit" data-member="${e(note.member || "")}">
        <label class="field">${note.member ? e(nameOf(note.member)) : e(t("Entry {number}", { number: index + 1 }))}
        <textarea name="text" rows="3" maxlength="3200" required>${e(note.text)}</textarea></label>
        <label class="field">${e(t("Evidence IDs"))}<input name="refs" required value="${e(note.refs.join(", "))}"></label>
        ${note.member ? "" : action("Remove entry", "note-remove", "quiet")}</div>`).join("")}
      ${["changes", "perspectives"].includes(section) ? "" : action("Add entry", "note-add", "secondary")}</fieldset>`).join("")}
    <label class="checkline"><input type="checkbox" name="reviewed"> ${e(t("The group reviewed the evidence and confirmed that differing views are represented."))}</label>
    <div class="button-row"><button class="button secondary" value="save">${e(t("Save report edits"))}</button>
    <button class="button primary" value="approve">${e(t("Approve report"))}</button></div></form>`;
}

function reportPage() {
  const g = group();
  const report = current(g.reports);
  const approved = g.reports.findLast(r => r.approved);
  const plan = current(g.plans);
  const base = title("Synthesis", "Group reading report", "Review the group’s findings, disagreements and changes in understanding.");
  if (g.phase !== 3) return base + empty("The cycle is still open", "Close both checkpoints to draft the synthesis from all group submissions and replies.",
    teacher() ? `<a class="button primary" href="${link("teacher")}">${e(t("View progress"))}</a>` : "");
  const exportHref = format => browserDemo ? "#download" : `/api/groups/${g.id}/export.${format}?lang=${getLanguage()}`;
  const exports = approved && teacher() ? `<div class="button-row"><a class="button primary" href="${exportHref("md")}" data-export="md" download>${e(t("Export Markdown"))} ↓</a>
    <a class="button secondary" href="${exportHref("txt")}" data-export="txt" download>${e(t("Export text"))} ↓</a></div>` : "";
  return base + `${teacher() ? `<section class="reading-banner"><div><span class="eyebrow">${e(t("Report review"))}</span>
    <h2>${e(t(report?.approved ? "Approved synthesis" : report ? "Draft awaiting review" : "Ready to synthesize"))}</h2>
    <p>${e(t(approved && !report?.approved ? "Exports use the last approved version." : "Draws on both checkpoints and recorded peer replies."))}</p></div>${exports}</section>
    <div class="button-row report-tools">${action(report ? "Generate new AI draft" : "Generate group report", "report-generate", "primary")}
      ${action("Use manual starter", "report-manual")}${report?.approved ? action("Edit approved report", "edit-report") : ""}</div>` : ""}
    ${report ? `<section class="panel"><div class="section-head"><div><h2>${e(g.name)}</h2><p>${e(g.title)} · ${e(t("{count} readers", { count: g.members.length }))}</p></div>${tagFor(report.origin)}</div>
      <div class="objectives"><h3>${e(t("Shared learning objectives"))}</h3><ul>${lines(plan.data.objectives)}</ul></div>
      ${teacher() && !report.approved ? reportForm(report) : reportDisplay(report.data)}
      ${history(g.reports, "Report history")}</section>`
      : empty("Report unavailable", teacher() ? "Generate a draft or start from an editable scaffold." : "The facilitator will publish the reviewed synthesis here.")}`;
}

const errorBox = `<div class="error" data-error tabindex="-1" role="alert" hidden></div>`;

function render() {
  const views = { plan: planPage, read: readPage, discussion: discussionPage, report: reportPage, teacher: teacherPage };
  if (group() && state.page === "teacher" && !teacher()) state.page = "plan";
  app.innerHTML = topbar() + (group()
    ? `<div class="workspace">${sidebar()}<main id="main" class="work-main" tabindex="-1">${errorBox}${views[state.page]()}</main></div>`
    : home());
  document.documentElement.lang = getLanguage();
  document.querySelector(".skip").textContent = t("Skip to content");
  document.title = `${group() ? t(state.page === "teacher" ? "Facilitator view" : nav.find(n => n[0] === state.page)[1]) + " | " : ""}${t("Reading Studio")}`;
}

async function route({ retainScroll = false } = {}) {
  const key = ++state.route;
  const [id, page] = (location.hash.slice(1) || "home").split("/");
  const oldGroup = group();
  if (modal.open) modal.close();
  try {
    const index = await api("/api/groups");
    const selected = index.groups.some(g => g.id === id);
    const next = selected ? await api(`/api/groups/${id}`) : null;
    if (key !== state.route) return;
    state.index = index;
    state.group = next;
    if (oldGroup?.id !== next?.id) state.phase = null;
    state.page = next ? [...nav.map(n => n[0]), "teacher"].includes(page) ? page : "plan" : "home";
    render();
    if (!retainScroll) window.scrollTo(0, 0);
  } catch (error) {
    if (key === state.route) app.innerHTML = `<main id="main" class="loading"><h1>${e(t("Workspace unavailable"))}</h1><p>${e(error.message)}</p><a href="/">${e(t("Reload Reading Studio"))}</a></main>`;
  }
}

function dialog(titleText, body, description = "") {
  modal.innerHTML = `<div class="dialog-inner"><header><div><h2 id="modal-title">${e(t(titleText))}</h2>
    ${description ? `<p>${e(t(description))}</p>` : ""}</div><button type="button" class="close" data-action="close" aria-label="${e(t("Close dialog"))}">×</button></header>
    ${errorBox}${body}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}

function evidence(id) {
  const g = group();
  const passage = g.passages.find(p => p.id === id);
  const submission = g.submissions.find(s => s.id === id);
  const post = g.posts.find(p => p.id === id);
  if (passage) {
    dialog(`${id}${passage.heading ? " · " + passage.heading : ""}`, `<p class="evidence-text">${e(passage.text)}</p>
      <p class="small meta">${e(g.title)} · ${e(g.rights)}</p>`, "Reading material");
  } else if (submission) {
    dialog(`${id} · ${nameOf(submission.member)}`, reflectionContent(submission) + refs(submission.refs), `${t("Student input")} · ${t(phases[submission.phase])} · ${date(submission.at)}`);
  } else if (post) {
    dialog(`${id} · ${nameOf(post.member)}`, `<p class="evidence-text">${e(post.text)}</p><p>${e(t("Reply"))} ${cite(post.target)}</p>`, `${t("Peer discussion")} · ${date(post.at)}`);
  } else {
    announce("This record is available after the corresponding reader checkpoint.");
  }
}

function personFields(index) {
  return `<fieldset class="member-fields"><legend>${e(t("Reader {number}", { number: index }))}</legend>
    <label class="field">${e(t("Name"))}<input name="member-name" maxlength="60" required></label>
    <label class="field">${e(t("Reading goal"))}<input name="goal" maxlength="240" required></label>
    <label class="field">${e(t("Prior knowledge"))}<input name="knowledge" maxlength="240" required></label>
    <label class="field">${e(t("Personal expectation"))}<input name="expectation" maxlength="240" required></label>
    ${index > 2 ? action("Remove reader", "remove-member", "quiet") : ""}</fieldset>`;
}

function newGroup() {
  dialog("Create a reading group", `<form data-form="new">
    <label class="field">${e(t("Group name"))}<input name="name" maxlength="100" required></label>
    <label class="field">${e(t("Reading theme"))}<input name="theme" maxlength="140" required></label>
    <label class="field">${e(t("Reading title"))}<input name="title" maxlength="120" required></label>
    <label class="field">${e(t("Reading material"))}<textarea name="text" rows="5" maxlength="22000" required placeholder="${e(t("Leave a blank line between passages."))}"></textarea></label>
    <label class="field">${e(t("Source and permission note"))}<input name="rights" maxlength="400" required placeholder="${e(t("Author, edition or license"))}"></label>
    <label class="checkline"><input type="checkbox" name="cleared" required> ${e(t("I confirm this material is cleared for local use."))}</label>
    <div id="members">${personFields(1)}${personFields(2)}</div>
    <div class="button-row">${action("Add reader", "add-member")}<button class="button primary">${e(t("Create group"))}</button></div>
    </form>`, "Use fictional names and enter a short text approved for this rehearsal.");
}

async function mutate(name, body = {}, done = "", target = app, label = "Saving…", nextPage = "") {
  if (state.busy) return;
  const g = group();
  const routeAtStart = state.route;
  busy(true, label);
  try {
    const updated = await api(`/api/groups/${g.id}/action`, {
      ...body, action: name, actor: g.actor, revision: g.revision,
    });
    if (state.route !== routeAtStart || group()?.id !== g.id) return;
    state.group = updated;
    if (modal.open) modal.close();
    if (name === "advance" || name === "demo.reset" || name === "plan.approve") state.phase = null;
    if (nextPage && state.page !== nextPage) location.hash = link(nextPage);
    else render();
    if (done) announce(done);
  } catch (error) {
    if (state.route === routeAtStart) {
      const message = name === "feedback.generate"
        ? new Error(`${error.message} ${t("Your reflection is already saved.")}`)
        : error;
      showError(message, target);
    }
  } finally {
    busy(false);
  }
}

function splitLines(value) {
  return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

function splitRefs(value) {
  return value.split(/[\s,，、]+/).map(id => id.trim().toUpperCase()).filter(Boolean);
}

function downloadBrowserReport(format) {
  try {
    const content = browserTransport.browserExport(group().id, getLanguage(), format === "txt");
    const type = format === "txt" ? "text/plain;charset=utf-8" : "text/markdown;charset=utf-8";
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `reading-report-${group().id}.${format}`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    showError(error);
  }
}

document.addEventListener("click", event => {
  const download = event.target.closest("[data-export]");
  if (browserDemo && download) {
    event.preventDefault();
    downloadBrowserReport(download.dataset.export);
    return;
  }
  const button = event.target.closest("[data-action]");
  if (!button || state.busy) return;
  const { action: id, id: value } = button.dataset;
  if (id === "close") modal.close();
  if (id === "new") newGroup();
  if (id === "evidence") evidence(value);
  if (id === "scroll-plan") document.querySelector("#plan-editor")?.scrollIntoView({ behavior: "smooth" });
  if (id === "phase") {
    state.phase = Number(value);
    render();
    document.querySelector(`[data-action="phase"][data-id="${value}"]`)?.focus();
  }
  if (id === "add-member" || id === "remove-member") {
    const members = document.querySelector("#members");
    if (id === "add-member" && members.children.length < 8) {
      members.insertAdjacentHTML("beforeend", personFields(members.children.length + 1));
      members.lastElementChild.querySelector("input").focus();
    } else if (id === "remove-member") {
      button.closest("fieldset").remove();
    }
    [...members.children].forEach((child, index) => child.querySelector("legend").textContent = t("Reader {number}", { number: index + 1 }));
    modal.querySelector('[data-action="add-member"]').disabled = members.children.length >= 8;
  }
  if (id === "replay" || id === "reset") {
    const replay = id === "replay";
    dialog(replay ? "Start a fresh replay?" : "Restore the completed demo?", `<p>${e(t("This replaces the current preset workspace. Other reading groups are kept."))}</p>
      <div class="button-row">${action("Cancel", "close")}${action(replay ? "Start fresh replay" : "Restore demo data", replay ? "replay-confirm" : "reset-confirm", "primary")}</div>`);
  }
  if (id === "replay-confirm" || id === "reset-confirm") mutate("demo.reset", { replay: id === "replay-confirm" }, "Demo workspace updated.", modal, "Restoring demo…", "plan");
  if (id === "advance") mutate("advance", {}, "Reading stage updated.");
  if (id === "plan-generate") mutate("plan.generate", {}, "Draft plan saved.", app, "Drafting the reading plan…");
  if (id === "plan-manual") mutate("plan.manual", {}, "Manual starter saved.");
  if (id === "feedback") mutate("feedback.generate", { submission: value }, "Feedback saved.", app, "Requesting feedback…");
  if (id === "report-generate") mutate("report.generate", {}, "Group report draft saved.", app, "Drafting the group report…");
  if (id === "report-manual") mutate("report.manual", {}, "Manual report starter saved.");
  if (id === "edit-report") mutate("report.save", { data: current(group().reports).data }, "Review copy opened.");
  if (id === "revise") dialog("Revise your reflection", reflectionForm(ownLatest(phase())), "A new saved version preserves your previous interpretation.");
  if (id === "reply") dialog(t("Reply to {name}", { name: nameOf(group().submissions.find(s => s.id === value).member) }), `<form data-form="reply" data-target="${e(value)}">
    <label class="field">${e(t("Your reply"))}<textarea name="text" rows="4" maxlength="1000" required placeholder="${e(t("Ask a question, offer a counterexample, or point to a passage."))}"></textarea></label>
    <button class="button primary">${e(t("Post reply"))}</button></form>`, t("Peer reflection {id}", { id: value }));
  if (id === "history") {
    const isPlan = state.page === "plan";
    const record = (isPlan ? group().plans : group().reports)[Number(button.dataset.index)];
    const body = isPlan
      ? Object.entries(planFields).map(([key, label]) => `<h3>${e(t(label))}</h3><ul>${lines(record.data[key])}</ul>`).join("") + refs(record.data.sources)
      : reportDisplay(record.data);
    dialog(t(isPlan ? "Plan version {number}" : "Report version {number}", { number: Number(button.dataset.index) + 1 }), body, `${t(record.origin)} · ${date(record.at)}`);
  }
  if (id === "note-add") {
    button.insertAdjacentHTML("beforebegin", `<div class="note-edit" data-member=""><label class="field">${e(t("New entry"))}<textarea name="text" rows="3" required maxlength="3200"></textarea></label>
      <label class="field">${e(t("Evidence IDs"))}<input name="refs" required></label>${action("Remove entry", "note-remove", "quiet")}</div>`);
    button.closest("form").dataset.edited = "1";
    button.previousElementSibling.querySelector("textarea").focus();
  }
  if (id === "note-remove") {
    button.closest("form").dataset.edited = "1";
    button.closest(".note-edit").remove();
  }
});

document.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.target;
  if (state.busy) return;
  const data = new FormData(form);
  const target = modal.contains(form) ? modal : app;
  const approval = event.submitter?.value === "approve";
  if (form.dataset.form === "new") {
    const values = Object.fromEntries(data);
    values.cleared = data.has("cleared");
    values.members = data.getAll("member-name").map((name, index) => ({
      name, goal: data.getAll("goal")[index], knowledge: data.getAll("knowledge")[index], expectation: data.getAll("expectation")[index],
    }));
    busy(true, "Creating the group…");
    try {
      const result = await api("/api/groups", values);
      modal.close();
      location.hash = link("plan", result.id);
      announce("Reading group created.");
    } catch (error) {
      showError(error, modal);
    } finally {
      busy(false);
    }
  }
  if (form.dataset.form === "reflection") {
    await mutate("reflection.save", {
      phase: phase(), previous: form.dataset.previous || null, understanding: data.get("understanding"),
      question: data.get("question"), reflection: data.get("reflection"), refs: data.getAll("refs"),
    }, form.dataset.previous ? "Revision saved. Previous versions are available below." : "Reflection saved. You can now request AI feedback.", target);
  }
  if (form.dataset.form === "plan") {
    const plan = Object.fromEntries(Object.keys(planFields).map(key => [key, splitLines(data.get(key))]));
    plan.sources = splitRefs(data.get("sources"));
    await mutate(approval ? "plan.approve" : "plan.save", { data: plan },
      approval ? "Plan approved. Checkpoint 1 is open." : "Plan edits saved.");
  }
  if (form.dataset.form === "reply") {
    await mutate("discussion.reply", { phase: phase(), target: form.dataset.target, text: data.get("text") }, "Reply posted.", target);
  }
  if (form.dataset.form === "report") {
    const report = Object.fromEntries([...form.querySelectorAll("[data-section]")].map(section => [
      section.dataset.section,
      [...section.querySelectorAll(".note-edit")].map(note => ({
        text: note.querySelector("textarea").value, refs: splitRefs(note.querySelector("input").value),
        ...(note.dataset.member ? { member: note.dataset.member } : {}),
      })),
    ]));
    await mutate(approval ? "report.approve" : "report.save", { data: report, reviewed: data.has("reviewed") },
      approval ? "Group report approved. Exports are ready." : "Report edits saved.");
  }
});

function hasUnsavedInput() {
  return [...app.querySelectorAll("form")].some(form => form.dataset.edited || [...form.elements].some(field =>
    field.type === "checkbox" ? field.checked !== field.defaultChecked
      : field.matches("input, textarea") && field.value !== field.defaultValue
  ));
}

document.addEventListener("change", async event => {
  if (event.target.id === "language" && !state.busy) {
    if (hasUnsavedInput()) {
      event.target.value = getLanguage();
      announce("Save your edits before switching languages.");
      return;
    }
    setLanguage(event.target.value);
    busy(true);
    try {
      await route({ retainScroll: true });
      document.querySelector("#language")?.focus();
    } finally {
      busy(false);
    }
    return;
  }
  if (event.target.id !== "actor" || state.busy) return;
  const g = group();
  const routeAtStart = state.route;
  const actor = event.target.value;
  busy(true, "Switching reader…");
  try {
    const updated = await api(`/api/groups/${g.id}/actor`, { actor });
    if (state.route !== routeAtStart) {
      await route({ retainScroll: true });
      return;
    }
    state.group = updated;
    if (state.page === "teacher" && actor !== "facilitator") location.hash = link("read");
    else render();
    document.querySelector("#actor")?.focus();
  } catch (error) {
    event.target.value = g.actor;
    showError(error);
  } finally {
    busy(false);
  }
});

modal.addEventListener("close", () => {
  if (!modal.open) modal.replaceChildren();
});

window.addEventListener("hashchange", () => {
  if (location.hash !== "#main") route();
});
document.querySelector(".skip").addEventListener("click", event => {
  event.preventDefault();
  const main = document.querySelector("#main");
  main.setAttribute("tabindex", "-1");
  main.focus();
});
route();
