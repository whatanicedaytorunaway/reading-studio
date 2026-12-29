import { guides, demo, retrieve, terms } from "./study.js?v=8";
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
  : "公开版小组只保存在当前浏览器。跨设备共读需要部署服务端。";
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
  if (b.dataset.pending) return;
  b.dataset.pending = "1";
  try {
    await actions[act](arg, b);
  } catch (e) {
    notice(e.message);
  } finally {
    delete b.dataset.pending;
    if (act === "tab" && ev.detail === 0) $("aside nav .active")?.focus();
  }
});
function modal(title, body) {
  dialog.setAttribute("aria-labelledby", "dialogTitle");
  dialog.innerHTML = `<nav><h2 id="dialogTitle" tabindex="-1">${title}</h2>${btn("close", "关闭", "link")}</nav>${body}<p class="error" role="alert"></p>`;
  dialog.onkeydown = (e) => {
    if (
      e.key === "Enter" &&
      !e.isComposing &&
      e.target.matches("#code,#name")
    ) {
      e.preventDefault();
      dialog.querySelector("[data-act=preview],[data-act^=confirm]")?.click();
    }
  };
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $("#dialogTitle").focus();
}
actions.close = () => dialog.close();
async function api(op, data = {}) {
  if (data.code === "READ2027") {
    const g = read("practice", null) || demo((await catalog())[0]);
    if (op === "join" && !g.me) {
      check(!g.members.includes(data.name), "请使用其他显示名。");
      g.me = data.name;
      g.members.push(g.me);
    }
    if (op === "post") g.posts.push({ ...data, author: g.me });
    if (op === "report") appendVersion(g, data);
    if (op !== "preview") save("practice", g);
    return g;
  }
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
  if (op === "task") g.task = data.task;
  if (op === "report") appendVersion(g, data);
  if (["post", "join", "task", "report"].includes(op)) save("groups", groups);
  return g;
}
const art = `<svg class="art" viewBox="0 0 340 178" aria-hidden="true" fill="none">
<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#dbe7ff"/><stop offset="1" stop-color="#f5f8ff"/></linearGradient></defs>
<circle cx="170" cy="95" r="87" fill="url(#sky)"/>
<circle cx="228" cy="46" r="20" fill="#ffc474"/>
<ellipse cx="170" cy="155" rx="141" ry="7" fill="#dce4f8"/>
<path d="M43 95 Q121 75 170 107 Q222 76 297 95 L311 145 Q237 132 179 155 H161 Q103 134 29 145Z" fill="#315ce6" stroke="#254abe" stroke-width="3"/>
<g stroke="#294581" stroke-width="2" stroke-linejoin="round">
${[false, true]
  .map(
    (f) => `<g transform="${f ? "translate(340) scale(-1 1)" : ""}">
<path fill="#ecf3ff" d="M57 83L39 139Q106 127 170 151V99Z"/>
<path fill="white" d="M69 53L50 130Q116 118 170 150V82Q131 48 69 53Z"/>
<path stroke="#a2b6e9" d="M73 74Q117 71 154 94 M71 85Q114 82 154 104 M68 96Q114 93 154 114 M66 107Q105 104 128 114"/>
</g>`,
  )
  .join("")}</g>
<path stroke="#ffc474" stroke-width="7" d="M187 104Q220 86 251 88"/>
<path d="M123 59Q133 61 141 65V113L131 100L121 105Z" fill="#3964e5"/>
<path stroke="#5276dc" stroke-width="2.4" stroke-linecap="round" d="M54 34v16m-8-8h16M286 56v11m-5-6h10M169 53V36m-10 23-10-10m30 10 10-10"/>
</svg>`;
const topics = [
  "STEM 学生如何备考？",
  "行为描述如何改变意图判断？",
  "代理指标何时失效？",
];
const logo =
  '<svg aria-hidden="true" width="30" height="30" viewBox="0 0 30 30"><path fill="#3059df" d="M1 5Q9 4 14 9V26Q9 21 1 22ZM29 5Q21 4 16 9V26Q21 21 29 22Z"/><path fill="#ffaa40" d="M21 3h5v12l-2-2-3 2Z"/></svg>';
function recordCard(g, i) {
  const k = [teacher ? "teacher" : "student", g.code || g.doc.id].join("/");
  const pos = read(k + "/pos", {}),
    count = read(k).length;
  const draft = Object.values(read(k + "/work", {}).drafts || {}).some((x) =>
    x?.trim(),
  );
  return btn(
    "open:" + i,
    `<small>${g.code ? esc(g.name) : "个人阅读"}</small><h3>${esc(g.doc.title)}</h3>${g.code ? `<p>${esc(g.task)}</p>` : ""}<div class="resume"><small>${[pos.page ? "上次读到第 " + pos.page + " 页" : "尚未翻页", count + " 条记录", draft ? "有草稿" : ""].filter(Boolean).join("　·　")}</small><span>${teacher ? "管理小组" : "继续阅读"} →</span></div>`,
    "card",
  );
}
const icon = (d) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"><path d="${d}"/></svg>`;
actions.home = () => {
  document.title = "Reading Studio · 共读";
  history.replaceState(null, "", location.pathname);
  main.innerHTML = `<div class="landing">${art}<h1>Reading Studio</h1><p>读论文，和 AI 一起核对证据，在讨论中修正自己的理解。</p><div class="row">${btn("student", icon("M1 9l11-5 11 5-11 5zM5 11v6q7 5 14 0v-6M22 10v7") + "我是学生<span>→</span>", "primary")}${btn("teacher", icon("M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2v14") + "我是老师<span>→</span>")}</div></div>`;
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
  `<header>${title ? btn("back", "‹ " + heading(), "link") : '<div class="brand">' + logo + "Reading Studio</div>"}<strong>${esc(title)}</strong>${btn("settings", "设置", "link")}${title ? "" : btn("home", "返回首页", "link")}</header>`;
actions.settings = async () => {
  const s = live ? await api("settings") : {};
  modal(
    "设置",
    `<h3>模型连接</h3><p>${live ? `服务端模型 · ${esc(s.model) || "未配置"}。管理员在 .env 设置 OPENAI_BASE_URL、OPENAI_MODEL 和可选的 OPENAI_API_KEY 后重启。仅本机地址可用 HTTP。` : "公开版三篇测试论文有预生成问答。自由提问需在本地部署版配置模型。"}</p><br><h3>数据保存</h3><p>个人 PDF、笔记和私人反思留在此浏览器。${live ? "请求 AI 时会发送相关原文、问题及近期对话，观点检查和小组分析会发送相应笔记或提交。" : "查找预生成问答时，问题不会发送给模型。清除网站数据会删除本机记录，请先导出成果。"}${scope}</p>`,
  );
};
actions.back = () => {
  if (state) {
    clearTimeout(state.visit);
    clearTimeout(state.savePos);
    save(key() + "/pos", state.pos);
    state = null;
  }
  reader?.destroy();
  reader = null;
  return dashboard();
};
async function dashboard() {
  document.title = heading() + " · Reading Studio";
  const controls =
    btn("choose", teacher ? "创建阅读小组" : "开始个人阅读", "primary") +
    (teacher ? "" : btn("join", "加入小组"));
  const list = (await api("list")).filter((g) =>
    teacher ? !live || g.teacher : g.me,
  );
  const practice = read("practice", null);
  if (!teacher && practice?.me) list.unshift(practice);
  rooms = teacher ? list : [...read("solo"), ...list];
  main.innerHTML =
    header("") +
    `<section><nav><h1>${heading()}</h1>${rooms.length ? '<div class="row">' + controls + "</div>" : ""}</nav>${rooms.length ? rooms.map(recordCard).join("") : `<div class="empty"><div class="emptyIcon">${icon(teacher ? "M2 21v-2a6 6 0 0112 0v2M4 7a4 4 0 108 0 4 4 0 10-8 0M18 7v8m-4-4h8" : "M4 2h12l4 4v16H4ZM8 9h8m-8 4h8m-8 4h5")}</div><h2>${teacher ? "还没有阅读小组" : "还没有阅读记录"}</h2><p>${teacher ? (live ? "选一份材料，写下任务，再邀请学生共读。" : "选一份材料，写下任务，在这台设备上试用师生共读。") : "上传 PDF 自己读，或用老师发来的小组码加入共读。"}</p><div class="row">${controls}</div></div>`}</section>`;
}
actions.open = (i) => work(rooms[i]);
actions.choose = () => {
  doc = file = null;
  modal(
    teacher ? "创建阅读小组" : "开始个人阅读",
    `${teacher ? '<label>小组名称<input id="name" maxlength="80" placeholder="例如，教育研究共读组"></label>' : ""}
 <label class="upload">↑　上传 PDF<span class="dropHint"> 或拖到这里</span><input class="sr" type="file" id="file" accept=".pdf,application/pdf"><br><small>最多 30 MB · ${teacher && live ? "上传至小组服务器" : "保存在此浏览器"}</small></label>
 ${btn("samples", "用测试论文试试", "link")}<div id="papers"></div><div id="chosen" hidden></div>
 ${teacher ? `<label>阅读任务<textarea id="task" maxlength="2000" placeholder="请引用一句结论，解释研究设计能支持什么判断。"></textarea></label>${btn("suggest", "根据材料拟定任务", "link")}<p id="suggestion"></p><small>${scope}</small>` : ""}
 ${btn("start", teacher ? (live ? "创建并邀请" : "创建并查看小组码") : "确认并阅读", "primary")}`,
  );
  const zone = $(".upload");
  zone.ondragover = (e) => {
    e.preventDefault();
    zone.classList.add("over");
  };
  zone.ondragleave = () => zone.classList.remove("over");
  zone.ondrop = (e) => {
    e.preventDefault();
    zone.classList.remove("over");
    if (e.dataTransfer.files.length !== 1)
      return notice("请一次只放入一份 PDF。");
    $("#file").files = e.dataTransfer.files;
    $("#file").dispatchEvent(new Event("change"));
  };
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
  return (pdfPromise ??= import("./pdf-reader.js?v=8").then(async (m) => {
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
  $("#chosen").scrollIntoView({ block: "nearest" });
}
actions.samples = async () => {
  if ($("#papers").children.length) {
    $("#papers").replaceChildren();
    return;
  }
  library ??= await (await fetch("./static/library.json")).json();
  if (!$("#papers")) return;
  $("#papers").innerHTML = library
    .map((d, i) =>
      btn(
        "paper:" + i,
        `<strong>${topics[i]}</strong><p>${esc(d.journal)} · ${d.year} · ${d.pages} 页</p><span>${esc(d.title)}</span>`,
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
    `<p>${scope}</p><label>小组码<input id="code" maxlength="20" value="READ2027" autocomplete="off"></label><small>已填入体验码，含 4 位模拟同伴。也可以替换为老师分享的小组码。</small>${btn("preview", "查看小组", "primary")}`,
  );
actions.preview = async () => {
  const code = check(val("code"), "请填写小组码。").toUpperCase();
  check(
    code === "READ2027" || /^[A-F0-9]{8,10}$/.test(code),
    "请检查小组码格式。",
  );
  const g = await api("preview", { code });
  modal(
    "确认加入",
    `${code === "READ2027" ? "<p>体验组的成员和讨论示例为预先编写，个人操作只保存在此浏览器。</p>" : ""}<h3>${esc(g.name)}</h3><p>${esc(g.doc.title)}</p><div class="task">${esc(g.task)}</div><label>组内显示姓名<input id="name" maxlength="40" value="${code === "READ2027" ? esc(g.me || "读者") : ""}"></label>${btn("confirm:" + esc(code), "确认加入", "primary")}`,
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
let state;
const printable = (shared) => {
  const el = document.createElement("div");
  el.id = "printout";
  for (const para of report(shared).split("\n\n")) {
    const node = document.createElement(
      para.startsWith("# ") ? "h1" : para.startsWith("## ") ? "h2" : "p",
    );
    node.textContent = para.replace(/^#{1,2} /, "");
    el.append(node);
  }
  document.body.append(el);
  try {
    window.print();
  } finally {
    el.remove();
  }
};
actions.print = () => printable(false);
actions.printGroup = () => printable(true);

function appendVersion(g, d) {
  g.reports ??= [];
  check(g.reports.length === d.version, "已有新版本，请刷新后合并。");
  g.reports.push({
    author: teacher ? "老师" : g.me,
    body: d.body,
    count: g.posts.length,
  });
}
const catalog = async () =>
  (library ??= await (await fetch("./static/library.json")).json());
const practice = () => item.code === "READ2027";
const storeState = () => save(key() + "/work", state.data);
const data = () => state.data;
const postList = () => item.posts || [];
const mine = (p) => !teacher && p.author === item.me;
const views = () => postList().filter((p) => ["观点", "修订"].includes(p.kind));
const personal = () => postList().filter(mine);
const labelPage = (n) => "第 " + n + " 页";
function excerpt(q) {
  if (!q?.page) return "";
  return `<blockquote><button data-act="jump:${q.page}" data-text="${esc(q.text || q.quote)}">${labelPage(q.page)} ↗</button>${esc(q.text || q.quote)}</blockquote>`;
}
const cite = (q) =>
  `<button class="cite" data-act="jump:${q.page}" data-text="${esc(q.text)}">p. ${q.page} ↗</button>`;
const taskLine = () =>
  item.code
    ? `<div class="task"><b>${esc(item.name)}</b><p>${esc(item.task)}</p></div>`
    : "";
const box = (id, placeholder, body = "", max = 2000) =>
  `<textarea aria-label="${esc(placeholder)}" id="${id}" maxlength="${max}" placeholder="${esc(placeholder)}">${esc(body)}</textarea>`;
function linkPage(n, title) {
  return btn(
    "jump:" + n,
    `<span>${esc(title)}</span> <small>${n}</small>`,
    "chapter",
  );
}
async function work(g, startWithQA = false) {
  item = g;
  document.title = g.doc.title + " · Reading Studio";
  reader = null;
  quote = reply = null;
  busy = false;
  notes = read(key());
  const ctx = (state = {
    active: null,
    data: {
      drafts: {},
      chat: [],
      marks: [],
      goal: "",
      ...read(key() + "/work", {}),
    },
    scroll: {},
    guide: guides[g.doc.id],
    pos: read(key() + "/pos", { page: 1 }),
    toc: guides[g.doc.id]?.toc.map(([page, title]) => ({ page, title })) || [],
    pages: [],
    filter: null,
  });
  drafts = data().drafts;
  data().contexts ??= {};
  ctx.edit = data().contexts["笔记"]?.edit ?? null;
  reply = data().contexts["讨论"]?.reply || null;
  ctx.revise = !!data().contexts["讨论"]?.revise;
  tab = teacher ? "小组" : g.code ? "讨论" : startWithQA ? "问 AI" : "导读";
  quote = data().contexts[tab]?.quote || null;
  main.innerHTML =
    header(g.doc.title) +
    `<div class="work"><div id="pdf">正在打开材料…</div><div id="split" title="拖动调整侧栏"></div><aside></aside><div id="outline" hidden></div><div id="tools" hidden></div></div>`;
  $("#split").onpointerdown = (e) => {
    e.target.setPointerCapture(e.pointerId);
    e.target.onpointermove = (v) =>
      $(".work").style.setProperty(
        "--side",
        Math.max(335, Math.min(innerWidth * 0.5, innerWidth - v.clientX)) +
          "px",
      );
    e.target.onlostpointercapture = () => (e.target.onpointermove = null);
  };
  panel();
  if (hasShelf()) {
    fetch("./static/answers.json?v=2")
      .then((r) => r.json())
      .then((pack) => {
        if (state !== ctx) return;
        ctx.answers = pack[g.doc.id];
        if (tab === "问 AI") panel();
      })
      .catch(() => {
        ctx.loadError = true;
        if (state === ctx && tab === "问 AI") panel();
      });
  }
  const { openFlow } = await import("./flow.js?v=12");
  if (ctx !== state) return;
  try {
    const flow = await openFlow($("#pdf"), g.doc.id, {
      saved: ctx.pos,
      hide: hideTools,
      warn: notice,
      select(q, b) {
        if (ctx !== state) return;
        if (
          ["笔记", "讨论"].includes(tab) &&
          drafts[tab]?.trim() &&
          quote &&
          quote.text !== q.text
        ) {
          if (!confirm("要用这段原文替换当前草稿的引文吗？")) {
            getSelection().removeAllRanges();
            return;
          }
        }
        ctx.found = null;
        ctx.error = "";
        if (data().prompts) delete data().prompts[tab];
        quote = q;
        ctx.scope = "选文";
        if (hasShelf() && tab === "问 AI") {
          ctx.related = q;
          ctx.active = null;
          ctx.ranked = null;
        }
        const bar = $("#tools");
        bar.innerHTML = [
          ...(hasShelf() ? ["相关问答"] : live ? ["翻译", "解释", "分析"] : []),
          "高亮",
          "笔记",
          ...(g.code ? ["讨论"] : []),
        ]
          .map((x) => btn("tool:" + x, x))
          .join("");
        bar.hidden = false;
        bar.style.left =
          Math.max(4, Math.min(innerWidth - bar.offsetWidth - 5, b.left)) +
          "px";
        bar.style.top =
          (b.top > 115 ? b.top - bar.offsetHeight - 7 : b.bottom + 7) + "px";
        if (["笔记", "讨论", "问 AI"].includes(tab)) panel();
      },
      marks(n) {
        if (ctx !== state) return [];
        return notes
          .filter((a) => a.page === n)
          .concat(
            ctx.data.hidden
              ? []
              : postList().flatMap((p, i) =>
                  p.page === n ? [{ post: i + 1, text: p.quote }] : [],
                ),
          );
      },
      thread(ids) {
        ctx.filter = ids;
        switchTo("讨论");
        $("#stream")?.scrollIntoView({ block: "nearest" });
      },
      position(p) {
        if (ctx !== state) return;
        const prev = ctx.pos.page;
        ctx.pos = p;
        clearTimeout(ctx.savePos);
        const positionKey = key() + "/pos";
        ctx.savePos = setTimeout(() => save(positionKey, p), 110);
        star();
        if (
          prev !== p.page &&
          tab === "问 AI" &&
          ctx.scope === "本页" &&
          $("#scopeText")
        )
          $("#scopeText").textContent = labelPage(p.page);
        if (live && g.code && !teacher && !practice() && ctx.sent !== p.page) {
          clearTimeout(ctx.visit);
          ctx.visit = setTimeout(() => {
            ctx.sent = p.page;
            api("visit", { code: g.code, page: p.page }).catch(() => {});
          }, 800);
        }
      },
      indexed(pages, toc) {
        if (ctx !== state) return;
        ctx.pages = pages;
        ctx.toc = ctx.guide
          ? ctx.guide.toc.map(([page, title]) => ({ page, title }))
          : toc;
        ctx.terms = ctx.guide?.terms || terms(pages);
        if ($("#chapters")) $("#chapters").innerHTML = chapterList();
        if (tab === "导读" && !$("aside textarea:focus")) panel();
      },
    });
    if (ctx === state) reader = flow;
  } catch (e) {
    if (state === ctx) $("#pdf").textContent = "打开失败。" + e.message;
  }
}
const hideTools = () => {
  if ($("#tools")) $("#tools").hidden = true;
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#tools")) hideTools();
});
function star() {
  if ($("#star"))
    $("#star").textContent = data().marks.includes(state.pos.page) ? "★" : "☆";
}
actions.bookmark = () => {
  const n = state.pos.page,
    a = data().marks;
  if (a.includes(n)) a.splice(a.indexOf(n), 1);
  else a.push(n);
  storeState();
  star();
  if (!$("#outline").hidden) outline();
};
actions.prev = () => reader.show(state.pos.page - 1);
actions.next = () => reader.show(state.pos.page + 1);
actions.less = () => reader.zoom(-0.2);
actions.more = () => reader.zoom(0.2);
actions.focus = () => {
  $("#focus").textContent = $(".work").classList.toggle("focus")
    ? "退出专注"
    : "专注";
};
actions.jump = (n, b) => {
  if (!reader) {
    notice("正在打开 PDF，请稍后再定位。");
    return;
  }
  if (dialog.open) dialog.close();
  $("#outline").hidden = true;
  if (b?.dataset.text) {
    state.lastEvidence = { page: +n, text: b.dataset.text };
    if (!$("#returnPage")) {
      state.returnPos = { ...state.pos };
      $("#pdf").insertAdjacentHTML(
        "beforeend",
        `<button id="returnPage" data-act="resume">↩ 返回第 ${state.pos.page} 页</button>`,
      );
    }
  }
  reader.show(+n, b?.dataset.text);
  if (innerWidth <= 740) $("#pdf").scrollIntoView();
};
actions.resume = () => {
  const { page, offset } = state.returnPos;
  $("#returnPage")?.remove();
  reader.show(page, "", offset);
};
document.addEventListener("keydown", (e) => {
  if (!state || dialog.open) return;
  if (e.key === "Escape") {
    hideTools();
    if (!$("#outline").hidden) {
      $("#outline").hidden = true;
      $(".pdf-controls [data-act=nav]")?.focus();
    } else if ($(".work.focus")) actions.focus();
  }
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === "f" &&
    reader &&
    !e.target.closest("textarea,input,aside")
  ) {
    e.preventDefault();
    if ($("#outline").hidden) actions.nav();
    $("#find").select();
  }
});
document.addEventListener("pointerdown", (e) => {
  if (state && !dialog.open && !e.target.closest("#outline,[data-act=nav]"))
    $("#outline").hidden = true;
});
actions.nav = () => {
  const el = $("#outline");
  el.hidden = !el.hidden;
  if (!el.hidden) {
    outline();
    $("#find").focus();
  }
};
function chapterList() {
  return (
    state.toc.map((o) => linkPage(o.page, o.title)).join("") ||
    (state.pages.length
      ? "<p>未识别章节，可按页浏览</p>"
      : "<p>正在识别章节…</p>")
  );
}
function outline() {
  const el = $("#outline");
  el.innerHTML = `<nav><b>论文导航</b>${btn("nav", "收起", "link")}</nav><input id="find" aria-label="搜索原文" type="search" placeholder="搜索原文"><div id="hits"></div><h4>章节</h4><div id="chapters">${chapterList()}</div><h4>书签与标注</h4>${
    data()
      .marks.map((n) => linkPage(n, "★ 书签"))
      .join("") +
      notes
        .filter((n) => n.text)
        .map((n) => linkPage(n.page, n.text.slice(0, 25)))
        .join("") || "<small>点击 ☆ 收藏当前页</small>"
  }${item.code ? btn("hidePeers", data().hidden ? "显示共同批注" : "隐藏共同批注", "link") : ""}`;
  $("#find").oninput = async (e) => {
    const s = e.target.value.trim().toLowerCase();
    if (!s) {
      $("#hits").innerHTML = "";
      return;
    }
    const pages = await reader.ready;
    if (!e.target.isConnected || e.target.value.trim().toLowerCase() !== s)
      return;
    $("#hits").innerHTML =
      pages
        .flatMap((p, i) => {
          const j = p.toLowerCase().indexOf(s);
          if (j < 0) return [];
          const text = p.slice(Math.max(0, j - 28), j + s.length + 40);
          return [`<p>${cite({ page: i + 1, text })} ${esc(text)}</p>`];
        })
        .join("") || "未找到原文";
  };
}
actions.hidePeers = () => {
  data().hidden = !data().hidden;
  storeState();
  reader.refreshMarks();
  outline();
};
function persistComposer() {
  if (!["讨论", "笔记", "问 AI"].includes(tab)) return;
  const c = data().contexts;
  if (!quote && data().prompts) delete data().prompts[tab];
  if (
    !drafts[tab]?.trim() &&
    !quote &&
    !(tab === "讨论" && reply) &&
    !(tab === "笔记" && state.edit != null)
  ) {
    delete c[tab];
    storeState();
    return;
  }
  const q = quote
    ? {
        text: quote.text,
        page: quote.page,
        rects: quote.rects,
        document: quote.document,
      }
    : null;
  c[tab] = {
    quote: q,
    ...(tab === "笔记"
      ? { edit: state.edit }
      : tab === "讨论"
        ? { reply, revise: state.revise }
        : {}),
  };
  storeState();
}
function switchTo(t, explicit = false) {
  if (!explicit && t !== tab)
    quote =
      data().contexts[t]?.quote ||
      (!drafts[t] && tab === "问 AI" && t === "笔记" ? quote : null);

  state.scroll[tab] = $("aside").scrollTop;
  tab = t;
  hideTools();
  if ($(".work").classList.contains("focus")) actions.focus();
  panel();
  $("aside").scrollTop = state.scroll[t] || 0;
  if (innerWidth <= 740) $("aside").scrollIntoView();
}
actions.tab = (t) => switchTo(t);
actions.clear = () => {
  quote = null;
  state.scope = "全文";
  hideTools();
  panel();
};
actions.tool = (t) => {
  hideTools();
  getSelection().removeAllRanges();
  if (t === "相关问答") {
    state.active = null;
    state.related = quote;
    state.ranked = null;
    switchTo("问 AI", true);
    $("aside").scrollTop = 0;
    return;
  }
  if (t === "高亮") return keep("高亮", quote);
  if (["笔记", "讨论"].includes(t)) {
    switchTo(t, true);
    $("#draft").focus();
    return;
  }
  switchTo("问 AI", true);
  return ask(t, t + "这段选文");
};
function keep(body, q, reflect = false) {
  const note = { ...q, body, reflect, kind: "note" };
  save(key(), [note, ...notes]);
  notes.unshift(note);
  if (state.edit != null) {
    state.edit++;
    if (data().contexts.笔记) data().contexts.笔记.edit=state.edit;
    storeState();
  }
  reader?.refreshMarks();
  quote = body === "高亮" && drafts[tab] ? data().contexts[tab]?.quote : null;
  state.scope = "全文";
  panel();
  notice("已保存" + (reflect ? "反思" : body === "高亮" ? "高亮" : "笔记"));
}
function guide() {
  const g = state.guide,
    pages = state.pages;
  const routes = g
    ? [
        g.route.slice(0, 2).concat(g.route.at(-1)),
        g.route,
        [...g.route].reverse(),
      ]
    : [
        [1, state.toc.at(-1)?.page || pages.length],
        state.toc.map((x) => x.page),
        state.toc.map((x) => x.page).reverse(),
      ];
  const idx = state.route || 0;
  const txt = pages[0] || "",
    start = txt.search(/abstract|摘要/i);
  return (
    taskLine() +
    `<h3>从哪里开始读？</h3><p>${esc(g?.brief || (!pages.length ? "正在提取文本…" : txt ? txt.slice(Math.max(0, start), Math.max(0, start) + 340) : "没有可提取的文字，可用书签和笔记阅读。"))}</p><small>${g ? "编辑导读" : "首页原文节选"}</small>
 ${hasShelf() ? btn("tab:问 AI", "体验 AI 论文问答 →", "openShelf") : ""}<h4>阅读路线</h4><div class="chips">${["快速了解", "深入理解", "批判性阅读"].map((x, i) => btn("route:" + i, x, i === idx ? "active" : "")).join("")}</div>
 ${[...new Set(routes[idx].filter(Boolean))].map((n) => linkPage(n, state.toc.find((t) => t.page === n)?.title || labelPage(n))).join("") || btn("nav", "打开目录", "link")}
 <h4>${g ? "核心概念" : "文中高频词"}</h4>${(state.terms || g?.terms || []).map((t, i) => btn("term:" + i, esc(t), "term")).join("")}
 <h4>我的阅读目标</h4>${box("goal", "读完后，你想回答什么问题？", data().goal)}<small>自动保存到个人成果</small><br>${!live ? "" : btn("overview", "AI 梳理全文", "link")}`
  );
}
actions.route = (i) => {
  state.route = +i;
  panel();
};
actions.term = (i) => {
  const term = (state.terms || state.guide.terms)[i].split(" · ")[0];
  quote = null;
  state.scope = "全文";
  if (hasShelf() && shelf().length) {
    const idx = matches(term)[0];
    if (idx != null) return actions.prepared(idx);
  }
  if (!live) {
    drafts["问 AI"] = term;
    switchTo("问 AI", true);
    return hasShelf() ? searchShelf(term) : actions.localFind();
  }
  drafts["问 AI"] = "文中如何使用 " + term + " 这个概念？";
  switchTo("问 AI", true);
};
actions.overview = () => {
  quote = null;
  state.scope = "全文";
  switchTo("问 AI", true);
  return ask("概览", "梳理研究问题、方法、结论和局限。");
};
function panel() {
  persistComposer();
  const tabs = [
    "导读",
    "问 AI",
    "笔记",
    ...(item.code ? ["讨论"] : []),
    "成果",
  ];
  if (teacher) tabs[0] = "小组";
  const side = $("aside"),
    scroll = side.scrollTop;
  const render = {
    导读: guide,
    小组: groupInfo,
    笔记: notebook,
    讨论: discussion,
    "问 AI": chat,
    成果: results,
  };
  side.innerHTML =
    `<nav>${tabs.map((t) => btn("tab:" + t, t === "问 AI" && !live && !hasShelf() ? "查原文" : t, t === tab ? "active" : "")).join("")}</nav>` +
    render[tab]();
  side
    .querySelectorAll("nav button")
    .forEach((b) =>
      b.setAttribute("aria-pressed", b.classList.contains("active")),
    );
  if (data().prompts?.[tab] && $("#draft") && quote)
    $("#draft").insertAdjacentHTML(
      "beforebegin",
      `<p class="promptLine">${esc(data().prompts[tab])}</p>`,
    );
  side.scrollTop = scroll;
  if ($("#draft"))
    $("#draft").oninput = (e) => {
      drafts[tab] = e.target.value;
      persistComposer();
    };
  if (!live && tab === "问 AI" && $("#draft"))
    $("#draft").onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        $("aside [data-act=submit]").click();
      }
    };
  for (const k of ["goal", "report", "reflection", "summary"])
    if ($("#" + k))
      $("#" + k).oninput = (e) => {
        data()[k] = e.target.value;
        storeState();
      };
}
// The public shelf is scoped to known paper IDs. User PDFs never inherit sample answers.
const hasShelf = () => !live && !!state?.guide;
const shelf = () => state?.answers || [];
const folded = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
function matches(query) {
  const text = folded(query);
  if (text.length < 2) return [];
  const grams = [
    ...new Set(Array.from(text.slice(1), (_, i) => text.slice(i, i + 2))),
  ];
  return shelf()
    .map((a, i) => {
      const corpus = folded(a.question + " " + a.tags);
      let score = grams.filter((g) => corpus.includes(g)).length;
      for (const term of a.tags.split(" ")) {
        const word = folded(term);
        if (word.length >= 2 && text.includes(word)) score += word.length * 2;
      }
      if (text === folded(a.question)) score += 100;
      return { i, score };
    })
    .filter((x) => x.score >= Math.min(3, grams.length))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.i);
}
function questionButton(i) {
  const entry = shelf()[i];
  const seen = data().chat.some((x) => x.prepared === i);
  return btn(
    "prepared:" + i,
    `<small>${entry.kind}</small><span>${esc(entry.question)}</span><span aria-hidden="true">${seen ? "✓" : "›"}</span>`,
    "sampleQ",
  );
}
function readingShelf() {
  if (!state.answers)
    return `<p>${state.loadError ? "问答暂时不可用，可继续检索原文。" : "正在读取论文问答…"}</p>`;
  const entry = shelf()[state.active],
    chosen = state.related;
  const history = data().chat;
  const heading = `<div class="shelfTitle"><strong>论文问答</strong>${entry ? btn("shelf", "全部 8 问", "link") : "<small>8 个问题</small>"}</div>`;
  const search = `<div class="sampleSearch"><input id="draft" type="search" aria-label="搜索预生成问题或原文" placeholder="输入问题或关键词" value="${esc(drafts[tab])}">${btn("submit", "查找", "primary")}</div>`;
  const note =
    '<small class="origin">以下回答由 AI 根据论文预先生成。输入问题可匹配已有问答或查找原文。</small>';
  if (entry) {
    const index = history.findIndex((x) => x.prepared === state.active);
    return (
      heading +
      qaCard(history[index], index) +
      `<div class="think"><b>换你判断</b><p>${esc(entry.think)}</p>${btn("respondSample", "写下我的看法", "link")}${item.code ? btn("sampleDiscuss", "带到讨论", "link") : ""}</div><h4>继续追问</h4>${questionButton(entry.next)}${search}`
    );
  }
  const ranked = state.ranked;
  const ids = shelf().map((_, i) => i);
  const related = chosen
    ? ids.filter((i) => shelf()[i].refs.some((r) => r.page === chosen.page))
    : [];
  const rest = ids.filter((i) => !related.includes(i));
  const list = ranked
    ? `${btn("shelf", "‹ 全部问题", "link")}<p>${ranked.length ? "相关的预生成回答" : "没有匹配的预生成回答。试试检索原文中的英文术语。"}</p>${ranked.map(questionButton).join("")}`
    : (chosen
        ? `${excerpt(chosen)}${btn("shelf", "移除选文", "link")}<h4>${related.length ? "同页问答" : "这页还没有预设问题，可查看全文问答"}</h4>${related.map(questionButton).join("")}`
        : "") + rest.map(questionButton).join("");
  return (
    heading +
    note +
    search +
    list +
    `<div id="answer">${state.error ? esc(state.error) : ""}${state.found?.length ? `<details ${ranked && !ranked.length ? "open" : ""}><summary>原文检索 · ${state.found.length} 段候选</summary>${state.found.map(excerpt).join("")}</details>` : ""}</div>`
  );
}
actions.shelf = () => {
  state.active = null;
  state.related = null;
  state.ranked = null;
  state.found = null;
  state.error = "";
  panel();
  $("aside").scrollTop = 0;
};
actions.prepared = (i) => {
  i = Number(i);
  const a = shelf()[i];
  if (!a) return;
  state.lastEvidence = null;
  state.active = i;
  state.related = null;
  state.ranked = null;
  state.found = null;
  state.error = "";
  if (!data().chat.some((x) => x.prepared === i)) {
    data().chat.push({
      prepared: i,
      mode: a.kind,
      model: "AI 预生成",
      question: a.question,
      answer: a.answer,
      refs: a.refs,
    });
    storeState();
  }
  switchTo("问 AI", true);
  $("aside").scrollTop = 0;
};
function respondSample(t) {
  if (drafts[t]?.trim()) {
    switchTo(t);
    notice("已恢复草稿。请先保存，再带入新证据。");
    return;
  }
  const a = shelf()[state.active];
  quote =
    a.refs.find(
      (r) =>
        r.page === state.lastEvidence?.page &&
        r.text === state.lastEvidence.text,
    ) || a.refs[0];
  if (t === "笔记") state.edit = null;
  else {
    state.revise = false;
    reply = null;
  }
  data().prompts ??= {};
  data().prompts[t] = a.think;
  switchTo(t, true);
  const field = $("#draft");
  field.placeholder = "我的判断是……因为原文中……";
  field.focus();
}
actions.respondSample = () => respondSample("笔记");
actions.sampleDiscuss = () => respondSample("讨论");
async function searchShelf(question) {
  const ctx = state,
    ranked = matches(question);
  if (ranked.length && folded(question) === folded(shelf()[ranked[0]].question))
    return actions.prepared(ranked[0]);
  ctx.ranked = ranked;
  ctx.related = null;
  ctx.active = null;
  ctx.found = null;
  ctx.error = "";
  panel();
  $("aside").scrollTop = 0;
  if (!reader) return;
  const pages = await reader.ready;
  if (state !== ctx || ctx.ranked !== ranked) return;
  ctx.found = ranked.length
    ? retrieve(pages, question, "全文", null, ctx.pos.page)
    : literalMatches(pages, question).slice(0, 6);
  if (tab === "问 AI" && !$("#draft")?.matches(":focus")) panel();
}

function qaCard(x, i) {
  const text = esc(x.answer)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[E(\d+)\]/g, (_, n) =>
      x.refs[n - 1] ? cite(x.refs[n - 1]) : "〔未匹配〕",
    );
  return `<article><small>${esc(x.mode)} · ${esc(x.model)}</small><h4>${esc(x.question)}</h4><div class="prose">${text}</div><div class="answerRefs"><small>${x.prepared != null ? "原文页" : "检索页"}</small>${x.refs
    .filter((r, i, a) => a.findIndex((y) => y.page === r.page) === i)
    .map(cite)
    .join(
      "",
    )}</div><details><summary>核对原文 · ${x.refs.length} 段</summary>${x.refs.map((r, j) => `<small>E${j + 1}</small>` + excerpt(r)).join("")}</details>${btn("toNote:" + i, "带入笔记", "link")}</article>`;
}
function literalMatches(pages, query) {
  return pages.flatMap((p, i) => {
    const j = p.toLowerCase().indexOf(query.toLowerCase());
    return j < 0
      ? []
      : [
          {
            page: i + 1,
            text: p.slice(Math.max(0, j - 70), j + query.length + 100),
          },
        ];
  });
}
actions.localFind = async () => {
  const ctx = state,
    query = check(val("draft"), "请填写原文关键词。");
  check(reader, "正在打开 PDF，请稍后重试。");
  const pages = await reader.ready;
  if (ctx !== state) return;
  ctx.found = literalMatches(pages, query);
  if (tab === "问 AI") panel();
};
function chat() {
  if (!live && (!hasShelf() || state.loadError))
    return `<h3>查找原文</h3><p>${state.loadError ? "论文问答暂时无法加载。" : "公开版的 AI 问答仅适用于三篇测试论文。"}输入论文中的词句，点击页码回到原文。</p><div class="sampleSearch"><input id="draft" type="search" aria-label="原文关键词" placeholder="输入原文关键词" value="${esc(drafts[tab])}">${btn("submit", "查找", "primary")}</div>${state.found ? `<small>找到 ${state.found.length} 页</small>` + state.found.map(excerpt).join("") : ""}`;
  if (hasShelf() && !state.loadError) return readingShelf();
  const scope =
    state.scope === "选文" && !quote
      ? "全文"
      : state.scope || (quote ? "选文" : "全文");
  return `<div class="chips">${["全文", "本页", ...(quote ? ["选文"] : [])].map((t) => btn("scope:" + t, t === scope ? "✓ " + t : t, t === scope ? "active" : "")).join("")}</div>
 ${quote && scope === "选文" ? excerpt(quote) + btn("clear", "移除选文", "link") : `<p id="scopeText">${scope === "本页" ? labelPage(state.pos.page) : "按问题检索全文，点击页码核对证据。"}</p>`}
 ${box("draft", scope === "全文" ? "研究设计有哪些局限？" : "哪里还没读懂？", drafts[tab])}
 <div class="chips">${btn("submit", busy ? "正在处理…" : "发送问题", "primary")}${btn("findRefs", "只查原文", "link")}</div>
 <details><summary>试试这些问题</summary>${(scope === "选文" ? ["拆解这句话的逻辑和指代", "这段证据支持因果推断吗？", "用一个例子解释这段话"] : ["研究如何分组？样本是否随机？", "哪些证据支持主要结论？", "作者承认了哪些局限？"]).map((q) => btn("example", q, "link")).join("")}</details>
 <small>模型请求包含相关片段和近期对话。回答需核对。</small>
 <div id="answer">${state.error ? `<p class="error">${esc(state.error)}</p>` : ""}${state.found ? state.found.map(excerpt).join("") : ""}</div>
 ${data().chat.map(qaCard).reverse().join("")}`;
}
actions.example = (_, b) => {
  drafts[tab] = b.textContent;
  storeState();
  panel();
  $("#draft").focus();
};
actions.scope = (s) => {
  state.scope = s;
  panel();
};
actions.toNote = (i) => {
  const a = data().chat[i];
  if (state.edit != null || drafts["笔记"]?.trim()) {
    switchTo("笔记");
    notice("请先保存当前笔记，再带入回答。");
    return;
  }
  state.edit = null;
  drafts["笔记"] = [
    drafts["笔记"],
    (a.prepared != null ? "AI 预生成 · " : "AI 参考 · ") +
      a.question +
      "\n" +
      a.answer.replace(/\[E(\d+)\]/g, (_, n) =>
        a.refs[n - 1] ? "（第 " + a.refs[n - 1].page + " 页）" : "",
      ),
  ]
    .filter(Boolean)
    .join("\n");
  quote =
    a.refs.find(
      (r) =>
        r.page === state.lastEvidence?.page &&
        r.text === state.lastEvidence.text,
    ) || a.refs[0];
  storeState();
  switchTo("笔记", true);
};
function pack(refs) {
  return refs
    .map((x, i) => "[E" + (i + 1) + "] 第" + x.page + "页 " + x.text)
    .join("\n");
}
async function ask(mode, question, only = false) {
  if (hasShelf() && !state.loadError && !only) {
    if (mode === "检查") {
      state.related = quote;
      state.active = null;
      state.ranked = null;
      panel();
      $("aside").scrollTop = 0;
      return;
    }
    return searchShelf(question);
  }
  if (!quote && state.scope === "选文") state.scope = "全文";
  check(!busy, "请等待上一个问题完成。");
  check(reader, "PDF 正在打开。");
  const ctx = state,
    scope = mode || ctx.scope || (quote ? "选文" : "全文"),
    q = ["全文", "本页", "概览"].includes(scope) ? null : quote;
  const input = drafts["问 AI"],
    page = ctx.pos.page;
  busy = true;
  ctx.error = "";
  ctx.found = null;
  panel();
  try {
    const pages = await reader.ready;
    if (ctx !== state) return;
    const history = data()
      .chat.slice(-2)
      .map((x) => x.question + " " + x.answer.slice(0, 380))
      .join("\n");
    const refs = retrieve(
      pages,
      question +
        (/它|这个|上述|上面|为什么|那|他们|这些|补充|继续|that|this|they/i.test(
          question,
        )
          ? " " + (data().chat.at(-1)?.question || "")
          : ""),
      scope,
      q,
      page,
    );
    check(refs.length, "没有可检索的文字，扫描件需要先做 OCR。");
    if (only || !live) {
      ctx.found = refs;
      if (!only) ctx.error = "AI 未连接。公开版仅提供原文检索，未生成回答。";
      return;
    }
    ctx.found = refs;
    const r = await api("ask", {
      mode: scope,
      evidence: pack(refs),
      question,
      history: mode ? "" : history,
    });
    ctx.found = null;
    if (state !== ctx) return;
    data().chat.push({ ...r, question, refs, mode: scope });
    if (!mode && drafts["问 AI"] === input) drafts["问 AI"] = "";
    storeState();
  } catch (e) {
    ctx.error = e.message;
  } finally {
    if (ctx === state) {
      busy = false;
      if (tab === "问 AI") {
        panel();
        $("aside").scrollTop = 0;
      }
    }
  }
}
actions.findRefs = () =>
  ask(null, check(val("draft"), "请输入一个问题或关键词。"), true);
function notebook() {
  return (
    `${quote ? excerpt(quote) + btn("clear", "移除选文", "link") : "<p>选取原文，或直接记录想法。</p>"}
 ${box("draft", "这段话改变了你的哪一个判断？", drafts[tab])}
 ${btn("submit", state.edit != null ? "保存修订" : "保存笔记", "primary")}${state.edit != null ? btn("cancelEdit", "取消", "link") : ""}
 <h3>个人记录 · ${notes.length}</h3><small>只保存在此浏览器</small>` +
    notes
      .map(
        (
          n,
          i,
        ) => `<article>${n.reflect ? "<b>反思</b>" : ""}${excerpt(n)}<div class="prose">${esc(n.body)}</div>
 ${!live && !hasShelf() ? "" : btn("check:" + i, hasShelf() ? "对照问答" : "检查观点", "link")}${btn("edit:" + i, "修订", "link")}${item.code && n.text ? btn("discuss:" + i, "带到讨论", "link") : ""}
 ${n.history?.length ? `<details><summary>之前的版本</summary>${n.history.map((v) => excerpt(v) + esc(v.body)).join("<hr>")}</details>` : ""}</article>`,
      )
      .join("")
  );
}
function canReplace(t) {
  return (
    !drafts[t]?.trim() ||
    confirm("「" + t + "」里有未保存的草稿。确定替换这份草稿吗？")
  );
}
actions.edit = (i) => {
  if (!canReplace("笔记")) return;
  state.edit = +i;
  quote = notes[i].text ? notes[i] : null;
  drafts[tab] = notes[i].body;
  panel();
  $("#draft").focus();
};
actions.cancelEdit = () => {
  state.edit = null;
  drafts["笔记"] = "";
  quote = null;
  panel();
};
actions.discuss = (i) => {
  if (!canReplace("讨论")) return;
  const n = notes[i];
  drafts["讨论"] = n.body;
  quote = n;
  reply = null;
  state.revise = false;
  switchTo("讨论", true);
};
actions.check = (i) => {
  const n = notes[i];
  quote = n.text ? n : null;
  state.scope = quote ? "选文" : "全文";
  switchTo("问 AI", true);
  return ask("检查", "检查我的观点，找出证据不足之处并追问：" + n.body);
};
function discussion() {
  const ids = state.filter,
    all = postList();
  const empty = !all.some((p) => p.author !== "老师" && !mine(p));
  const label = state.revise
    ? "提交修订"
    : reply
      ? teacher
        ? "发布审阅"
        : "发送回应"
      : teacher
        ? "发起讨论"
        : "提交观点";
  return (
    taskLine() +
    `
 ${quote ? excerpt(quote) + btn("clear", "移除选文", "link") : ""}
 ${reply ? `<p>${state.revise ? "修订" : "回复"} #${reply} · ${esc(all[reply - 1].author)} ${btn("reply:0", "取消", "link")}</p>` : ""}
 ${box("draft", teacher ? "提出一个值得讨论的问题…" : reply ? "回应同伴，或解释你为何改变看法…" : "拖选一句原文，再写下你的判断…", drafts[tab])}
 ${btn("submit", label, "primary")}${btn("refresh", "刷新", "link")}${btn("compare", "对比观点", "link")}
 <div id="stream">${ids ? btn("all", "查看全部讨论", "link") : ""}${empty ? "<p>还没有同伴提交</p>" : ""}
 ${all
   .map((p, i) =>
     ids && !ids.includes(i + 1) && !ids.includes(p.ref)
       ? ""
       : `<article><b>#${i + 1}　${esc(p.author)}</b> <small>${p.sample ? "模拟 · " : ""}${p.kind} ${p.ref ? "#" + p.ref : ""}</small>${excerpt(p)}<div class="prose">${esc(p.body)}</div>${btn("reply:" + (i + 1), teacher ? "审阅" : "回应", "link")}${mine(p) && ["观点", "修订"].includes(p.kind) ? btn("revise:" + (i + 1), "修订观点", "link") + (!live && !hasShelf() ? "" : btn("critique:" + (i + 1), hasShelf() ? "对照问答" : "检查观点", "link")) : ""}</article>`,
   )
   .reverse()
   .join("")}</div>`
  );
}
actions.critique = (i) => {
  const p = postList()[i - 1];
  quote = { text: p.quote, page: p.page };
  switchTo("问 AI", true);
  return ask("检查", "检查我的观点并提出反例或追问：" + p.body);
};
actions.reply = (i) => {
  if (state.revise) {
    if (!canReplace("讨论")) return;
    drafts["讨论"] = "";
    quote = null;
  }
  state.revise = false;
  reply = +i || null;
  panel();
  $("#draft").focus();
};
actions.revise = (i) => {
  if (!canReplace("讨论")) return;
  const p = postList()[i - 1];
  state.revise = true;
  reply = +i;
  quote = { text: p.quote, page: p.page };
  drafts[tab] = p.body;
  panel();
  $("#draft").focus();
};
actions.all = () => {
  state.filter = null;
  panel();
};
actions.compare = () => {
  modal(
    "观点对比",
    `<p>比较每个判断所用的证据。哪些分歧来自不同的研究问题？</p>${
      postList()
        .map((p, i) =>
          views().includes(p)
            ? `<article><b>#${i + 1}　${esc(p.author)} · ${p.kind}</b><p>${esc(p.body)}</p>${excerpt(p)}${btn("respond:" + (i + 1), "回应", "link")}</article>`
            : "",
        )
        .join("") || "<p>暂无带证据的观点。</p>"
    }${btn("analyze", "分析分歧", "primary")}`,
  );
};
actions.respond = (i) => {
  dialog.close();
  actions.reply(i);
};
actions.refresh = async () => {
  const ctx = state,
    g = await api("get", { code: item.code });
  if (ctx !== state) return;
  item = g;
  reader?.refreshMarks();
  panel();
  notice("已刷新");
};
actions.submit = async () => {
  const body = check(val("draft"), "请填写内容。");
  if (tab === "问 AI")
    return !live && (!hasShelf() || state.loadError)
      ? actions.localFind()
      : ask(null, body);
  if (tab === "笔记") {
    if (state.edit != null) {
      const n = notes[state.edit],
        { history = [], ...old } = n;
      notes[state.edit] = {
        ...quote,
        body,
        kind: "note",
        reflect: n.reflect,
        history: [...history, old],
      };
      save(key(), notes);
      state.edit = null;
      quote = null;
      reader.refreshMarks();
    } else keep(body, quote);
    drafts[tab] = "";
    storeState();
    panel();
    return;
  }
  return publish(
    state.revise
      ? "修订"
      : reply
        ? teacher
          ? "审阅"
          : "回应"
        : teacher
          ? "引导"
          : "观点",
    body,
  );
};
async function publish(kind, body) {
  if (["观点", "修订"].includes(kind))
    check(quote?.text, "请先选择一段原文作为依据。");
  const ctx = state;
  const g = await api("post", {
    kind,
    code: item.code,
    body,
    ref: kind === "反思" ? null : reply,
    quote: quote?.text,
    page: quote?.page,
  });
  if (ctx !== state) return;
  item = g;
  if (kind === "反思") data().reflection = "";
  else drafts["讨论"] = "";
  state.filter = null;
  if (kind !== "反思") {
    state.revise = false;
    reply = quote = null;
    delete data().contexts["讨论"];
  } else quote = data().contexts["讨论"]?.quote || null;
  storeState();
  reader?.refreshMarks();
  tab = "讨论";
  panel();
  $("aside").scrollTop = 0;
  notice("已提交到小组");
}
function groupInfo() {
  const count = new Set(views().map((p) => p.author)).size;
  return `<h3>${live ? "邀请学生" : "在本机体验加入"}</h3><div class="task">小组码　<strong id="invite">${item.code}</strong> ${btn("copy", "复制", "link")}</div><small>${live ? scope : "复制小组码，在同一浏览器返回首页，选择「我是学生」→「加入小组」，用这个码替换体验码。其他设备无法加入。"}</small>
 ${taskLine()}${btn("task", "设计任务", "link")}${btn("refresh", "刷新进度", "link")}
 <h3>提交进度${item.members.length ? ` · ${count} / ${item.members.length} 人提交观点` : ""}</h3>
 ${
   item.members
     .map((n) => {
       const a = postList().filter((p) => p.author === n);
       return `<article><b>${esc(n)}</b>　${item.progress?.[n] ? "最近查看 " + labelPage(item.progress[n]) : ""}<p>${["观点", "回应", "修订", "反思"].map((k) => k + " " + a.filter((p) => p.kind === k).length).join("　")}</p></article>`;
     })
     .join("") || "<p>还没有学生加入</p>"
 }
 ${btn("tab:讨论", "查看讨论与审阅 →", "link")}${btn("analyze", "分析课堂讨论", "link")}`;
}
actions.copy = async () => {
  await navigator.clipboard.writeText(item.code);
  notice("已复制小组码");
};
actions.task = () =>
  modal(
    "设计阅读任务",
    box("task", "设置阅读目标和讨论问题", item.task) +
      btn("suggest", "根据材料拟定任务", "link") +
      '<p id="suggestion"></p>' +
      btn("saveTask", "更新任务", "primary"),
  );
actions.saveTask = async () => {
  item = await api("task", {
    code: item.code,
    task: check(val("task"), "请输入任务。"),
  });
  dialog.close();
  panel();
};
actions.suggest = async () => {
  const d = reader ? item.doc : check(doc, "请先选择材料。"),
    out = $("#suggestion");
  const base = guides[d.id]?.terms[0] || "一个核心概念";
  let body =
    "1. 用自己的话解释" +
    base +
    "。\n2. 从方法或结果中引用原文，说明它支持什么结论。\n3. 比较同伴观点，写出一个局限并修订判断。";
  out.textContent = "正在整理材料…";
  let source = "可编辑的教学模板";
  if (live)
    try {
      let pages;
      if (reader) pages = await reader.ready;
      else {
        const pdf = await (await pdfModule()).loadPaper(d.id);
        pages = [];
        try {
          for (let i = 1; i <= Math.min(pdf.numPages, 50); i++)
            pages.push(
              (await (await pdf.getPage(i)).getTextContent()).items
                .map((x) => x.str)
                .join(" "),
            );
        } finally {
          await pdf.destroy();
        }
      }
      const refs = retrieve(pages, "研究问题 证据 方法 结果", "任务");
      const r = await api("ask", {
        question: "设计三道阅读题",
        mode: "任务",
        evidence: pack(refs),
      });
      body = r.answer.replace(/\[E(\d+)\]/g, (_, i) =>
        refs[i - 1] ? labelPage(refs[i - 1].page) : "",
      );
      if (r.model.toLowerCase().includes("1.5b"))
        body =
          "1. 用自己的话解释" +
          base +
          "。\n2. " +
          body +
          " 请附上页码和原句。\n3. 与同伴对照，找出不同解释并修订判断。";
      source = "AI 辅助草案，请核对后采用";
    } catch {
      source = "模型不可用，提供教学模板";
    }
  if (!out.isConnected) return;
  out.innerHTML = `<small>${source}</small><div class="prose">${esc(body)}</div>${btn("adopt", "采用草案", "link")}`;
  actions.adopt = () => {
    $("#task").value = body.slice(0, 2000);
    out.innerHTML = "";
  };
};
const postText = (p, i) =>
  "#" +
  (i + 1) +
  " " +
  p.author +
  (p.sample ? "（模拟）" : "") +
  " · " +
  p.kind +
  (p.ref ? " #" + p.ref : "") +
  "\n" +
  p.body +
  (p.quote ? "\n第 " + p.page + " 页「" + p.quote + "」" : "");
function snapshot() {
  const a = postList(),
    sources = new Set(views().map((p) => p.page));
  return `共有 ${views().length} 条观点及修订，引用 ${sources.size} 页。\n${[
    ...sources,
  ]
    .map(
      (n) =>
        labelPage(n) +
        " · " +
        views()
          .filter((p) => p.page === n)
          .map((p) => p.author)
          .join("、"),
    )
    .join("\n")}\n未收到回复的观点：${
    a
      .map((p, i) =>
        views().includes(p) && !a.some((x) => x.ref === i + 1)
          ? "#" + (i + 1)
          : "",
      )
      .filter(Boolean)
      .join("、") || "无"
  }`;
}
function structured(a, mode) {
  const lines = a.map((p, i) => ({ p, i })),
    block = (title, test) => {
      const list = lines.filter((x) => test(x.p));
      return (
        title +
        "\n" +
        (list.length
          ? list.map((x) => postText(x.p, x.i)).join("\n\n")
          : "尚无提交")
      );
    };
  return [
    mode === "总结" ? "共同发现（请组员确认后填写）" : "问题与材料覆盖",
    block("观点对照", (p) => p.kind === "观点"),
    block("同伴回应和教师反馈", (p) =>
      ["回应", "引导", "审阅"].includes(p.kind),
    ),
    block("修订与反思", (p) => ["修订", "反思"].includes(p.kind)),
    "仍需验证：不同结论是否用了可比较的证据？",
  ].join("\n\n");
}
async function analyze(mode) {
  const a = postList();
  check(a.length, "还没有小组提交。");
  modal(
    mode === "讨论" ? "讨论分析" : "共同总结草案",
    `<div class="prose">${esc(snapshot())}</div><br><div id="analysis" class="prose"></div>`,
  );
  const el = $("#analysis");
  let body = "",
    source = "";
  if (live) {
    el.textContent = "正在分析组内提交…";
    try {
      const evidence = a.map(postText).join("\n\n");
      check(
        evidence.length <= 12500,
        "提交内容超过模型窗口，已保留全部提交索引。",
      );
      const r = await api("ask", { mode, evidence, question: item.task });
      source = "AI 建议 · " + r.model;
      body = r.answer;
      if (r.model.toLowerCase().includes("1.5b"))
        body =
          "AI 追问（请结合原文核实）\n" + body + "\n\n" + structured(a, mode);
    } catch (e) {
      source = e.message;
    }
  } else source = "公开版按原始提交整理，未调用 AI。";
  if (!el.isConnected) return;
  if (!body) body = structured(a, mode);
  el.innerHTML = `<small>${esc(source)}</small>\n${esc(body)}`;
  if (mode === "总结") {
    el.innerHTML += btn("useReport", "放入共同草稿", "primary");
    actions.useReport = () => {
      data().summary = [
        data().summary || item.reports?.at(-1)?.body || "",
        source,
        body,
      ]
        .filter(Boolean)
        .join("\n\n");
      storeState();
      dialog.close();
      panel();
    };
  } else
    el.innerHTML += a
      .map(
        (p, i) =>
          `<details><summary>#${i + 1} · ${esc(p.author)}</summary>${esc(p.body)}${excerpt(p)}</details>`,
      )
      .join("");
}
actions.analyze = () => analyze("讨论");
actions.synthesize = () => analyze("总结");
function results() {
  const a = personal(),
    v = item.reports || [];
  const shared = teacher || state.shared;
  const steps = [
    ["目标", !!data().goal],
    ["观点", a.some((p) => p.kind === "观点")],
    ["回应", a.some((p) => p.kind === "回应")],
    ["反思", a.some((p) => p.kind === "反思") || notes.some((n) => n.reflect)],
  ];
  return (
    (item.code && !teacher
      ? `<div class="chips">${btn("personal", "个人成果", !shared ? "active" : "")}${btn("shared", "小组成果", shared ? "active" : "")}</div>`
      : "") +
    (shared
      ? `<h3>小组共同报告</h3><p>每次提交保存一个版本，组员可以接续编辑。私人笔记不会自动分享。</p>
 ${btn("refresh", "刷新", "link")}${btn("synthesize", "整理小组提交", "link")}
 ${box("summary", "记录共同发现、分歧和待验证的问题…", data().summary ?? v.at(-1)?.body, 15000)}
 ${btn("commit", "提交新版本", "primary")}${btn("downloadGroup", "导出报告", "link")}${btn("printGroup", "打印 / PDF", "link")}
 ${v
   .map(
     (r, i) =>
       `<details><summary>版本 ${i + 1} · ${esc(r.author)} · 当时共 ${r.count} 条提交</summary><div class="prose">${esc(r.body)}</div></details>`,
   )
   .reverse()
   .join("")}
 <h4>原始贡献</h4>${postList()
   .map(
     (p, i) =>
       `<details><summary>#${i + 1} · ${esc(p.author)} · ${p.kind}</summary>${esc(p.body)}${excerpt(p)}</details>`,
   )
   .join("")}`
      : `${item.code ? `<div class="steps">${steps.map(([k, b]) => `<span>${b ? "✓" : "○"} ${k}</span>`).join("")}</div>` : ""}
 <h3>回顾我的判断</h3><p>${esc(data().goal || "可在导读中写下阅读目标。")}</p>
 ${a.length ? `<details><summary>回看我的 ${a.length} 条提交</summary>${a.map((p) => `<article>${esc(p.body)}${excerpt(p)}</article>`).join("")}</details>` : ""}
 ${box("reflection", "我原来怎样理解？哪条证据或哪位同伴让我修正或坚持了判断？", data().reflection)}
 ${btn("reflect", "保存私人反思", "primary")}${item.code ? btn("share", "提交到小组", "link") : ""}
 ${notes
   .filter((n) => n.reflect)
   .map((n) => `<article>${esc(n.body)}</article>`)
   .join("")}
 <h3>阅读报告</h3><small>整理目标、笔记及版本、AI 对话、讨论与反思。</small>
 ${box("report", "用自己的话总结论文贡献、疑问和下一步…", data().report)}
 ${btn("previewReport", "预览报告", "link")}${btn("download", "导出 Markdown", "link")}${btn("print", "打印 / PDF", "link")}`)
  );
}
actions.shared = () => {
  state.shared = true;
  panel();
};
actions.personal = () => {
  state.shared = false;
  panel();
};
actions.reflect = () => {
  const body = check(val("reflection"), "请填写反思。");
  data().reflection = "";
  storeState();
  keep(body, null, true);
};
actions.share = () => publish("反思", check(val("reflection"), "请填写反思。"));
actions.commit = async () => {
  const body = check(val("summary"), "请填写共同报告。");
  check(body.length <= 15000, "请将共同报告缩短至 15000 字符以内。");
  const active = state,
    updated = await api("report", {
      code: item.code,
      body,
      version: item.reports?.length || 0,
    });
  if (active !== state) return;
  item = updated;
  delete data().summary;
  storeState();
  panel();
  notice("已保存小组版本");
};
function report(shared) {
  const ntext = (n) =>
    n.body + (n.text ? "\n第 " + n.page + " 页「" + n.text + "」" : "");
  return [
    "# " + item.doc.title,
    item.name,
    item.task,
    ...(shared
      ? ["## 小组报告", val("summary")]
      : [
          "## 我的目标",
          data().goal,
          "## 我的总结",
          data().report,
          "## 个人笔记与反思",
          ...notes.map((n) =>
            [
              ...(n.history || []).map((x) => "原观点 · " + ntext(x)),
              ntext(n),
            ].join("\n修订后 · "),
          ),
          "## AI 阅读记录",
          ...data().chat.map(
            (x) =>
              x.question +
              "\n" +
              x.model +
              "\n" +
              x.answer +
              "\n" +
              x.refs
                .map(
                  (r, i) => "[E" + (i + 1) + "] 第 " + r.page + " 页 " + r.text,
                )
                .join("\n"),
          ),
        ]),
    ...(item.code ? ["## 小组讨论", ...postList().map(postText)] : []),
  ]
    .filter(Boolean)
    .join("\n\n");
}
actions.previewReport = () =>
  modal(
    "阅读报告",
    `<div class="prose">${esc(report(false))}</div>${btn("download", "导出 Markdown", "primary")}`,
  );
function download(shared) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([report(shared)], { type: "text/markdown;charset=utf-8" }),
  );
  a.download = (shared ? "小组" : "个人") + "阅读报告.md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
actions.download = () => download(false);
actions.downloadGroup = () => download(true);

async function launch() {
  const id = new URLSearchParams(location.search).get("read");
  if (!live && Object.hasOwn(guides, id)) {
    const selected = (await catalog()).find((p) => p.id === id);
    if (selected) {
      teacher = false;
      const session = { doc: { id, title: selected.title } };
      save("solo", [session, ...read("solo").filter((g) => g.doc.id !== id)]);
      return work(session, true);
    }
  }
  actions.home();
}
launch().catch((e) => {
  actions.home();
  notice(e.message);
});
