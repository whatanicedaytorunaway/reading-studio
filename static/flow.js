import { L } from "./locale.js?v=16";
import { TextLayer } from "./pdfjs/pdf.min.mjs";
import { loadPaper } from "./pdf-reader.js?v=8";
const plain = (s) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-\u00ad]/g, "");
const pause = () => new Promise((r) => setTimeout(r, 0));
export async function openFlow(root, id, h) {
  const pdf = await loadPaper(id);
  if (!root.isConnected) {
    pdf.destroy();
    return;
  }
  const count = pdf.numPages,
    first = (await pdf.getPage(1)).getViewport({ scale: 1 });
  const sheets = [],
    pages = [],
    painted = new Map(),
    seen = new Set(),
    toc = [];
  let current = Math.min(count, h.saved.page || 1),
    zoom = h.saved.zoom || 1,
    dead = false,
    pin,
    observer,
    timer;
  root.innerHTML = `<div class="pdf-controls">
 <button data-act="nav" aria-label="${L("目录、书签与搜索")}" title="${L("目录、书签与搜索")}">${h.glyph("nav")}<span>${L("目录")}</span></button>
 <div class="pdf-control-group"><button data-act="prev" aria-label="${L("上一页")}">‹</button><input id="pdf-page-input" aria-label="${L("页码")}" type="number" min="1" max="${count}" value="${current}"> / ${count} <button data-act="next" aria-label="${L("下一页")}">›</button></div>
 <div class="pdf-control-group pdf-zoom"><button data-act="less" aria-label="${L("缩小")}">−</button><button data-act="fit" id="scale" title="${L("恢复适合宽度")}" ></button><button data-act="more" aria-label="${L("放大")}">＋</button></div>
 <button data-act="bookmark" id="star" title="${L("收藏本页")}">${h.glyph("mark")}</button><button data-act="focus" id="focus" aria-label="${L("专注阅读")}">${h.glyph("expand")}<span>${L("专注")}</span></button></div><div id="meter"></div><div class="pdf-scroll" tabindex="0" role="region" aria-label="${L("PDF 原文")}"></div>`;
  const sc = root.querySelector(".pdf-scroll"),
    input = root.querySelector("input");
  for (let n = 1; n <= count; n++) {
    const el = document.createElement("div");
    el.className = "pdf-sheet";
    el.dataset.page = n;
    el.ratio = first.height / first.width;
    sheets[n] = el;
    sc.append(el);
  }
  function locate(el, txt) {
    const spans = [...el.querySelectorAll(".textLayer span")],
      target = plain(txt);
    if (!target) return [];
    let source = "",
      runs = [];
    for (const node of spans) {
      const start = source.length;
      source += plain(node.textContent);
      runs.push({ node, start, end: source.length });
    }
    const i = source.indexOf(target);
    if (i < 0) return [];
    return runs
      .filter((r) => r.end > i && r.start < i + target.length)
      .map((r) => r.node);
  }
  function marks(n) {
    const el = sheets[n],
      layer = el.querySelector(".pdf-marks");
    if (!layer) return;
    layer.replaceChildren();
    el.querySelectorAll(".flag").forEach((e) => e.remove());
    const box = el.getBoundingClientRect();
    const add = (r, color) => {
      const mark = document.createElement("i");
      mark.className = "pdf-mark " + color;
      Object.assign(mark.style, {
        left: r[0] * 100 + "%",
        top: r[1] * 100 + "%",
        width: r[2] * 100 + "%",
        height: r[3] * 100 + "%",
      });
      layer.append(mark);
    };
    const rect = (node) => {
      const b = node.getBoundingClientRect();
      return [
        (b.x - box.x) / box.width,
        (b.y - box.y) / box.height,
        b.width / box.width,
        b.height / box.height,
      ];
    };
    const groups = new Map();
    for (const q of h.marks(n)) {
      const nodes = q.text ? locate(el, q.text) : [];
      if (q.post) {
        const top = nodes.length ? rect(nodes[0])[1] : 0.06;
        const key = Math.floor(top * 20);
        if (!groups.has(key)) groups.set(key, { top, items: [] });
        groups.get(key).items.push(q.post);
        nodes.forEach((node) => add(rect(node), "peer"));
      } else if (q.rects?.length) q.rects.forEach((r) => add(r, "amber"));
      else nodes.forEach((node) => add(rect(node), "amber"));
    }
    for (const { top, items } of groups.values()) {
      const b = document.createElement("button");
      b.className = "flag";
      b.textContent = "◌ " + items.length;
      b.title = L("查看这段原文的讨论");
      b.style.top = top * 100 + "%";
      b.onclick = () => h.thread(items);
      el.append(b);
    }
    if (pin?.page === n)
      locate(el, pin.text).forEach((node) => add(rect(node), "mint"));
  }
  function release(el) {
    const x = painted.get(el);
    if (!x) return;
    painted.delete(el);
    x.canvas?.cancel();
    x.layer?.cancel();
    el.replaceChildren();
  }
  async function paint(el) {
    if (painted.has(el)) return painted.get(el).promise;
    const n = +el.dataset.page,
      x = {};
    painted.set(el, x);
    x.promise = (async () => {
      const page = await pdf.getPage(n);
      if (dead || painted.get(el) !== x) return;
      const viewport = page.getViewport({
        scale: el.clientWidth / page.getViewport({ scale: 1 }).width,
      });
      el.ratio = viewport.height / viewport.width;
      el.style.height = viewport.height + "px";
      const canvas = document.createElement("canvas"),
        factor = Math.min(
          devicePixelRatio || 1,
          2,
          Math.sqrt(7500000 / viewport.width / viewport.height),
        );
      canvas.width = viewport.width * factor;
      canvas.height = viewport.height * factor;
      const div = document.createElement("div"),
        m = document.createElement("div");
      div.className = "textLayer";
      m.className = "pdf-marks";
      el.style.setProperty("--total-scale-factor", viewport.scale);
      el.replaceChildren(canvas, m, div);
      x.canvas = page.render({
        canvas,
        viewport,
        transform: [factor, 0, 0, factor, 0, 0],
      });
      x.layer = new TextLayer({
        textContentSource: page.streamTextContent(),
        container: div,
        viewport,
      });
      await Promise.all([x.layer.render(), x.canvas.promise]);
      if (painted.get(el) === x) marks(n);
    })().catch(() => {
      if (painted.get(el) === x)
        el.textContent = L("此页渲染失败，请尝试缩放。");
    });
    return x.promise;
  }
  function track() {
    if (dead) return;
    const y = sc.scrollTop + sc.clientHeight * 0.32;
    let lo = 1,
      hi = count;
    while (lo < hi) {
      const m = Math.ceil((lo + hi) / 2);
      if (sheets[m].offsetTop <= y) lo = m;
      else hi = m - 1;
    }
    current = lo;
    if (document.activeElement !== input) input.value = current;
    const scaleButton = root.querySelector("#scale");
    scaleButton.textContent = Math.round(zoom * 100) + "%";
    scaleButton.setAttribute(
      "aria-label",
      scaleButton.textContent + L("，恢复适合宽度"),
    );
    root.querySelector("#meter").style.width = (current / count) * 100 + "%";
    h.position({
      page: current,
      zoom,
      offset:
        (sc.scrollTop - sheets[current].offsetTop) /
        sheets[current].offsetHeight,
    });
  }
  async function show(n, text = "", offset = 0) {
    n = Math.min(count, Math.max(1, Math.round(n) || 1));
    const el = sheets[n];
    const old = pin;
    pin = text ? { page: n, text } : null;
    if (old) marks(old.page);
    sc.scrollTop = el.offsetTop + offset * el.offsetHeight - 6;
    input.value = n;
    track();
    await paint(el);
    if (dead || !text || pin?.text !== text) return;
    marks(n);
    const node = locate(el, text)[0];
    if (node) {
      sc.scrollTop +=
        node.getBoundingClientRect().top -
        sc.getBoundingClientRect().top -
        sc.clientHeight * 0.26;
      track();
    } else h.warn(L("已定位到页，未能精确匹配选文。"));
  }
  function layout(n, off = 0) {
    for (const el of painted.keys()) release(el);
    const w = Math.round(Math.min(sc.clientWidth - 32, 1050) * zoom);
    for (const el of sheets.slice(1)) {
      el.style.width = w + "px";
      el.style.height = w * el.ratio + "px";
    }
    show(n, "", off);
    observer?.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) paint(e.target);
          else if (Math.abs(+e.target.dataset.page - current) > 1)
            release(e.target);
        }
      },
      { root: sc, rootMargin: "600px 0px" },
    );
    sheets.slice(1).forEach((el) => observer.observe(el));
  }
  let width = sc.clientWidth;
  const resize = new ResizeObserver(() => {
    if (width === sc.clientWidth) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (width !== sc.clientWidth) {
        width = sc.clientWidth;
        layout(
          current,
          (sc.scrollTop - sheets[current].offsetTop) /
            sheets[current].offsetHeight,
        );
      }
    }, 80);
  });
  resize.observe(sc);
  sc.onscroll = () => {
    track();
    h.hide();
  };
  input.onchange = () => {
    input.blur();
    show(+input.value);
  };
  function select() {
    const s = getSelection();
    if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0),
      layer = r.startContainer.parentElement?.closest(".textLayer");
    if (!layer || !sc.contains(layer)) return;
    if (!layer.contains(r.endContainer)) {
      h.warn(L("请按页选取引文，以保留准确页码。"));
      return;
    }
    const base = layer.getBoundingClientRect(),
      rects = [...r.getClientRects()]
        .filter((b) => b.width > 0 && b.height > 0)
        .map((b) => [
          (b.x - base.x) / base.width,
          (b.y - base.y) / base.height,
          b.width / base.width,
          b.height / base.height,
        ]);
    const text = s.toString().trim().replace(/\s+/g, " ");
    if (text.length > 1500) {
      h.warn(L("请将选文缩短到 1500 字符以内。"));
      return;
    }
    if (text && rects.length)
      h.select(
        { text, page: +layer.parentElement.dataset.page, rects, document: id },
        r.getBoundingClientRect(),
      );
  }
  let selectTimer;
  function changed() {
    clearTimeout(selectTimer);
    if (!getSelection().isCollapsed) selectTimer = setTimeout(select, 150);
  }
  document.addEventListener("selectionchange", changed);
  sc.onpointerdown = (e) => {
    if (e.target.closest(".textLayer")) sc.classList.add("dragging");
  };
  function clearDrag() {
    sc.classList.remove("dragging");
  }
  document.addEventListener("pointerup", clearDrag);
  sc.onpointerup = () =>
    setTimeout(() => {
      if (!dead) select();
    }, 5);
  layout(current, h.saved.offset || 0);
  const ready = (async () => {
    for (const o of (await pdf.getOutline().catch(() => [])) || []) {
      try {
        const d =
          typeof o.dest === "string"
            ? await pdf.getDestination(o.dest)
            : o.dest;
        toc.push({
          title: o.title,
          page:
            1 + (Number.isInteger(d[0]) ? d[0] : await pdf.getPageIndex(d[0])),
        });
      } catch {}
    }
    for (let i = 1; i <= count && !dead; i++) {
      try {
        const content = await (await pdf.getPage(i)).getTextContent();
        pages[i - 1] = content.items
          .map((x) => x.str)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        for (const x of content.items) {
          const title = x.str?.trim();
          if (
            /^(?:[\d.]+\s*)?(abstract|introduction|related work|methods?|materials and methods|results|discussion|conclusions?|limitations|references|研究方法|摘要|引言|结论|讨论|参考文献)$/i.test(
              title,
            ) &&
            !seen.has(title)
          ) {
            seen.add(title);
            toc.push({ page: i, title });
          }
        }
      } catch {
        pages[i - 1] = "";
      }
      if (i % 5 === 0) await pause();
    }
    if (!dead)
      h.indexed(
        pages,
        toc.sort((a, b) => a.page - b.page),
      );
    return pages;
  })();
  return {
    ready,
    count,
    show,
    zoom(d) {
      zoom = Math.max(0.6, Math.min(2.4, zoom + d));
      layout(
        current,
        (sc.scrollTop - sheets[current].offsetTop) /
          sheets[current].offsetHeight,
      );
    },
    refreshMarks() {
      for (const el of painted.keys()) marks(+el.dataset.page);
    },
    destroy() {
      dead = true;
      document.removeEventListener("pointerup", clearDrag);
      clearTimeout(selectTimer);
      clearTimeout(timer);
      document.removeEventListener("selectionchange", changed);
      observer.disconnect();
      resize.disconnect();
      for (const el of painted.keys()) release(el);
      pdf.destroy().catch(() => {});
    },
  };
}
