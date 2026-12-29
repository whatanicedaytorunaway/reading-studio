import {notebookArt,bindPages} from "./margins.js?v=17";
import { L, lang, languagePicker } from "./locale.js?v=16";
import { guides, demo, retrieve, terms } from "./study.js?v=16";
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
  ? L("请在同一服务地址的独立浏览器中输入小组码。持码即可加入，请妥善分享。")
  : L("公开版小组只保存在当前浏览器。跨设备共读需要部署服务端。");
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
    if (act === "tab" && ev.detail === 0) $(".rail .active")?.focus();
  }
});
function modal(title, body) {
  dialog.setAttribute("aria-labelledby", "dialogTitle");
  dialog.innerHTML = `<nav><h2 id="dialogTitle" tabindex="-1">${title}</h2>${toolButton("close", L("关闭"))}</nav>${body}<p class="error" role="alert"></p>`;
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
function localPractice(g) {
  if (!g) return g;
  const sample = demo(g.doc);
  // Translate only seeded material, leaving real participants and their text intact.
  g.name = L(sample.name);
  g.task = L(sample.task);
  g.posts.forEach((p, i) => {
    if (p.sample && sample.posts[i]) p.body = L(sample.posts[i].body);
  });
  return g;
}
async function api(op, data = {}) {
  if (op === "ask") data.language = lang;
  if (data.code === "READ2027") {
    const g = localPractice(
      read("practice", null) || demo((await catalog())[0]),
    );
    if (op === "join" && !g.me) {
      check(!g.members.includes(data.name), L("请使用其他显示名。"));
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
        L(v.error) ||
          {
            404: L("找不到这个小组，请检查小组码。"),
            409: L("姓名已使用，请换一个显示名。"),
            403: L("当前会话无权操作。请用独立浏览器加入老师创建的小组。"),
          }[r.status] ||
          L("操作失败，请检查输入后重试。"),
      );
    return v;
  }
  if (op === "ask")
    throw Error(L("AI 未连接。公开版无法调用模型，你仍可保存笔记或提交观点。"));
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
    L("本浏览器中没有这个小组，请核对小组码。"),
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
const topics = [
  L("STEM 学生如何备考？"),
  L("行为描述如何改变意图判断？"),
  L("代理指标何时失效？"),
];
const logo = `<svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36"><path fill="currentColor" d="M2 5.6C2 4.6 2.8 4 3.8 4.1 9 4.4 13.2 6 16.7 8.6V33C13 30.3 9.2 29 3.7 28.5 2.7 28.4 2 27.7 2 26.7Z"/><path fill="#bf663c" d="M19 8.6C22.7 5.8 27.6 4.3 32 4.1 33.2 4 34 4.7 34 5.8V23C34 24.6 33.2 25.5 31.8 25.8L26.8 27 19 33Z"/><path d="M7 12 12 13.7M7 17 12 18.7" stroke="white" stroke-width="2" stroke-linecap="round"/><path fill="white" d="M22 12.5Q22 11 23.5 10.7L29.5 9.2Q31 8.9 31 10.4V16.2Q31 17.7 29.5 18L26 18.9 22 22.5Z"/></svg>`;
function recordCard(g, i) {
  const k = [teacher ? "teacher" : "student", g.code || g.doc.id].join("/");
  const pos = read(k + "/pos", {}),
    work = read(k + "/work", {}),
    count = read(k).length;
  const draft = ["笔记", "讨论"].find((t) => work.drafts?.[t]?.trim());
  const progress = teacher
    ? [
        g.members.length +
          (lang === "en" && g.members.length === 1 ? " member" : L(" 位成员")),
        new Set(
          g.posts
            .filter((p) => ["观点", "修订"].includes(p.kind))
            .map((p) => p.author),
        ).size + L(" 人提交"),
        pending(g).length + L(" 条待审阅"),
      ]
    : [
        pos.page
          ? L("上次读到第 ") + pos.page + (lang === "en" ? "" : L(" 页"))
          : L("未开始"),
        count + (lang === "en" && count === 1 ? " entry" : L(" 条记录")),
        draft ? L(draft) + (lang === "en" ? " " : "") + L("草稿") : "",
      ];
  return btn(
    "open:" + i,
    `<span class="docIcon">${glyph(g.code ? "小组" : "导读")}</span><span class="recText"><small>${teacher ? L("阅读小组") : g.code ? esc(g.name) : L("个人阅读")}</small><strong>${esc(teacher ? g.name : g.doc.title)}</strong>${teacher ? `<span class="subTitle">${esc(g.doc.title)}</span>` : ""}<span class="recMeta">${progress.filter(Boolean).join("　·　")}</span></span><span class="continue">${teacher ? L("管理小组") : L("继续阅读")} ${glyph("arrow")}</span>`,
    "record",
  );
}
function pending(g) {
  const handled = new Set(
    g.posts.filter((p) => ["审阅", "修订"].includes(p.kind)).map((p) => p.ref),
  );
  return g.posts.flatMap((p, i) =>
    ["观点", "修订"].includes(p.kind) && !handled.has(i + 1) ? [i + 1] : [],
  );
}
const glyph = (k) =>
  icon(
    {
      导读: "M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20",
      笔记: "M19 13v7H4V5h7M9 15l1-4 9-9 3 3-9 9z",
      小组: "M2 20v-2a6 5 0 0112 0v2M5 7a3 3 0 106 0 3 3 0 10-6 0M15 4a3 3 0 010 6m1 3q6 0 6 7",
      "问 AI":
        "M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM19 2v6m-3-3h6",
      讨论: "M4 4H20Q22 4 22 6V16Q22 18 20 18H10L4 22V18Q2 18 2 16V6Q2 4 4 4ZM7 9h10M7 13h6",
      成果: "M5 3H15L20 8V21H5ZM14 3V9H20M9 13H16M9 17H14",
      查原文: "M17 10a7 7 0 11-14 0 7 7 0 1114 0ZM15 15l6 6",
      arrow: "M4 12h16m-7-7 7 7-7 7",
      plus: "M12 4v16M4 12h16",
      expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
      close: "M5 5l14 14M19 5 5 19",
      nav: "M4 5h16M4 12h16M4 19h16",
      mark: "M6 3H18V21L12 17 6 21Z",
      settings:
        "M19.53 8.88 19.94 10.16 22.04 10.49 22.04 13.51 19.94 13.84 19.53 15.12 18.92 16.31 20.16 18.03 18.03 20.16 16.31 18.92 15.12 19.53 13.84 19.94 13.51 22.04 10.49 22.04 10.16 19.94 8.88 19.53 7.69 18.92 5.97 20.16 3.84 18.03 5.08 16.31 4.47 15.12 4.06 13.84 1.96 13.51 1.96 10.49 4.06 10.16 4.47 8.88 5.08 7.69 3.84 5.97 5.97 3.84 7.69 5.08 8.88 4.47 10.16 4.06 10.49 1.96 13.51 1.96 13.84 4.06 15.12 4.47 16.31 5.08 18.03 3.84 20.16 5.97 18.92 7.69ZM15.4 12a3.4 3.4 0 11-6.8 0 3.4 3.4 0 116.8 0",
      home: "M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3Z",
      refresh: "M20 10a8 8 0 10-2 7M20 4v6h-6",
      copy: "M9 9h12v12H9zM5 15H3V3H15V5",
      down: "M6 9l6 6 6-6",
      route:
        "M5 4h11a4 4 0 010 8H8a4 4 0 000 8h11m-3-3 3 3-3 3M6 4a2 2 0 11-4 0 2 2 0 014 0",
      concepts: "M4 4h7l10 10-7 7L4 11ZM8 8h.1",
    }[k],
  );
const icon = (d) =>
  `<svg aria-hidden="true" stroke-linecap="round" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"><path d="${d}"/></svg>`;
actions.home = () => {
  document.title = L("Reading Studio · 共读");
  history.replaceState(null, "", location.pathname);
  const arrow = icon("M4 12h16m-7-7 7 7-7 7");
  main.innerHTML = `<div class="landing">${languagePicker()}<div class="intro">
    ${logo}
    <h1>Reading Studio</h1>
    <p>${L("借助 AI 研读论文，回到原文核对证据，")}${lang === "en" ? " " : "<br>"}${L("在同伴讨论中修正自己的理解。")}</p>
    <div class="roles">
    ${btn("student", L("我是学生") + arrow, "primary")}
    ${btn("teacher", L("我是老师") + arrow)}
    </div></div>${notebookArt("home")}</div>`;
  bindPages();
};
actions.student = () => {
  teacher = false;
  return dashboard();
};
actions.teacher = () => {
  teacher = true;
  return dashboard();
};
const heading = () => (teacher ? L("我的小组") : L("我的阅读"));
function toolButton(action, name, symbol = action) {
  return `<button class="link symbol" data-act="${action}" title="${name}" aria-label="${name}">${glyph(symbol)}</button>`;
}
const header = (title) =>
  `<header class="${title ? "readerHead" : "deskHead"}">${title ? `<button data-act="back" class="link crumb" aria-label="${L("返回")}${lang === "en" ? " " : ""}${heading()}">${logo}${icon("M20 12H4m7-7-7 7 7 7").replace("<svg", '<svg class="backArrow"')}<span>${heading()}</span></button>` + `<button class="paperName" data-act="paperInfo" title="${esc(title)}">${esc(title)}</button>` : '<div class="brand">' + logo + 'Reading Studio</div><span class="roleName">' + (teacher ? L("教师端") : L("学生端")) + "</span>"}<div class="headActions">${toolButton("settings", L("设置"))}${title ? "" : toolButton("home", L("返回首页"))}</div></header>`;
actions.paperInfo = async () => {
  const ctx = state,
    info = ctx.guide
      ? (await catalog()).find((x) => x.id === item.doc.id)
      : null;
  if (ctx !== state) return;
  modal(
    L("阅读材料"),
    `<h3>${esc(item.doc.title)}</h3>${info ? `<p>${esc(info.authors)}</p><p>${esc(info.journal)} · ${info.year}</p><small>DOI ${esc(info.doi)}</small>` : ""}<p>${reader?.count || state.pages.length} ${L("页")}</p>${taskLine()}`,
  );
};
actions.settings = async () => {
  const s = live ? await api("settings") : {};
  modal(
    L("设置"),
    `<h3>${L("模型连接")}</h3><p>${live ? `${L("服务端模型 ·")} ${esc(s.model) || L("未配置")}${L("。管理员在 .env 设置 OPENAI_BASE_URL、OPENAI_MODEL 和可选的 OPENAI_API_KEY 后重启。仅本机地址可用 HTTP。")}` : L("公开版三篇测试论文有预生成问答。自由提问需在本地部署版配置模型。")}</p><br><h3>${L("数据保存")}</h3><p>${L("个人 PDF、笔记和私人反思留在此浏览器。")}${live ? L("请求 AI 时会发送相关原文、问题及近期对话，观点检查和小组分析会发送相应笔记或提交。") : L("查找预生成问答时，问题不会发送给模型。清除网站数据会删除本机记录，请先导出成果。")}${scope}</p>`,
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
function bookmarkCard(){
 if(!rooms.length)return notebookArt(teacher?"teacher":"student");
 const last=read(teacher?"lastGroup":"lastPaper","");
 const ix=Math.max(0,rooms.findIndex(g=>(g.code||g.doc.id)===last));
 const g=rooms[ix],k=[teacher?"teacher":"student",g.code||g.doc.id].join("/");
 const page=read(k+"/pos",{page:1}).page||1;
 const chapter=guides[g.doc.id]?.toc.filter(([n])=>n<=page).at(-1)?.[1];
 const goal=read(k+"/work",{}).goal;
 const heading=teacher?L("阅读任务"):L("继续阅读");
 const meta=teacher?g.name:labelPage(page)+(chapter?"  ·  "+chapter:"");
 return btn("open:"+ix,`<span class="slipHead">${glyph(teacher?"小组":"mark")}${heading}${glyph("arrow")}</span>
 <strong>${esc(meta)}</strong><span class="slipText">${esc(g.task||goal||g.doc.title)}</span>`,"bookmarkSlip")
}
async function dashboard() {
  document.title = heading() + " · Reading Studio";
  const controls =
    btn(
      "choose",
      glyph("plus") + (teacher ? L("创建阅读小组") : L("开始个人阅读")),
      "primary",
    ) + (teacher ? "" : btn("join", glyph("小组") + L("加入小组")));
  const list = (await api("list")).filter((g) =>
    teacher ? !live || g.teacher : g.me,
  );
  const practice = localPractice(read("practice", null));
  if (!teacher && practice?.me) list.unshift(practice);
  rooms = teacher ? list : [...read("solo"), ...list];
  main.innerHTML =
    header("") +
    `<section class="desk ${rooms.length ? "" : "empty"}">
 <div class="deskHero"><div class="deskCopy"><h1>${heading()}</h1>
 <p>${rooms.length ? (teacher ? L("查看各组进度，跟进学生的观点与修订。") : L("打开一篇论文，继续上次的阅读。")) : teacher ? (live ? L("选择论文，布置阅读任务，邀请学生一起讨论。") : L("选择论文、设置任务，在当前浏览器体验师生共读。")) : L("上传 PDF 开始研读，或加入老师的阅读小组。")}</p>
 <div class="deskActions">${controls}</div></div>${bookmarkCard()}</div>
 ${rooms.length ? `<div class="collection"><div class="collectionBar"><h2>${teacher ? L("阅读小组") : L("阅读记录")} <small>${rooms.length}</small></h2><label>${glyph("查原文")}<input type="search" id="libraryQuery" aria-label="${L("搜索阅读记录")}" placeholder="${teacher ? L("搜索小组或论文") : L("搜索论文或小组")}"></label></div><div id="records"></div></div>` : ""}</section>`;
  bindPages();
  if (rooms.length) {
    const filter = () => {
      const term = $("#libraryQuery").value.trim().toLowerCase();
      $("#records").innerHTML =
        rooms
          .map((g, i) =>
            [g.name, g.doc.title].join(" ").toLowerCase().includes(term)
              ? recordCard(g, i)
              : "",
          )
          .join("") || `<p>${L("没有匹配的记录，请换个关键词。")}</p>`;
    };
    $("#libraryQuery").oninput = filter;
    filter();
  }
}
actions.open = (i) => work(rooms[i]);
actions.choose = () => {
  doc = file = null;
  modal(
    teacher ? L("创建阅读小组") : L("开始个人阅读"),
    `${teacher ? `<label>${L("小组名称")}<input id="name" maxlength="80" placeholder="${L("例如，教育研究共读组")}"></label>` : ""}
 <label class="upload">${L("↑　上传 PDF")}<span class="dropHint"> ${L("或拖到这里")}</span><input class="sr" type="file" id="file" accept=".pdf,application/pdf"><br><small>${L("最多 30 MB ·")} ${teacher && live ? L("上传至小组服务器") : L("保存在此浏览器")}</small></label>
 ${btn("samples", L("用测试论文试试"), "link")}<div id="papers"></div><div id="chosen" hidden></div>
 ${teacher ? `<label>${L("阅读任务")}<textarea id="task" maxlength="2000" placeholder="${L("请引用一句结论，解释研究设计能支持什么判断。")}"></textarea></label>${btn("suggest", L("根据材料拟定任务"), "link")}<p id="suggestion"></p><small>${scope}</small>` : ""}
 ${btn("start", teacher ? (live ? L("创建并邀请") : L("创建并查看小组码")) : L("确认并阅读"), "primary")}`,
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
      return notice(L("请一次只放入一份 PDF。"));
    $("#file").files = e.dataTransfer.files;
    $("#file").dispatchEvent(new Event("change"));
  };
  $("#file").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    file = doc = null;
    const el = $("#chosen");
    el.hidden = false;
    el.textContent = L("正在检查 PDF…");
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
    (await import("./i18n.js?edition=reader3b")).setLanguage(lang);
    return m;
  }));
}
function chosen(meta) {
  doc = { id: meta.id, title: meta.title };
  $("#chosen").hidden = false;
  $("#chosen").textContent = meta.title + " · " + meta.pages + L(" 页");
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
        `<strong>${topics[i]}</strong><p>${esc(d.journal)} · ${d.year} · ${d.pages} ${L("页")}</p><span>${esc(d.title)}</span>`,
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
  check(doc, L("请先选择一份材料。"));
  let g = { doc };
  if (teacher) {
    const data = {
      name: check(val("name"), L("请填写小组名。")),
      task: check(val("task"), L("请填写阅读任务。")),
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
    L("加入小组"),
    `<p>${scope}</p><label>${L("小组码")}<input id="code" maxlength="20" value="READ2027" autocomplete="off"></label><small>${L("已填入体验码，含 4 位模拟同伴。也可以替换为老师分享的小组码。")}</small>${btn("preview", L("查看小组"), "primary")}`,
  );
actions.preview = async () => {
  const code = check(val("code"), L("请填写小组码。")).toUpperCase();
  check(
    code === "READ2027" || /^[A-F0-9]{8,10}$/.test(code),
    L("请检查小组码格式。"),
  );
  const g = await api("preview", { code });
  modal(
    L("确认加入"),
    `${code === "READ2027" ? `<p>${L("体验组的成员和讨论示例为预先编写，个人操作只保存在此浏览器。")}</p>` : ""}<h3>${esc(g.name)}</h3><p>${esc(g.doc.title)}</p><div class="task">${esc(g.task)}</div><label>${L("组内显示姓名")}<input id="name" maxlength="40" value="${code === "READ2027" ? esc(g.me || L("读者")) : ""}"></label>${btn("confirm:" + esc(code), L("确认加入"), "primary")}`,
  );
};
actions.confirm = async (code) => {
  const name = check(val("name"), L("请填写姓名。"));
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
  check(g.reports.length === d.version, L("已有新版本，请刷新后合并。"));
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
const labelPage = (n) => (lang === "en" ? "p. " + n : L("第 ") + n + L(" 页"));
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
  save(teacher?"lastGroup":"lastPaper",g.code||g.doc.id);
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
    `<div class="work"><div id="pdf">${L("正在打开材料…")}</div><div id="split" title="${L("拖动调整侧栏")}"></div><nav class="rail" aria-label="${L("阅读工具")}"></nav><aside id="panel"></aside><div id="outline" hidden></div><div id="tools" hidden></div></div>`;
  $("#split").onpointerdown = (e) => {
    e.target.setPointerCapture(e.pointerId);
    e.target.onpointermove = (v) =>
      $(".work").style.setProperty(
        "--side",
        Math.max(335, Math.min(innerWidth * 0.5, innerWidth - v.clientX - 74)) +
          "px",
      );
    e.target.onlostpointercapture = () => (e.target.onpointermove = null);
  };
  $("#split").ondblclick = () => $(".work").style.removeProperty("--side");
  panel();
  if (hasShelf()) {
    Promise.all([
      fetch("./static/answers.json?v=2").then((r) => r.json()),
      lang === "zh-Hans"
        ? null
        : fetch("./static/answer-text.json?v=16").then((r) => r.json()),
    ])
      .then(([pack, translations]) => {
        const id = g.doc.id;
        if (translations)
          pack[id] = pack[id].map((entry, i) => ({
            ...entry,
            ...translations[id][i][lang === "en" ? 0 : 1],
          }));
        return pack;
      })
      .then((pack) => {
        if (state !== ctx) return;
        ctx.answers = pack[g.doc.id];
        for (const entry of ctx.data.chat) {
          const current = ctx.answers[entry.prepared];
          if (current)
            Object.assign(entry, {
              mode: current.kind,
              model: L("AI 预生成"),
              question: current.question,
              answer: current.answer,
              refs: current.refs,
            });
        }
        if (tab === "问 AI") panel();
      })
      .catch(() => {
        ctx.loadError = true;
        if (state === ctx && tab === "问 AI") panel();
      });
  }
  const { openFlow } = await import("./flow.js?v=16");
  if (ctx !== state) return;
  try {
    const flow = await openFlow($("#pdf"), g.doc.id, {
      glyph,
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
          if (!confirm(L("要用这段原文替换当前草稿的引文吗？"))) {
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
          .map((x) => btn("tool:" + x, L(x)))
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
        ctx.queue = false;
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
        if (prev !== p.page) syncPage();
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
    if (state === ctx) $("#pdf").textContent = L("打开失败。") + e.message;
  }
}
const hideTools = () => {
  if ($("#tools")) $("#tools").hidden = true;
};
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest("#tools")) hideTools();
});
function star() {
  const b = $("#star");
  if (!b) return;
  const marked = data().marks.includes(state.pos.page);
  if (b.getAttribute("aria-pressed") === String(marked)) return;
  b.setAttribute("aria-pressed", marked);
  b.title = marked ? L("取消书签") : L("收藏本页");
  b.setAttribute("aria-label", b.title);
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
actions.fit = () => reader?.zoom(1 - (state.pos.zoom || 1));
actions.focus = () => {
  const full = $(".work").classList.toggle("focus");
  $("#focus").innerHTML =
    glyph(full ? "close" : "expand") +
    "<span>" +
    (full ? L("退出专注") : L("专注")) +
    "</span>";
  $("#focus").setAttribute("aria-label", full ? L("退出专注") : L("专注阅读"));
};
function expand(on) {
  $(".work").classList.toggle("expanded", on);
  const b = $("[data-act=expand]");
  b.setAttribute("aria-expanded", String(on));
  b.innerHTML = glyph(on ? "close" : "expand");
  b.classList.add("symbol");
  b.title = on ? L("返回原文") : L("展开面板");
  b.setAttribute("aria-label", b.title);
}
actions.expand = () => expand(!$(".work.expanded"));
actions.jump = (n, b) => {
  if (!reader) {
    notice(L("正在打开 PDF，请稍后再定位。"));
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
        `<button id="returnPage" data-act="resume">${L("↩ 返回第")} ${state.pos.page}${lang === "en" ? "" : L(" 页")}</button>`,
      );
    }
  }
  if ($(".work.expanded")) expand(false);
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
    } else if ($(".work.expanded")) expand(false);
    else if ($(".work.focus")) actions.focus();
  }
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key.toLowerCase() === "f" &&
    reader &&
    !$(".work.expanded") &&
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
  if ($(".work.expanded")) expand(false);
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
      ? `<p>${L("未识别章节，可按页浏览")}</p>`
      : `<p>${L("正在识别章节…")}</p>`)
  );
}
function outline() {
  const el = $("#outline");
  el.innerHTML = `<nav><b>${L("论文导航")}</b>${btn("nav", L("收起"), "link")}</nav><input id="find" aria-label="${L("搜索原文")}" type="search" placeholder="${L("搜索原文")}"><div id="hits"></div><h4>${L("章节")}</h4><div id="chapters">${chapterList()}</div><h4>${L("书签与标注")}</h4>${
    data()
      .marks.map((n) => linkPage(n, L("★ 书签")))
      .join("") +
      notes
        .filter((n) => n.text)
        .map((n) => linkPage(n.page, n.text.slice(0, 25)))
        .join("") || `<small>${L("点击 ☆ 收藏当前页")}</small>`
  }${item.code ? btn("hidePeers", data().hidden ? L("显示共同批注") : L("隐藏共同批注"), "link") : ""}`;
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
        .join("") || L("未找到原文");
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
  return ask(t, L(t) + " " + L("这段选文"));
};
function keep(body, q, reflect = false) {
  const note = { ...q, body, reflect, kind: "note" };
  save(key(), [note, ...notes]);
  notes.unshift(note);
  if (state.edit != null) {
    state.edit++;
    if (data().contexts.笔记) data().contexts.笔记.edit = state.edit;
    storeState();
  }
  reader?.refreshMarks();
  quote = body === "高亮" && drafts[tab] ? data().contexts[tab]?.quote : null;
  state.scope = "全文";
  panel();
  notice(
    L("已保存") +
      (lang === "en" ? " " : "") +
      (reflect ? L("反思") : body === "高亮" ? L("高亮") : L("笔记")),
  );
}
const startingPoints = {
  "study-strategies": [
    L("学习习惯改变了，成绩就会提高吗？"),
    L("先看作者提出的研究问题，找出他们用什么衡量学习习惯。"),
    4,
    "Does self-reported utilization of spacing and self-testing correlate with course performance?",
  ],
  intentionality: [
    L("换个说法，会改变我们对意图的判断吗？"),
    L("先看支票实验。留意作者如何用不同措辞描述同一个动作。"),
    5,
    "write a $10 million check",
  ],
  "proxy-learning": [
    L("点击更多，真的代表更满意吗？"),
    L("先看作者用什么衡量满意度，再想想这个指标遗漏了什么。"),
    2,
    "a simple proxy for satisfaction might be ‘the pro- portion of times that the user clicks on the first item in the results list’",
  ],
};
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
  const point = startingPoints[item.doc.id];
  const [question, hint, page, text] = point || [
    L("作者想回答什么问题？"),
    L("从摘要或引言中选一句关键原文，记下你的理解。"),
    1,
    "",
  ];
  const lines = [
    ...new Set(routes[idx].filter((n) => n && (g || n <= pages.length))),
  ];
  const words = state.terms || g?.terms || [];
  const section = (key, name, body) =>
    `<details class="guideFold" name="guide" data-part="${key}" ${state.fold === key ? "open" : ""}><summary>${glyph(key)}${name}${glyph("down")}</summary><div>${body}</div></details>`;
  const action = point
    ? `<button class="primary" data-act="jump:${page}" data-text="${esc(text)}">${L("查看第")} ${page} ${L("页原文")} ${glyph("arrow")}</button>`
    : live
      ? btn("overview", L("用 AI 梳理全文 ") + glyph("arrow"), "primary")
      : btn("nav", L("在原文中查找 ") + glyph("查原文"), "primary");
  return `<div class="firstRead"><small>${item.code ? L("小组任务") : L("从这里开始")}</small><h3>${esc(item.code ? item.task : question)}</h3>
  ${item.code ? "" : `<p>${hint}</p>`}
  ${item.code ? btn("tab:讨论", L("参与讨论 ") + glyph("arrow"), "primary") : action}</div>
  ${section(
    "route",
    L("阅读路线"),
    `<div class="chips routes">${[L("速读"), L("精读"), L("逆序阅读")].map((x, i) => btn("route:" + i, x, i === idx ? "active" : "")).join("")}</div>
 <div class="stops">${lines.map((n) => linkPage(n, state.toc.find((t) => t.page === n)?.title || labelPage(n))).join("") || btn("nav", L("打开目录"), "link")}</div>`,
  )}
  ${words.length ? section("concepts", g ? L("核心概念") : L("文中高频词"), words.map((t, i) => btn("term:" + i, esc(t), "term")).join("")) : ""}
  ${live && (point || item.code) ? btn("overview", L("AI 梳理全文"), "link") : ""}`;
}
actions.route = (i) => {
  state.fold = "route";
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
  drafts["问 AI"] = L("文中如何使用 ") + term + L(" 这个概念？");
  switchTo("问 AI", true);
};
actions.overview = () => {
  quote = null;
  state.scope = "全文";
  switchTo("问 AI", true);
  return ask("概览", L("梳理研究问题、方法、结论和局限。"));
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
  const label = (t) => (t === "问 AI" && !live && !hasShelf() ? "查原文" : t);
  const rail = $(".rail");
  if (!rail.children.length)
    rail.innerHTML = tabs
      .map((t) =>
        btn("tab:" + t, glyph(label(t)) + "<span>" + L(label(t)) + "</span>"),
      )
      .join("");
  for (const b of rail.children) {
    const active = b.dataset.act === "tab:" + tab;
    b.setAttribute("aria-pressed", String(active));
    b.classList.toggle("active", active);
  }
  const title = {
    导读: L("论文导读"),
    "问 AI": hasShelf() ? L("论文问答") : live ? L("AI 助读") : L("查找原文"),
    讨论: teacher ? L("讨论与审阅") : L("小组讨论"),
    笔记: L("我的笔记"),
    小组: L("小组管理"),
    成果: teacher ? L("小组成果") : L("阅读成果"),
  }[tab];
  side.setAttribute("aria-label", title);
  side.innerHTML = `<div class="panelHead"><h2>${title}</h2>${btn("expand", "", "link")}</div><div class="panelBody">${render[tab]()}</div>`;
  expand(!!$(".work.expanded"));
  side.querySelectorAll(".guideFold").forEach(
    (d) =>
      (d.ontoggle = () => {
        if (d.isConnected)
          state.fold = side.querySelector(".guideFold[open]")?.dataset.part;
      }),
  );
  if (data().prompts?.[tab] && $("#draft") && quote)
    $("#draft").insertAdjacentHTML(
      "beforebegin",
      `<p class="promptLine">${esc(data().prompts[tab])}</p>`,
    );
  syncPage();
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
        if (k === "goal" && $("#goalPreview"))
          $("#goalPreview").textContent = e.target.value;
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
      if (lang === "en") {
        const words = query.toLowerCase().match(/[a-z]{3,}/g) || [];
        const doc = (a.question + " " + a.tags + " " + a.answer).toLowerCase();
        score =
          words.filter(
            (w) =>
              ![
                "the",
                "and",
                "what",
                "how",
                "does",
                "why",
                "this",
                "are",
                "did",
                "can",
                "was",
              ].includes(w) && doc.includes(w),
          ).length * 4;
      }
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
    return `<p>${state.loadError ? L("问答暂时不可用，可继续检索原文。") : L("正在读取论文问答…")}</p>`;
  const entry = shelf()[state.active],
    chosen = state.related;
  const history = data().chat;
  const heading = `<div class="shelfTitle"><strong>${entry ? L("已读 ") + history.filter((x) => x.prepared != null).length + " / " + shelf().length : L("按问题阅读")}</strong>${entry ? btn("shelf", L("全部 8 问"), "link") : `<small>${L("8 个问题")}</small>`}</div>`;
  const search = `<div class="sampleSearch"><input id="draft" type="search" aria-label="${L("搜索预生成问题或原文")}" placeholder="${L("输入问题或关键词")}" value="${esc(drafts[tab])}">${btn("submit", L("查找"), "primary")}</div>`;
  const note = `<small class="origin">${L("以下回答由 AI 根据论文预先生成。输入问题可匹配已有问答或查找原文。")}</small>`;
  if (entry) {
    const index = history.findIndex((x) => x.prepared === state.active);
    return (
      heading +
      qaCard(history[index], index) +
      `<div class="think"><b>${L("换你判断")}</b><p>${esc(entry.think)}</p>${btn("respondSample", L("写下我的看法"), "link")}${item.code ? btn("sampleDiscuss", L("带到讨论"), "link") : ""}</div><h4>${L("继续追问")}</h4>${questionButton(entry.next)}${search}`
    );
  }
  const ranked = state.ranked;
  const ids = shelf().map((_, i) => i);
  const related = chosen
    ? ids.filter((i) => shelf()[i].refs.some((r) => r.page === chosen.page))
    : [];
  const rest = ids.filter((i) => !related.includes(i));
  const list = ranked
    ? `${btn("shelf", L("‹ 全部问题"), "link")}<p>${ranked.length ? L("相关的预生成回答") : L("没有匹配的预生成回答。试试检索原文中的英文术语。")}</p>${ranked.map(questionButton).join("")}`
    : (chosen
        ? `${excerpt(chosen)}${btn("shelf", L("移除选文"), "link")}<h4>${related.length ? L("同页问答") : L("这页还没有预设问题，可查看全文问答")}</h4>${related.map(questionButton).join("")}`
        : "") + rest.map(questionButton).join("");
  return (
    heading +
    note +
    search +
    list +
    `<div id="answer">${state.error ? esc(state.error) : ""}${state.found?.length ? `<details ${ranked && !ranked.length ? "open" : ""}><summary>${L("原文检索 ·")} ${state.found.length} ${L("段候选")}</summary>${state.found.map(excerpt).join("")}</details>` : ""}</div>`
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
      model: L("AI 预生成"),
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
    notice(L("已恢复草稿。请先保存，再带入新证据。"));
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
  field.placeholder = L("我的判断是……因为原文中……");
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
      x.refs[n - 1] ? cite(x.refs[n - 1]) : L("〔未匹配〕"),
    );
  return `<article><small>${esc(L(x.mode))} · ${esc(x.model)}</small><h4>${esc(x.question)}</h4><div class="prose">${text}</div><div class="answerRefs"><small>${x.prepared != null ? L("原文页") : L("检索页")}</small>${x.refs
    .filter((r, i, a) => a.findIndex((y) => y.page === r.page) === i)
    .map(cite)
    .join(
      "",
    )}</div><details><summary>${L("核对原文 ·")} ${x.refs.length} ${L("段")}</summary>${x.refs.map((r, j) => `<small>E${j + 1}</small>` + excerpt(r)).join("")}</details>${btn("toNote:" + i, L("带入笔记"), "link")}</article>`;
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
    query = check(val("draft"), L("请填写原文关键词。"));
  check(reader, L("正在打开 PDF，请稍后重试。"));
  const pages = await reader.ready;
  if (ctx !== state) return;
  ctx.found = literalMatches(pages, query);
  if (tab === "问 AI") panel();
};
function chat() {
  if (!live && (!hasShelf() || state.loadError))
    return `<p>${state.loadError ? L("论文问答暂时无法加载。") : L("公开版的 AI 问答仅适用于三篇测试论文。")}${L("输入论文中的词句，点击页码回到原文。")}</p><div class="sampleSearch"><input id="draft" type="search" aria-label="${L("原文关键词")}" placeholder="${L("输入原文关键词")}" value="${esc(drafts[tab])}">${btn("submit", L("查找"), "primary")}</div>${state.found ? `<small>${L("找到")} ${state.found.length} ${L("页")}</small>` + state.found.map(excerpt).join("") : ""}`;
  if (hasShelf() && !state.loadError) return readingShelf();
  const scope =
    state.scope === "选文" && !quote
      ? "全文"
      : state.scope || (quote ? "选文" : "全文");
  return `<div class="chips">${["全文", "本页", ...(quote ? ["选文"] : [])].map((t) => btn("scope:" + t, t === scope ? "✓ " + L(t) : L(t), t === scope ? "active" : "")).join("")}</div>
 ${quote && scope === "选文" ? excerpt(quote) + btn("clear", L("移除选文"), "link") : `<p id="scopeText">${scope === "本页" ? labelPage(state.pos.page) : L("按问题检索全文，点击页码核对证据。")}</p>`}
 ${box("draft", scope === "全文" ? L("研究设计有哪些局限？") : L("哪里还没读懂？"), drafts[tab])}
 <div class="chips">${btn("submit", busy ? L("正在处理…") : L("发送问题"), "primary")}${btn("findRefs", L("只查原文"), "link")}</div>
 <details><summary>${L("试试这些问题")}</summary>${(scope === "选文" ? [L("拆解这句话的逻辑和指代"), L("这段证据支持因果推断吗？"), L("用一个例子解释这段话")] : [L("研究如何分组？样本是否随机？"), L("哪些证据支持主要结论？"), L("作者承认了哪些局限？")]).map((q) => btn("example", q, "link")).join("")}</details>
 <small>${L("模型请求包含相关片段和近期对话。回答需核对。")}</small>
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
    notice(L("请先保存当前笔记，再带入回答。"));
    return;
  }
  state.edit = null;
  drafts["笔记"] = [
    drafts["笔记"],
    (a.prepared != null ? L("AI 预生成 · ") : L("AI 参考 · ")) +
      a.question +
      "\n" +
      a.answer.replace(/\[E(\d+)\]/g, (_, n) =>
        a.refs[n - 1]
          ? lang === "en"
            ? " (p. " + a.refs[n - 1].page + ")"
            : L("（第 ") + a.refs[n - 1].page + L(" 页）")
          : "",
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
  check(!busy, L("请等待上一个问题完成。"));
  check(reader, L("PDF 正在打开。"));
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
    check(refs.length, L("没有可检索的文字，扫描件需要先做 OCR。"));
    if (only || !live) {
      ctx.found = refs;
      if (!only) ctx.error = L("AI 未连接。公开版仅提供原文检索，未生成回答。");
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
  ask(null, check(val("draft"), L("请输入一个问题或关键词。")), true);
function syncPage() {
  const page = state.pos.page;
  if (tab === "导读") {
    const stops = Array.from(document.querySelectorAll(".stops .chapter"));
    const pageOf = (b) => Number(b.dataset.act.split(":")[1]);
    const current = Math.max(...stops.map(pageOf).filter((n) => n <= page));
    for (const b of stops)
      b.setAttribute(
        "aria-current",
        pageOf(b) === current ? "location" : "false",
      );
  }
  if (tab === "笔记" && $("#noteFilter")) {
    const f = $("#noteFilter");
    f.textContent = labelPage(page);
    f.setAttribute("aria-pressed", !!state.pageOnly);
    $("#allNotes").setAttribute("aria-pressed", !state.pageOnly);
    let visible = 0;
    for (const node of document.querySelectorAll("article[data-note-page]")) {
      node.hidden = !!state.pageOnly && Number(node.dataset.notePage) !== page;
      if (!node.hidden) visible++;
    }
    $("#noNotes").hidden = visible > 0;
    $("#noNotes").textContent = state.pageOnly
      ? L("本页还没有标注。拖选原文即可添加。")
      : L("保存的笔记、高亮和反思会显示在这里。");
  }
}
actions.notesView = (v) => {
  state.pageOnly = v === "page";
  syncPage();
};
function notebook() {
  return (
    `${quote ? excerpt(quote) + btn("clear", L("移除选文"), "link") : `<p>${L("选取原文，或直接记录想法。")}</p>`}
 ${box("draft", L("这段话改变了你的哪一个判断？"), drafts[tab])}
 ${btn("submit", state.edit != null ? L("保存修订") : L("保存笔记"), "primary")}${state.edit != null ? btn("cancelEdit", L("取消"), "link") : ""}
 <div class="noteBar"><button id="allNotes" data-act="notesView:all">${L("全部 ·")} ${notes.length}</button><button id="noteFilter" data-act="notesView:page">${L("本页")}</button></div><small>${L("仅保存在当前浏览器")}</small><p id="noNotes" hidden></p>` +
    notes
      .map(
        (
          n,
          i,
        ) => `<article data-note-page="${n.page || 0}">${n.reflect ? `<b>${L("反思")}</b>` : ""}${excerpt(n)}<div class="prose">${esc(n.body)}</div>
 ${!live && !hasShelf() ? "" : btn("check:" + i, hasShelf() ? L("对照问答") : L("检查观点"), "link")}${btn("edit:" + i, L("修订"), "link")}${item.code && n.text ? btn("discuss:" + i, L("带到讨论"), "link") : ""}
 ${n.history?.length ? `<details><summary>${L("之前的版本")}</summary>${n.history.map((v) => excerpt(v) + esc(v.body)).join("<hr>")}</details>` : ""}</article>`,
      )
      .join("")
  );
}
function canReplace(t) {
  return (
    !drafts[t]?.trim() ||
    confirm(
      (lang === "en" ? L(t) + " " : "「" + t) +
        L("」里有未保存的草稿。确定替换这份草稿吗？"),
    )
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
  return ask("检查", L("检查我的观点，找出证据不足之处并追问：") + n.body);
};
function discussion() {
  const ids = state.filter,
    all = postList();
  const empty = !all.some((p) => p.author !== "老师" && !mine(p));
  const label = state.revise
    ? L("提交修订")
    : reply
      ? teacher
        ? L("发布审阅")
        : L("发送回应")
      : teacher
        ? L("发起讨论")
        : L("提交观点");
  return (
    taskLine() +
    `
 ${quote ? excerpt(quote) + btn("clear", L("移除选文"), "link") : ""}
 ${reply ? `<p>${state.revise ? L("修订") : L("回复")} #${reply} · ${esc(all[reply - 1].author === "老师" ? L("老师") : all[reply - 1].author)} ${btn("reply:0", L("取消"), "link")}</p>` : ""}
 ${box("draft", teacher ? L("提出一个值得讨论的问题…") : reply ? L("回应同伴，或解释你为何改变看法…") : L("拖选一句原文，再写下你的判断…"), drafts[tab])}
 ${btn("submit", label, "primary")}${toolButton("refresh", L("刷新"))}${btn("compare", L("对比观点"), "link")}
 <div id="stream">${ids ? (state.queue ? `<b>${L("待审阅 ·")} ` + ids.length + "</b>" : "") + btn("all", L("查看全部讨论"), "link") : ""}${empty ? `<p>${L("还没有同伴提交")}</p>` : ""}
 ${all
   .map((p, i) =>
     ids && !ids.includes(i + 1) && (state.queue || !ids.includes(p.ref))
       ? ""
       : `<article><b>#${i + 1}　${esc(p.author === "老师" ? L(p.author) : p.author)}</b> <small>${p.sample ? L("模拟 · ") : ""}${L(p.kind)} ${p.ref ? "#" + p.ref : ""}</small>${excerpt(p)}<div class="prose">${esc(p.body)}</div>${btn("reply:" + (i + 1), teacher ? L("审阅") : L("回应"), "link")}${mine(p) && ["观点", "修订"].includes(p.kind) ? btn("revise:" + (i + 1), L("修订观点"), "link") + (!live && !hasShelf() ? "" : btn("critique:" + (i + 1), hasShelf() ? L("对照问答") : L("检查观点"), "link")) : ""}</article>`,
   )
   .reverse()
   .join("")}</div>`
  );
}
actions.critique = (i) => {
  const p = postList()[i - 1];
  quote = { text: p.quote, page: p.page };
  switchTo("问 AI", true);
  return ask("检查", L("检查我的观点并提出反例或追问：") + p.body);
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
    L("观点对比"),
    `<p>${L("比较每个判断所用的证据。哪些分歧来自不同的研究问题？")}</p>${
      postList()
        .map((p, i) =>
          views().includes(p)
            ? `<article><b>#${i + 1}　${esc(p.author === "老师" ? L(p.author) : p.author)} · ${L(p.kind)}</b><p>${esc(p.body)}</p>${excerpt(p)}${btn("respond:" + (i + 1), L("回应"), "link")}</article>`
            : "",
        )
        .join("") || `<p>${L("暂无带证据的观点。")}</p>`
    }${btn("analyze", L("分析分歧"), "primary")}`,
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
  if (state.queue && state.filter) state.filter = pending(item);
  reader?.refreshMarks();
  panel();
  notice(L("已刷新"));
};
actions.submit = async () => {
  const body = check(val("draft"), L("请填写内容。"));
  if (tab === "问 AI")
    return !live && (!hasShelf() || state.loadError)
      ? actions.localFind()
      : ask(null, body);
  if (tab === "笔记") {
    if (quote?.page !== state.pos.page) state.pageOnly = false;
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
    check(quote?.text, L("请先选择一段原文作为依据。"));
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
  state.filter =
    state.queue && state.filter && pending(g).length ? pending(g) : null;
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
  notice(L("已提交到小组"));
}
function groupInfo() {
  const count = new Set(views().map((p) => p.author)).size;
  const queue = pending(item);
  return `<div class="groupTitle"><h3>${esc(item.name)}</h3>${toolButton("refresh", L("刷新进度"))}</div>
  <div class="stats"><div><b>${item.members.length}</b>${L("组员")}</div><div><b>${count}</b>${L("已提交")}</div><div><b>${queue.length}</b>${L("待审阅")}</div></div>
  ${queue.length ? btn("pending", L("审阅待处理观点 →"), "openShelf") : ""}
  <div class="invite"><span>${L("小组码")}</span><strong id="invite">${item.code}</strong>${toolButton("copy", L("复制小组码"))}</div>
  <small>${live ? scope : L("仅限当前浏览器。复制小组码，从首页进入学生端，在「加入小组」中替换体验码。")}</small>
  <div class="groupTitle"><h4>${L("阅读任务")}</h4>${btn("task", L("编辑任务"), "link")}</div><p>${esc(item.task)}</p>
  <h4>${L("提交进度")}${item.members.length ? ` · ${count} / ${item.members.length} ${L("人提交观点")}` : ""}</h4>
 ${
   item.members
     .map((n) => {
       const a = postList().filter((p) => p.author === n);
       return `<article><b>${esc(n)}</b>　${item.progress?.[n] ? L("最近查看 ") + labelPage(item.progress[n]) : ""}<p>${["观点", "回应", "修订", "反思"].map((k) => L(k) + " " + a.filter((p) => p.kind === k).length).join("　")}</p></article>`;
     })
     .join("") || `<p>${L("还没有学生加入")}</p>`
 }
 ${btn("tab:讨论", L("查看讨论与审阅 →"), "link")}${btn("analyze", L("分析课堂讨论"), "link")}`;
}
actions.pending = () => {
  if (!teacher) return;
  state.queue = true;
  state.filter = pending(item);
  switchTo("讨论");
  $("#stream").scrollIntoView({ block: "start" });
};
actions.copy = async () => {
  await navigator.clipboard.writeText(item.code);
  notice(L("已复制小组码"));
};
actions.task = () =>
  modal(
    L("设计阅读任务"),
    box("task", L("设置阅读目标和讨论问题"), item.task) +
      btn("suggest", L("根据材料拟定任务"), "link") +
      '<p id="suggestion"></p>' +
      btn("saveTask", L("更新任务"), "primary"),
  );
actions.saveTask = async () => {
  item = await api("task", {
    code: item.code,
    task: check(val("task"), L("请输入任务。")),
  });
  dialog.close();
  panel();
};
actions.suggest = async () => {
  const d = reader ? item.doc : check(doc, L("请先选择材料。")),
    out = $("#suggestion");
  const base = guides[d.id]?.terms[0] || L("一个核心概念");
  let body =
    (lang === "en"
      ? "1. Explain " + base + " in your own words."
      : L("1. 用自己的话解释") + base + "。") +
    `
${L("2. 从方法或结果中引用原文，说明它支持什么结论。")}
${L("3. 比较同伴观点，写出一个局限并修订判断。")}`;
  out.textContent = L("正在整理材料…");
  let source = L("可编辑的教学模板");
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
      const refs = retrieve(pages, L("研究问题 证据 方法 结果"), L("任务"));
      const r = await api("ask", {
        question: L("设计三道阅读题"),
        mode: "任务",
        evidence: pack(refs),
      });
      body = r.answer.replace(/\[E(\d+)\]/g, (_, i) =>
        refs[i - 1] ? labelPage(refs[i - 1].page) : "",
      );
      if (r.model.toLowerCase().includes("1.5b"))
        body =
          (lang === "en"
            ? "1. Explain " + base + " in your own words."
            : L("1. 用自己的话解释") + base + "。") +
          "\n2. " +
          body +
          ` ${L("请附上页码和原句。")}
${L("3. 与同伴对照，找出不同解释并修订判断。")}`;
      source = L("AI 辅助草案，请核对后采用");
    } catch {
      source = L("模型不可用，提供教学模板");
    }
  if (!out.isConnected) return;
  out.innerHTML = `<small>${source}</small><div class="prose">${esc(body)}</div>${btn("adopt", L("采用草案"), "link")}`;
  actions.adopt = () => {
    $("#task").value = body.slice(0, 2000);
    out.innerHTML = "";
  };
};
const postText = (p, i) =>
  "#" +
  (i + 1) +
  " " +
  (p.author === "老师" ? L(p.author) : p.author) +
  (p.sample ? L("（模拟）") : "") +
  " · " +
  L(p.kind) +
  (p.ref ? " #" + p.ref : "") +
  "\n" +
  p.body +
  (p.quote
    ? L("\n第 ") + p.page + L(" 页「") + p.quote + (lang === "en" ? "”" : "」")
    : "");
function snapshot() {
  const a = postList(),
    sources = new Set(views().map((p) => p.page));
  return `${L("共有")} ${views().length} ${L("条观点及修订，引用")} ${sources.size} ${L("页。")}
${[...sources]
  .map(
    (n) =>
      labelPage(n) +
      " · " +
      views()
        .filter((p) => p.page === n)
        .map((p) => p.author)
        .join("、"),
  )
  .join("\n")}
${L("未收到回复的观点：")}${
    a
      .map((p, i) =>
        views().includes(p) && !a.some((x) => x.ref === i + 1)
          ? "#" + (i + 1)
          : "",
      )
      .filter(Boolean)
      .join("、") || L("无")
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
          : L("尚无提交"))
      );
    };
  return [
    mode === "总结" ? L("共同发现（请组员确认后填写）") : L("问题与材料覆盖"),
    block(L("观点对照"), (p) => p.kind === "观点"),
    block(L("同伴回应和教师反馈"), (p) =>
      ["回应", "引导", "审阅"].includes(p.kind),
    ),
    block(L("修订与反思"), (p) => ["修订", "反思"].includes(p.kind)),
    L("仍需验证：不同结论是否用了可比较的证据？"),
  ].join("\n\n");
}
async function analyze(mode) {
  const a = postList();
  check(a.length, L("还没有小组提交。"));
  modal(
    mode === "讨论" ? L("讨论分析") : L("共同总结草案"),
    `<div class="prose">${esc(snapshot())}</div><br><div id="analysis" class="prose"></div>`,
  );
  const el = $("#analysis");
  let body = "",
    source = "";
  if (live) {
    el.textContent = L("正在分析组内提交…");
    try {
      const evidence = a.map(postText).join("\n\n");
      check(
        evidence.length <= 12500,
        L("提交内容超过模型窗口，已保留全部提交索引。"),
      );
      const r = await api("ask", { mode, evidence, question: item.task });
      source = L("AI 建议 · ") + r.model;
      body = r.answer;
      if (r.model.toLowerCase().includes("1.5b"))
        body =
          L("AI 追问（请结合原文核实）\n") +
          body +
          "\n\n" +
          structured(a, mode);
    } catch (e) {
      source = e.message;
    }
  } else source = L("公开版按原始提交整理，未调用 AI。");
  if (!el.isConnected) return;
  if (!body) body = structured(a, mode);
  el.innerHTML = `<small>${esc(source)}</small>\n${esc(body)}`;
  if (mode === "总结") {
    el.innerHTML += btn("useReport", L("放入共同草稿"), "primary");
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
          `<details><summary>#${i + 1} · ${esc(p.author === "老师" ? L(p.author) : p.author)}</summary>${esc(p.body)}${excerpt(p)}</details>`,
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
    [L("目标"), !!data().goal],
    [L("观点"), a.some((p) => p.kind === "观点")],
    [L("回应"), a.some((p) => p.kind === "回应")],
    [
      L("反思"),
      a.some((p) => p.kind === "反思") || notes.some((n) => n.reflect),
    ],
  ];
  return (
    (item.code && !teacher
      ? `<div class="chips">${btn("personal", L("个人成果"), !shared ? "active" : "")}${btn("shared", L("小组成果"), shared ? "active" : "")}</div>`
      : "") +
    (shared
      ? `<h3>${L("小组共同报告")}</h3><p>${L("每次提交保存一个版本，组员可以接续编辑。私人笔记不会自动分享。")}</p>
 ${toolButton("refresh", L("刷新"))}${btn("synthesize", L("整理小组提交"), "link")}
 ${box("summary", L("记录共同发现、分歧和待验证的问题…"), data().summary ?? v.at(-1)?.body, 15000)}
 ${btn("commit", L("提交新版本"), "primary")}${btn("downloadGroup", L("导出报告"), "link")}${btn("printGroup", L("打印 / PDF"), "link")}
 ${v
   .map(
     (r, i) =>
       `<details><summary>${L("版本")} ${i + 1} · ${esc(r.author)} ${L("· 当时共")} ${r.count} ${L("条提交")}</summary><div class="prose">${esc(r.body)}</div></details>`,
   )
   .reverse()
   .join("")}
 <h4>${L("原始贡献")}</h4>${postList()
   .map(
     (p, i) =>
       `<details><summary>#${i + 1} · ${esc(p.author === "老师" ? L(p.author) : p.author)} · ${L(p.kind)}</summary>${esc(p.body)}${excerpt(p)}</details>`,
   )
   .join("")}`
      : `${item.code ? `<div class="steps">${steps.map(([k, b]) => `<span>${b ? "✓" : "○"} ${k}</span>`).join("")}</div>` : ""}
 <details class="goalFold"><summary>${L("我的阅读目标")}</summary>${box("goal", L("读完后，你想回答什么问题？"), data().goal)}<small>${L("自动保存")}</small></details><h3>${L("回顾我的判断")}</h3><p id="goalPreview">${esc(data().goal)}</p>
 ${a.length ? `<details><summary>${L("回看我的")} ${a.length} ${L("条提交")}</summary>${a.map((p) => `<article>${esc(p.body)}${excerpt(p)}</article>`).join("")}</details>` : ""}
 ${box("reflection", L("我原来怎样理解？哪条证据或哪位同伴让我修正或坚持了判断？"), data().reflection)}
 ${btn("reflect", L("保存私人反思"), "primary")}${item.code ? btn("share", L("提交到小组"), "link") : ""}
 ${notes
   .filter((n) => n.reflect)
   .map((n) => `<article>${esc(n.body)}</article>`)
   .join("")}
 <h3>${L("阅读报告")}</h3><small>${L("整理目标、笔记及版本、AI 对话、讨论与反思。")}</small>
 ${box("report", L("用自己的话总结论文贡献、疑问和下一步…"), data().report)}
 ${btn("previewReport", L("预览报告"), "link")}${btn("download", L("导出 Markdown"), "link")}${btn("print", L("打印 / PDF"), "link")}`)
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
  const body = check(val("reflection"), L("请填写反思。"));
  data().reflection = "";
  storeState();
  keep(body, null, true);
};
actions.share = () =>
  publish("反思", check(val("reflection"), L("请填写反思。")));
actions.commit = async () => {
  const body = check(val("summary"), L("请填写共同报告。"));
  check(body.length <= 15000, L("请将共同报告缩短至 15000 字符以内。"));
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
  notice(L("已保存小组版本"));
};
function report(shared) {
  const ntext = (n) =>
    n.body +
    (n.text
      ? L("\n第 ") + n.page + L(" 页「") + n.text + (lang === "en" ? "”" : "」")
      : "");
  return [
    "# " + item.doc.title,
    item.name,
    item.task,
    ...(shared
      ? [L("## 小组报告"), val("summary")]
      : [
          L("## 我的目标"),
          data().goal,
          L("## 我的总结"),
          data().report,
          L("## 个人笔记与反思"),
          ...notes.map((n) =>
            [
              ...(n.history || []).map((x) => L("原观点 · ") + ntext(x)),
              ntext(n),
            ].join(L("\n修订后 · ")),
          ),
          L("## AI 阅读记录"),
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
                  (r, i) =>
                    "[E" +
                    (i + 1) +
                    L("] 第 ") +
                    r.page +
                    (lang === "en" ? " " : L(" 页 ")) +
                    r.text,
                )
                .join("\n"),
          ),
        ]),
    ...(item.code ? [L("## 小组讨论"), ...postList().map(postText)] : []),
  ]
    .filter(Boolean)
    .join("\n\n");
}
actions.previewReport = () =>
  modal(
    L("阅读报告"),
    `<div class="prose">${esc(report(false))}</div>${btn("download", L("导出 Markdown"), "primary")}`,
  );
function download(shared) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([report(shared)], { type: "text/markdown;charset=utf-8" }),
  );
  a.download = (shared ? L("小组") : L("个人")) + L("阅读报告.md");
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
