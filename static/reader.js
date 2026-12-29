const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog");
const live = document.documentElement.dataset.mode === "server";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const read = (key, def = []) =>
  JSON.parse(localStorage.getItem("rs5:" + key) ?? JSON.stringify(def));
const save = (key, v) => localStorage.setItem("rs5:" + key, JSON.stringify(v));
const btn = (id, title, cls = "") =>
  `<button data-act="${id}" class="${cls}">${title}</button>`;
const val = (id) => $("#" + id).value.trim();
const check = (v, msg) => {
  if (!v) throw Error(msg);
  return v;
};
const scope = live
  ? "请在同一服务地址的独立浏览器中输入小组码。持码即可加入，请妥善分享。"
  : "公开版仅在同一浏览器资料中保存和加入小组。跨设备共读需部署服务端。";
let teacher,
  reader,
  rooms = [],
  item,
  doc,
  file,
  library,
  tab,
  quote,
  notes,
  drafts,
  reply,
  timeout,
  answer = "",
  answeredQuote,
  busy = false;
const actions = {};
function notice(msg) {
  if (dialog.open) {
    $(".error").textContent = msg;
    return;
  }
  $("#toast").hidden = false;
  $("#toast").textContent = msg;
  clearTimeout(timeout);
  timeout = setTimeout(() => ($("#toast").hidden = true), 3200);
}
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b || b.disabled) return;
  const [act, arg] = b.dataset.act.split(":");
  b.disabled = true;
  try {
    await actions[act](arg);
  } catch (e) {
    notice(e.message);
  } finally {
    b.disabled = false;
  }
});
function modal(title, body) {
  dialog.innerHTML = `<nav><h2>${title}</h2>${btn("close", "关闭", "link")}</nav>${body}<p class="error" role="alert"></p>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
actions.close = () => dialog.close();
async function api(op, data = {}) {
  if (live) {
    const form = data instanceof FormData;
    const r = await fetch("./class/" + op, {
      method: "POST",
      headers: {
        "X-Studio": "reader",
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? data : JSON.stringify(data),
    });
    const v = await r.json().catch(() => ({}));
    if (!r.ok)
      throw Error(
        v.error ||
          {
            404: "找不到这个小组，请检查小组码。",
            409: "姓名已使用，请换一个显示名。",
            403: "当前会话无权操作。请用独立浏览器加入老师创建的小组。",
          }[r.status] ||
          "操作失败，请检查输入后重试。",
      );
    return v;
  }
  if (op === "ask")
    throw Error("AI 未连接。公开版无法调用模型，你仍可保存笔记或提交观点。");
  const groups = read("groups");
  if (op === "list") return groups;
  if (op === "create") {
    const g = {
      code: crypto.randomUUID().slice(0, 8).toUpperCase(),
      name: data.name,
      task: data.task,
      doc,
      members: [],
      posts: [],
    };
    save("groups", [g, ...groups]);
    return g;
  }
  const g = check(
    groups.find((x) => x.code === data.code),
    "本浏览器中没有这个小组，请核对小组码。",
  );
  if (op === "join" && !g.me) {
    g.me = data.name;
    g.members.push(data.name);
  }
  if (op === "post") g.posts.push({ ...data, author: teacher ? "老师" : g.me });
  if (["post", "join"].includes(op)) save("groups", groups);
  return g;
}
const art = `<svg class="art" viewBox="0 0 320 162" fill="none" aria-hidden="true">
<circle cx="161" cy="78" r="65" fill="#f8e8c8"/>
<g stroke="#bf6238" stroke-width="2" stroke-linecap="round"><path d="M158 25v15m-21-9 5 12m-27 0 10 9m53-20-5 12m25-1-9 9"/></g>
<ellipse cx="161" cy="141" rx="137" ry="9" fill="#dbe1d5"/>
<g stroke="#1c5043" stroke-width="2" stroke-linejoin="round">
<path fill="#226554" d="M43 63l-16 65 124 13q9 9 19 0l122-13-15-65-117 16z"/>
<path fill="#fffdf6" d="M48 56l-13 66q77-2 125 17 55-20 124-17l-13-66-111 24z"/>
<path fill="#fffdf6" d="M160 135Q119 105 45 114l13-66q62-5 102 30 40-35 102-30l13 66q-74-9-115 21z"/>
<path d="M160 78v57"/><path stroke="#abbeb1" d="M70 64q44 0 73 21m-75-9q44 0 74 21m-76-9q45 0 75 21m38-24q30-21 70-21m-70 33q30-21 72-21m-72 33q30-21 74-21"/>
</g><path d="M80 77q23 1 43 10m63 7 32-14" stroke="#edb845" stroke-width="7" opacity=".65"/><path d="M218 111l4 38 10-9 11 6-5-38" fill="#c65a33"/></svg>`;
const icon = (d) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"><path d="${d}"/></svg>`;
actions.home = () => {
  history.replaceState(null, "", location.pathname);
  main.innerHTML = `<div class="landing">${art}<h1>Reading Studio</h1><p>从原文出发，在 AI 追问和同伴讨论中修正自己的理解。</p><div class="row">${btn("student", icon("M1 9l11-5 11 5-11 5zM5 11v6q7 5 14 0v-6M22 10v7") + "我是学生<span>→</span>", "primary")}${btn("teacher", icon("M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2v14") + "我是老师<span>→</span>")}</div></div>`;
};
actions.student = () => {
  teacher = false;
  return dashboard();
};
actions.teacher = () => {
  teacher = true;
  return dashboard();
};
const heading = () => (teacher ? "我的小组" : "我的阅读");
const header = (title) =>
  `<header>${title ? btn("back", "‹ " + heading(), "link") : '<div class="brand">Reading Studio</div>'}<strong>${esc(title)}</strong>${btn("settings", "设置", "link")}${title ? "" : btn("home", "返回首页", "link")}</header>`;
actions.settings = async () => {
  const s = live ? await api("settings") : {};
  modal(
    "设置",
    `<h3>模型连接</h3><p>${live ? `服务端模型 · ${esc(s.model) || "未配置"}。管理员在 .env 设置 OPENAI_BASE_URL、OPENAI_MODEL 和可选的 OPENAI_API_KEY 后重启。仅本机地址可用 HTTP。` : "GitHub Pages 无模型服务，请在本地部署版配置连接。"}</p><br><h3>数据保存</h3><p>个人 PDF、笔记和私人反思留在此浏览器。提问时仅发送选文、页码和问题。${scope}</p>`,
  );
};
actions.back = () => {
  reader?.destroy();
  reader = null;
  return dashboard();
};
async function dashboard() {
  const controls =
    btn("choose", teacher ? "创建阅读小组" : "开始个人阅读", "primary") +
    (teacher ? "" : btn("join", "加入小组"));
  const list = (await api("list")).filter((g) =>
    teacher ? !live || g.teacher : g.me,
  );
  rooms = teacher ? list : [...read("solo"), ...list];
  main.innerHTML =
    header("") +
    `<section><nav><h1>${heading()}</h1>${rooms.length ? '<div class="row">' + controls + "</div>" : ""}</nav>${rooms.length ? rooms.map((g, i) => btn("open:" + i, `<small>${g.code ? esc(g.name) : "个人阅读"}</small><h3>${esc(g.doc.title)}</h3>${g.code ? `<p>${esc(g.task)}</p>` : ""}`, "card")).join("") : `<div class="empty">${art}<h2>${teacher ? "还没有阅读小组" : "还没有阅读记录"}</h2><p>${teacher ? "选一份材料，写下任务，再邀请学生共读。" : "上传 PDF 自己读，或用老师发来的小组码加入共读。"}</p><div class="row">${controls}</div></div>`}</section>`;
}
actions.open = (i) => work(rooms[i]);
actions.choose = () => {
  doc = file = null;
  modal(
    teacher ? "创建阅读小组" : "开始个人阅读",
    `${teacher ? '<label>小组名称<input id="name" maxlength="80" placeholder="例如，教育研究共读组"></label>' : ""}
 <label class="upload">↑　上传 PDF<input class="sr" type="file" id="file" accept=".pdf,application/pdf"><br><small>最多 30 MB · ${teacher && live ? "上传至小组服务器" : "保存在此浏览器"}</small></label>
 ${btn("samples", "用测试论文试试", "link")}<div id="papers"></div><div id="chosen" hidden></div>
 ${teacher ? `<label>阅读任务<textarea id="task" maxlength="2000" placeholder="请引用一句结论，解释研究设计能支持什么判断。"></textarea></label><small>${scope}</small>` : ""}
 ${btn("start", teacher ? "创建并邀请" : "确认并阅读", "primary")}`,
  );
  $("#file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    file = doc = null;
    const el = $("#chosen");
    el.hidden = false;
    el.textContent = "正在检查 PDF…";
    try {
      const meta = await (await pdfModule()).importPdf(f);
      if (!el.isConnected || !dialog.open || e.target.files[0] !== f) return;
      file = f;
      chosen(meta);
    } catch (err) {
      el.textContent = err.message;
    }
  };
};
let pdfPromise;
function pdfModule() {
  return (pdfPromise ??= import("./pdf-reader.js?v=5").then(async (m) => {
    (await import("./i18n.js?edition=reader3b")).setLanguage("zh-Hans");
    return m;
  }));
}
function chosen(meta) {
  doc = { id: meta.id, title: meta.title };
  $("#chosen").hidden = false;
  $("#chosen").textContent = meta.title + " · " + meta.pages + " 页";
  $("#papers").innerHTML = "";
  $(".error").textContent = "";
}
actions.samples = async () => {
  library ??= await (await fetch("./static/library.json")).json();
  $("#papers").innerHTML = library
    .map((d, i) =>
      btn(
        "paper:" + i,
        `${esc(d.title)}<p>${esc(d.journal)} · ${d.year} · ${d.pages} 页</p>`,
        "card",
      ),
    )
    .join("");
};
actions.paper = (i) => {
  file = null;
  $("#file").value = "";
  chosen(library[i]);
};
actions.start = async () => {
  check(doc, "请先选择一份材料。");
  let g = { doc };
  if (teacher) {
    const data = {
      name: check(val("name"), "请填写小组名。"),
      task: check(val("task"), "请填写阅读任务。"),
      title: doc.title,
      paper: doc.id,
    };
    if (file) data.file = file;
    const fd = new FormData();
    for (const [k, v] of Object.entries(data)) fd.append(k, v);
    g = await api("create", live ? fd : data);
  } else save("solo", [g, ...read("solo").filter((x) => x.doc.id !== doc.id)]);
  dialog.close();
  await work(g);
};
actions.join = () =>
  modal(
    "加入小组",
    `<p>${scope}</p><label>小组码<input id="code" maxlength="20" autocomplete="off"></label>${btn("preview", "查看小组", "primary")}`,
  );
actions.preview = async () => {
  const code = check(val("code"), "请填写小组码。").toUpperCase();
  check(/^[A-F0-9]{8,10}$/.test(code), "请检查小组码格式。");
  const g = await api("preview", { code });
  modal(
    "确认加入",
    `<h3>${esc(g.name)}</h3><p>${esc(g.doc.title)}</p><div class="task">${esc(g.task)}</div><label>组内显示姓名<input id="name" maxlength="40"></label>${btn("confirm:" + esc(code), "确认加入", "primary")}`,
  );
};
actions.confirm = async (code) => {
  const name = check(val("name"), "请填写姓名。");
  check(name !== "老师", "请使用学生姓名。");
  const g = await api("join", { name, code });
  dialog.close();
  await work(g);
};
const key = () =>
  [teacher ? "teacher" : "student", item.code || item.doc.id].join("/");
async function work(g) {
  item = g;
  quote = reply = null;
  answer = "";
  answeredQuote = null;
  busy = false;
  drafts = {};
  notes = read(key());
  tab = teacher ? "小组" : g.code ? "讨论" : "笔记";
  main.innerHTML =
    header(g.doc.title) +
    '<div class="work"><div id="pdf"></div><aside></aside></div>';
  panel();
  const { mountReader } = await pdfModule();
  if (!$("#pdf") || g !== item) return;
  reader = mountReader($("#pdf"), g.doc, {
    groupId: key(),
    annotations: notes,
    onSelect: (q) => {
      if (!q) return;
      quote = q;
      if (tab === "小组") tab = "讨论";
      panel();
    },
  });
}
function excerpt(q) {
  return q
    ? `<blockquote>${btn("jump:" + q.page, "第 " + q.page + " 页")}「${esc(q.text || q.quote)}」</blockquote>`
    : "";
}
actions.jump = (n) => reader.show(+n);
actions.tab = (t) => {
  tab = t;
  panel();
};
actions.clear = () => {
  quote = null;
  panel();
};
actions.refresh = async () => {
  const g = await api("get", { code: item.code });
  if (g.code === item.code) {
    item = g;
    panel();
  }
};
actions.reply = (i) => {
  reply = +i || null;
  panel();
  $("#draft").focus();
};
function groupInfo() {
  const submitted = item.posts.filter((p) => p.kind === "观点");
  return `<h3>邀请学生</h3><div class="task">小组码　<strong id="invite">${item.code}</strong> ${btn("copy", "复制", "link")}</div>
 <p>${scope}</p><h3>进度 · ${new Set(submitted.map((p) => p.author)).size} / ${item.members.length} 人提交观点</h3>
 ${item.members.map((n) => `<p>${esc(n)}　${submitted.filter((p) => p.author === n).length} 条观点 · ${item.posts.filter((p) => p.author === n && p.kind === "反思").length} 条反思</p>`).join("") || "<p>还没有学生加入</p>"}
 ${btn("refresh", "刷新进度", "link")}${btn("tab:讨论", "查看讨论与审阅 →", "link")}`;
}
actions.copy = async () => {
  await navigator.clipboard.writeText(item.code);
  notice("小组码已复制");
};
function posts() {
  const empty = !item.posts.some(
    (p) => p.author !== "老师" && (teacher || p.author !== item.me),
  );
  return (
    `<h3>小组讨论 ${btn("refresh", "刷新", "link")}</h3>${empty ? "<p>还没有同伴提交</p>" : ""}` +
    item.posts
      .map(
        (p, i) =>
          `<article><b>#${i + 1}　${esc(p.author)} · ${p.kind}${p.ref ? " #" + p.ref : ""}</b>${p.quote ? excerpt(p) : "<br>"}${esc(p.body)}<br>${btn("reply:" + (i + 1), teacher ? "审阅" : "回应", "link")}</article>`,
      )
      .reverse()
      .join("")
  );
}
function panel() {
  const tabs = teacher
    ? ["小组", "讨论", "笔记", "问 AI"]
    : ["笔记", "问 AI", ...(item.code ? ["讨论"] : []), "反思"];
  const group = item.code
    ? `<div class="task"><strong>${esc(item.name)}</strong><br>${esc(item.task)}</div>`
    : "";
  const nav = `<nav>${tabs.map((t) => btn("tab:" + t, t, t === tab ? "active" : "")).join("")}</nav>`;
  let body = "";
  if (tab === "小组") body = groupInfo();
  else {
    const ai = tab === "问 AI",
      discussion = tab === "讨论",
      reflect = tab === "反思";
    const hint = ai
      ? "这段证据支持因果推断吗？"
      : discussion
        ? teacher
          ? "提出一个讨论问题，或审阅下方观点。"
          : "这段话支持什么判断？还有哪些解释？"
        : reflect
          ? "我原来怎么想？哪条证据或同伴观点改变了我的理解？"
          : "写下疑问、阅读目标或你对原文的解释…";
    const title = ai
      ? "发送问题"
      : discussion
        ? reply
          ? teacher
            ? "发布审阅"
            : "发送回应"
          : teacher
            ? "发起讨论"
            : "提交观点"
        : reflect
          ? "保存反思"
          : "保存笔记";
    body =
      (quote
        ? excerpt(quote) + btn("clear", "移除选文", "link")
        : `<p>${reflect ? "回顾前面的判断，写下你现在的看法。" : teacher && discussion ? "可以选取原文发起讨论。" : "在 PDF 中拖选原文，自动带入引文和页码。"}</p>`) +
      (discussion && reply
        ? `<div>回复 #${reply} ${esc(item.posts[reply - 1].author)} ${btn("reply:0", "取消", "link")}</div>`
        : "") +
      (ai ? btn("example", hint, "link") : "") +
      `<textarea id="draft" aria-label="${tab}" maxlength="2000" placeholder="${hint}">${esc(drafts[tab])}</textarea>
 ${btn("submit", ai && busy ? "正在阅读选文…" : title, "primary")}
 ${reflect && item.code ? btn("share", "提交到小组", "link") : ""}`;
    if (ai)
      body += `<div id="answer">${answeredQuote && answeredQuote !== quote ? excerpt(answeredQuote) : ""}${answer}</div><small>只发送选文、页码和问题。请对照原文核实回答。</small>`;
    else if (discussion) body += posts();
    else
      body +=
        `<h3>我的${tab}</h3><small>仅保存在此浏览器</small>` +
        notes
          .filter((n) => !!n.reflect === reflect)
          .map(
            (n) =>
              `<article>${n.text ? excerpt(n) : ""}${esc(n.body)}</article>`,
          )
          .join("");
  }
  const side = $("aside");
  side.innerHTML = nav + group + body;
  side.scrollTop = 0;
  if ($("#draft")) $("#draft").oninput = (e) => (drafts[tab] = e.target.value);
}
actions.example = () => {
  drafts[tab] = $("#draft").placeholder;
  panel();
  $("#draft").focus();
};
actions.submit = async () => {
  const body = check(val("draft"), "请先写下你的想法或问题。");
  if (tab === "问 AI") {
    if (busy) return;
    check(quote, "请先在 PDF 中选择一段文字。");
    const q = quote,
      origin = drafts;
    busy = true;
    answeredQuote = null;
    answer = "";
    panel();
    try {
      const r = await api("ask", {
        quote: q.text,
        page: String(q.page),
        question: body,
      });
      if (origin === drafts) {
        answeredQuote = q;
        answer = `<b>${esc(r.model)} · 第 ${q.page} 页</b>\n${esc(r.answer)}`;
      }
    } catch (e) {
      if (origin === drafts) answer = `<p class="error">${esc(e.message)}</p>`;
    } finally {
      if (origin === drafts) {
        busy = false;
        if (tab === "问 AI") panel();
      }
    }
    return;
  }
  if (tab === "讨论")
    return publish(
      reply ? (teacher ? "审阅" : "回应") : teacher ? "引导" : "观点",
    );
  const n = { ...quote, body, kind: "note", reflect: tab === "反思" };
  save(key(), [n, ...notes]);
  notes.unshift(n);
  drafts[tab] = "";
  if (quote) reader?.refreshMarks();
  quote = null;
  panel();
  notice("已保存" + tab);
};
actions.share = () => publish("反思");
async function publish(kind) {
  if (kind === "观点") check(quote, "请先选择支持观点的原文。");
  const body = check(val("draft"), "请先写下你的理解。");
  const origin = drafts,
    t = tab;
  const g = await api("post", {
    kind,
    code: item.code,
    body,
    ref: kind === "反思" ? null : reply,
    quote: quote?.text,
    page: quote?.page,
  });
  if (origin !== drafts) return;
  item = g;
  if (drafts[t]?.trim() === body) drafts[t] = "";
  tab = "讨论";
  reply = quote = null;
  panel();
  notice("已提交到小组");
}
actions.home();
