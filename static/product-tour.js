import { t } from "./i18n.js?edition=reader3b";

const scope = new URL("../", import.meta.url).pathname;
const storageKey = "reading-studio-tour-v1:" + scope;
const workflows = {
  student: ["role", "paper", "intake", "select", "ask", "reflect", "discuss", "phase2", "reconsider", "finish", "report"],
  facilitator: ["role", "setup", "draft", "approve", "progress"],
};
const destinations = {
  select: "read", ask: "read", reflect: "read", discuss: "discussion", phase2: "discussion",
  reconsider: "read", finish: "discussion", report: "report", draft: "plan", approve: "plan", progress: "teacher",
};
const between = (value, low, high) => Math.min(Math.max(value, low), Math.max(low, high));

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && ["active", "paused", "skipped", "done"].includes(saved.status)
        && workflows[saved.role]?.includes(saved.step)) return saved;
  } catch {}
  return { status: "active", role: "student", step: "role", group: null, actor: null };
}

function visible(selector) {
  return [...document.querySelectorAll(selector)].find(element => element.getClientRects().length
    && !element.closest("[hidden]") && !element.disabled);
}

export function createProductTour({ app, modal, view, activatePanel, resumeGroup, notify }) {
  let progress = readProgress();
  let frame = 0;
  let target;
  let lastScroll;
  let labelSignature = "";
  let retainedDescription = null;

  const overlay = document.createElement("div");
  overlay.className = "product-tour";
  const nativePopover = typeof overlay.showPopover === "function";
  if (nativePopover) overlay.setAttribute("popover", "manual");
  overlay.hidden = true;
  overlay.innerHTML = `<div class="tour-spotlight" aria-hidden="true"></div>
    <aside class="tour-bubble" aria-label="Reading Studio" aria-live="polite">
      <div class="tour-bubble-header"><span data-tour-progress></span><button type="button" data-tour-exit></button></div>
      <h2 data-tour-title></h2><p id="product-tour-description"></p>
      <button type="button" data-tour-skip></button>
    </aside>`;
  const spotlight = overlay.firstElementChild;
  const bubble = overlay.lastElementChild;
  const counter = bubble.querySelector("[data-tour-progress]");
  const heading = bubble.querySelector("[data-tour-title]");
  const description = bubble.querySelector("p");
  const exit = bubble.querySelector("[data-tour-exit]");
  const skip = bubble.querySelector("[data-tour-skip]");

  function save(updates) {
    progress = { ...progress, ...updates };
    try { localStorage.setItem(storageKey, JSON.stringify(progress)); } catch {}
    sync();
  }

  function next(step) {
    const steps = workflows[progress.role];
    if (progress.step === step) save({ step: steps[steps.indexOf(step) + 1] || step });
  }

  function setTarget(element) {
    if (element === target) return;
    if (target?.isConnected) {
      if (retainedDescription === null) target.removeAttribute("aria-describedby");
      else target.setAttribute("aria-describedby", retainedDescription);
    }
    target = element;
    if (target) {
      retainedDescription = target.getAttribute("aria-describedby");
      target.setAttribute("aria-describedby", [retainedDescription, description.id].filter(Boolean).join(" "));
    }
  }

  function hide() {
    setTarget(null);
    if (nativePopover && overlay.matches(":popover-open")) overlay.hidePopover();
    overlay.hidden = true;
  }

  function reveal() {
    const host = modal.open ? modal : document.body;
    if (overlay.parentElement !== host) {
      if (nativePopover && overlay.matches(":popover-open")) overlay.hidePopover();
      host.append(overlay);
    }
    overlay.hidden = false;
    if (nativePopover && !overlay.matches(":popover-open")) overlay.showPopover();
  }

  function complete() {
    if (progress.status !== "active") return;
    save({ status: "done" });
    notify("Guide complete");
    return true;
  }

  function info(selector, title, message) {
    return { element: visible(selector), title, message };
  }

  function routeHint(page, title, message) {
    return info(`[data-workspace-page="${page}"]`, title, message);
  }

  function describe(context) {
    const { group, page, paper, selection, pdfReady } = context;
    const current = progress.step;

    if (current === "role" || (!group && !progress.group)) {
      if (modal.open) {
        if (progress.role === "facilitator" && visible('[data-form="academic-facilitator"]')) {
          return info('[data-form="academic-facilitator"] [name="name"]', "Set up your group",
            "Name the group, choose a paper and add the reader goals. Create the group to continue.");
        }
        if (current === "paper" && visible('[data-form="academic-start"] [name="paper"]')) {
          return info('[data-form="academic-start"] [name="paper"]', "Choose a paper",
            "Select a paper, or use the suggested one and move to your reading goal.");
        }
        if ((current === "paper" || current === "intake") && visible('[data-form="academic-start"] [name="goal"]')) {
          return info('[data-form="academic-start"] [name="goal"]', "Set a reading goal",
            "Write what you want to understand, then select Begin reading. Two simulated peers will join you.");
        }
      }
      if (paper) return info('[data-action="start-student"]', "Read together", "Start a student session with this paper.");
      return current === "role"
        ? info("[data-tour-roles]", "Choose a role", "Start as a student for a guided reading, or choose Facilitator to set up a group.")
        : info(`[data-action="start-${progress.role}"]`, "Continue setup", "Open your setup form to continue the guide.");
    }

    if (group?.id !== progress.group || group?.actor !== progress.actor) {
      if (group?.id === progress.group) return info("#actor", "Return to your role", "Switch back to the role you started with.");
      return info("[data-guide-menu] summary", "Resume your guide", "Open Guide and resume to return to the group you started in.");
    }

    if (progress.role === "facilitator") {
      if (current === "draft") {
        return page === "plan" ? info('[data-action="plan-generate"]', "Draft the plan",
          "Generate a plan from the paper and reader goals.") : routeHint("plan", "Open the reading plan", "Review the plan for this group.");
      }
      if (current === "approve") {
        return page === "plan" ? info('[data-form="plan"] button[value="approve"]', "Approve the plan",
          "Review or edit the draft, then approve it to open checkpoint 1.")
          : routeHint("plan", "Open the reading plan", "Review the draft and open checkpoint 1.");
      }
      if (current === "progress") {
        return page === "teacher" ? info("table", "Check reader progress", "Each checkpoint shows who submitted. You can review AI responses from this view.")
          : routeHint("teacher", "Check reader progress", "Open Facilitator view to see submissions and next steps.");
      }
    }

    if (current === "select" || current === "ask") {
      if (page !== "read") return routeHint("read", "Open the paper", "Return to the reader to work with the source.");
      if (current === "ask" && modal.open && visible('[data-form="pdf-assistant"] [name="question"]')) {
        return info('[data-form="pdf-assistant"] [name="question"]', "Write your question",
          "Ask about this passage, then request guidance. Your guide continues when the response is saved.");
      }
      if (current === "ask" && selection) return info('[data-action="pdf-annotation"][data-id="ask"]', "Ask about the selection",
        "Use Ask AI to open a question about this passage.");
      return pdfReady ? info(".pdf-scroll", "Select a passage", "Drag over a sentence or phrase in the PDF to reveal its tools.") : null;
    }

    if (current === "reflect" || current === "reconsider") {
      if (page !== "read") return routeHint("read", "Open your reflection", "Return to the reader to write your reflection.");
      if (context.panel !== "reflection") return info('[data-inspector-tab="reflection"]', "Open your reflection", "Switch to Reflection to continue.");
      const form = visible("#reflection-form");
      if (!form) return null;
      const missing = [...form.querySelectorAll("textarea[required]")].find(field => !field.value.trim());
      const selected = form.querySelector('input[name="refs"]:checked');
      const focused = document.activeElement;
      const element = form.contains(focused) && focused.matches("textarea") ? focused
        : missing || (!selected && form.querySelector(".passage-select")) || form.querySelector('button[type="submit"], button:last-child');
      return {
        element,
        title: current === "reflect" ? "Save your first interpretation" : "Reconsider your interpretation",
        message: current === "reflect"
          ? "Write your view, a question and a reflection. Select a source reference, then save."
          : "Record what changed after discussion, or why you kept your view. Add a source reference and save.",
      };
    }

    if (current === "discuss") {
      if (modal.open && visible('[data-form="reply"] textarea, [data-form="annotation-reply"] textarea')) {
        return info('[data-form="reply"] textarea, [data-form="annotation-reply"] textarea', "Reply to a peer",
          "Add a question, a counterexample or a passage that supports your view, then post it.");
      }
      if (page !== "discussion" && context.panel !== "discussion") {
        return info('[data-inspector-tab="discussion"], [data-workspace-page="discussion"]', "Read a peer’s view",
          "Open Discussion to compare your first interpretation with a peer’s.");
      }
      return info('[data-action="reply"], [data-action="reply-annotation"]', "Read a peer’s view",
        "Choose a peer reflection and reply to it.");
    }
    if (current === "phase2" || current === "finish") {
      const second = current === "phase2";
      return (page === "discussion" || context.panel === "discussion")
        ? info('[data-action="solo-advance"]', second ? "Start the second reflection" : "Close the reading cycle",
          second ? "Your reply is saved. Open checkpoint 2 and consider what changed." : "Your second reflection is saved. Close the cycle to create a report.")
        : routeHint("discussion", "Return to discussion", "Open Discussion to move the activity forward.");
    }
    if (current === "report") {
      return page === "report" ? info('[data-action="solo-report"]', "Create your report",
        "Generate the synthesis from the two reflections and your discussion.")
        : routeHint("report", "Open the group report", "Go to the report to generate your synthesis.");
    }
    return null;
  }

  function position(element, context) {
    const margin = 12;
    const gap = 17;
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const r = element.getBoundingClientRect();
    const dialogRect = modal.open && modal.contains(element) ? modal.getBoundingClientRect() : null;
    const headerHeight = !dialogRect && !element.closest(".topbar") ? (app.querySelector(".topbar")?.getBoundingClientRect().bottom || 0) : 0;
    const left = between(r.left - 4, 4, width - 4);
    const right = between(r.right + 4, 4, width - 4);
    const top = between(r.top - 4, Math.max(4, headerHeight, dialogRect?.top ?? 0), height - 4);
    const bottom = between(r.bottom + 4, 4, Math.min(height - 4, dialogRect?.bottom ?? height));
    if (right <= left + 3 || bottom <= top + 3) {
      hide();
      return;
    }
    Object.assign(spotlight.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
    const spaces = { below: height - bottom, above: top, right: width - right, left };
    const sides = modal.open || (context.group && (progress.step === "select" || element.matches(".pdf-scroll")))
      ? ["right", "left", "below", "above"] : ["below", "above", "right", "left"];
    const arrowGap = gap + margin;
    const box = bubble.getBoundingClientRect();
    const choice = sides.find(side => spaces[side] >= (side === "right" || side === "left" ? box.width : box.height) + arrowGap)
      ?? (spaces.below >= spaces.above ? "below" : "above");
    const centerX = (left + right) / 2;
    const centerY = (top + bottom) / 2;
    const lateral = choice === "left" || choice === "right";
    bubble.style.maxHeight = !lateral && spaces[choice] < box.height + arrowGap ? `${Math.max(76, spaces[choice] - arrowGap)}px` : "";
    const { width: bw, height: bh } = bubble.getBoundingClientRect();
    const x = choice === "right" ? right + gap : choice === "left" ? left - bw - gap
      : between(centerX - bw / 2, margin, width - bw - margin);
    const y = choice === "below" ? bottom + gap : choice === "above" ? top - bh - gap
      : between(centerY - bh / 2, margin, height - bh - margin);
    bubble.dataset.placement = choice;
    bubble.style.left = `${x}px`;
    bubble.style.top = `${y}px`;
    bubble.style.setProperty("--tour-arrow", `${lateral ? between(centerY - y, 15, bh - 15) : between(centerX - x, 15, bw - 15)}px`);
  }

  function reconcile(context) {
    const g = context.group;
    if (!g || g.id !== progress.group || g.actor !== progress.actor) return;
    let confirmed;
    if (progress.role === "facilitator") {
      confirmed = g.phase >= 1 ? "progress" : g.plans.length ? "approve" : "draft";
    } else {
      const reflected = phase => g.submissions.some(s => s.member === g.actor && s.phase === phase);
      const discussed = g.posts.some(post => post.member === g.actor && post.phase === 1)
        || g.annotations?.some(a => a.member === g.actor && a.phase === 1 && a.kind === "discuss");
      if (g.phase === 3) {
        if (g.reports.length) { complete(); return; }
        confirmed = "report";
      } else if (g.phase === 2) confirmed = reflected(2) ? "finish" : "reconsider";
      else if (reflected(1)) confirmed = discussed ? "phase2" : "discuss";
      else if (g.assistant?.some(a => a.member === g.actor && a.phase === 1)) confirmed = "reflect";
    }
    const steps = workflows[progress.role];
    if (confirmed && steps.indexOf(confirmed) > steps.indexOf(progress.step)) save({ step: confirmed });
  }

  function layout() {
    frame = 0;
    const resume = app.querySelector('[data-action="guide-resume"]');
    if (resume) resume.hidden = !["active", "paused"].includes(progress.status);
    if (progress.status !== "active") { hide(); return; }
    const context = view();
    reconcile(context);
    if (progress.status !== "active") { hide(); return; }
    if (progress.group && context.group?.id === progress.group && context.group.actor === progress.actor) {
      if (progress.role === "facilitator" && progress.step === "progress" && context.page === "teacher"
          && app.querySelector("table")) {
        complete();
        hide();
        return;
      }
      const panel = { reflect: "reflection", reconsider: "reflection", discuss: "discussion", phase2: "discussion", finish: "discussion" }[progress.step];
      if (panel && context.page === "read" && context.panel !== panel && !modal.open) {
        activatePanel(panel);
        context.panel = panel;
      }
    }
    const step = describe(context);
    if (!step?.element || (modal.open && !modal.contains(step.element))) { hide(); return; }
    setTarget(step.element);
    reveal();
    const sequence = workflows[progress.role];
    const signature = [step.title, step.message, document.documentElement.lang, progress.role, progress.step].join("|");
    if (labelSignature !== signature) {
      labelSignature = signature;
      counter.textContent = t("Step {current} of {total}", { current: sequence.indexOf(progress.step) + 1, total: sequence.length });
      heading.textContent = t(step.title);
      description.textContent = t(step.message);
      exit.textContent = t("Exit guide");
      skip.textContent = t("Skip guide");
      bubble.style.maxHeight = "";
    }
    const box = target.getBoundingClientRect();
    if (lastScroll !== target) {
      lastScroll = target;
      if (box.top < 75 || box.bottom > window.innerHeight - 10) {
        target.scrollIntoView({ block: box.height > window.innerHeight * 0.6 ? "start" : "center", inline: "nearest", behavior: "instant" });
      }
    }
    position(target, context);
  }

  function sync() {
    if (!frame) frame = requestAnimationFrame(layout);
  }

  function event(name, data = {}) {
    if (progress.status !== "active") return;
    const { group } = view();
    if (name === "browse" && !progress.group) {
      save({ status: "paused" });
      return;
    }
    if (name === "role" && !progress.group) {
      save({ role: data.role, step: data.role === "student" ? (data.paper ? "intake" : "paper") : "setup" });
      return;
    }
    if (name === "paper") next("paper");
    if (name === "created" && progress.role === data.role && !progress.group) {
      save({ group: data.id, actor: data.role === "student" ? "m1" : "facilitator", step: data.role === "student" ? "select" : "draft" });
      return;
    }
    if (group?.id !== progress.group || group.actor !== progress.actor) return;
    if (name === "selection") next("select");
    if (name === "assistant.ask") next("ask");
    if (name === "reflection.save") next(data.phase === 1 ? "reflect" : "reconsider");
    if (["discussion.reply", "annotation.reply"].includes(name) || (name === "annotation.save" && data.kind === "discuss")) next("discuss");
    if (name === "solo.advance") next(data.phase === 1 ? "phase2" : "finish");
    if (name === "solo.report" || name === "solo.manual") {
      if (progress.step === "report") return complete();
    }
    if (name === "plan.generate" || name === "plan.manual") next("draft");
    if (name === "plan.approve") next("approve");
  }

  function open(mode) {
    if (mode === "resume" && ["active", "paused"].includes(progress.status)) {
      const g = view().group;
      if (!progress.group && g) {
        const learner = g.solo && g.actor === "m1";
        const facilitator = g.actor === "facilitator" && g.document && !g.solo && !g.example;
        if (learner || facilitator) {
          save({ status: "active", group: g.id, actor: g.actor,
            role: learner ? "student" : "facilitator", step: learner ? "select" : "draft" });
          return;
        }
        save({ status: "active" });
        resumeGroup(null, "home");
        return;
      }
      save({ status: "active" });
      if (progress.group && g?.id !== progress.group) {
        resumeGroup(progress.group, destinations[progress.step] || "plan");
      }
    } else {
      save({ status: "active", step: "role", role: "student", group: null, actor: null });
      if (view().group || view().paper) resumeGroup(null, "home");
    }
  }

  exit.addEventListener("click", () => { save({ status: "paused" }); notify("Guide paused. Resume it from Guide."); });
  skip.addEventListener("click", () => { save({ status: "skipped" }); notify("Guide skipped"); });
  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && !overlay.hidden && !modal.open) {
      save({ status: "paused" });
      notify("Guide paused. Resume it from Guide.");
    }
  });
  window.addEventListener("scroll", sync, { capture: true, passive: true });
  window.addEventListener("resize", sync);
  document.addEventListener("focusin", sync);
  document.addEventListener("input", sync);
  const observer = new MutationObserver(sync);
  observer.observe(app, { childList: true, subtree: true });
  observer.observe(modal, { childList: true, subtree: true });
  return { sync, event, open, resumable: () => ["active", "paused"].includes(progress.status) };
}
