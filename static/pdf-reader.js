import { GlobalWorkerOptions, TextLayer, getDocument } from "./pdfjs/pdf.min.mjs";
const pdfUrl = id => id.startsWith("shared-") ? "./class/"+id.slice(7)+"/pdf" : "./static/papers/"+id+".pdf";
import { t } from "./i18n.js?edition=reader3b";

GlobalWorkerOptions.workerSrc = new URL("./pdfjs/pdf.worker.min.mjs", import.meta.url).href;
const FILE_LIMIT = 30 * 1024 * 1024;
const options = { isEvalSupported: false, useWasm: false, maxImageSize: 16000000 };
const e = value => String(value ?? "").replace(/[&<>"']/g,
  char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const label = key => e(t(key));

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("reading-studio-pdf-v1:" + new URL("../", import.meta.url).pathname, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("papers");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function localFile(id, file) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("papers", file ? "readwrite" : "readonly");
      const store = transaction.objectStore("papers");
      const request = file ? store.put(file, id) : store.get(id);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

const normalize = text => text.normalize("NFKC").replace(/\s+/g, " ").toLowerCase().trim();
const textOf = content => content.items.map(item => item.str || "").join(" ");

export async function importPdf(file) {
  if (!file || file.size > FILE_LIMIT) throw new Error(t("Choose a PDF no larger than 30 MB."));
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.slice(0, 1024)).includes("%PDF-")) {
    throw new Error(t("This file is not a valid PDF."));
  }
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const id = "local-" + [...new Uint8Array(hash)].map(value => value.toString(16).padStart(2, "0")).join("");
  const task = getDocument({ ...options, data: bytes });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 1000) throw new Error(t("Choose a PDF with at most 1,000 pages."));
    const excerpt = textOf(await (await pdf.getPage(1)).getTextContent()).replace(/\s+/g, " ").trim().slice(0, 700);
    const meta = { id, title: file.name.replace(/\.pdf$/i, "").slice(0, 240) || "PDF", pages: pdf.numPages, excerpt };
    await localFile(id, { file, meta });
    return meta;
  } catch (error) {
    if (error.name === "PasswordException") throw new Error(t("Password-protected PDFs are unavailable in this reader."));
    if (error.name === "InvalidPDFException") throw new Error(t("This file is not a valid PDF."));
    throw error;
  } finally {
    await task.destroy().catch(() => {});
  }
}

export async function getLocalMetadata(id) {
  return (await localFile(id))?.meta;
}

const clamp = value => Math.max(0, Math.min(1, value));
const control = (action, title, symbol = "") =>
  `<button type="button" class="button ${symbol ? "icon-button" : "secondary"}" data-pdf="${action}"
    aria-label="${label(title)}" title="${label(title)}">${symbol ? `<span aria-hidden="true">${symbol}</span>` : label(title)}</button>`;

export function mountReader(root, doc, callbacks = {}) {
  const { annotations = [], goTo, onSelect = () => {}, onReady = () => {}, outline = [], groupId = "library", onBookmark, tools } = callbacks;
  let renderNumber = 0, searchNumber = 0, disposed = false, loading, currentRender, textLayer, pdf, selection;
  let zoom = 1, pageNumber = goTo || 1;
  const index = new Map();
  const pending = new Set();
  function track(promise) {
    pending.add(promise);
    const remove = () => pending.delete(promise);
    promise.then(remove, remove);
    return promise;
  }
  const positionKey = `rs-pdf-position:${new URL("../", import.meta.url).pathname}:${groupId}:${doc.id}`;
  try {
    const saved = JSON.parse(localStorage.getItem(positionKey));
    if (!goTo && saved) { pageNumber = saved.page; zoom = saved.zoom; }
  } catch {}
  root.innerHTML = `<div class="pdf-controls" aria-label="${label("PDF controls")}">
    <div class="pdf-control-group">${control("previous", "Previous page", "‹")}${control("next", "Next page", "›")}
    <label for="pdf-page-input" class="sr">${label("PDF page")}</label><input id="pdf-page-input" type="number" value="1" min="1">
    <span data-pdf-total></span></div>
    <div class="pdf-control-group pdf-zoom">${control("out", "Zoom out", "−")}<span data-zoom>100%</span>${control("in", "Zoom in", "+")}
    ${onBookmark ? control("bookmark", "Bookmark page", "☆") : ""}</div>
    <select data-pdf-outline aria-label="${label("Paper sections")}" hidden></select>
    <details class="pdf-search"><summary>${label("Search PDF")}</summary><div class="pdf-search-fields">
      <input data-pdf-query type="search" aria-label="${label("Search PDF")}" placeholder="${label("Find in this PDF")}">${control("search", "Search")}
      <div data-pdf-matches class="pdf-matches" hidden></div></div></details>
    </div><div data-pdf-status class="pdf-status" aria-live="polite">${label("Opening PDF…")}</div>
    <div class="pdf-scroll"><div class="pdf-sheet"></div></div>`;
  if (tools) root.querySelector(".pdf-controls").after(tools);
  const sheet = root.querySelector(".pdf-sheet");
  const scrolling = root.querySelector(".pdf-scroll");
  const input = root.querySelector("#pdf-page-input");
  const status = root.querySelector("[data-pdf-status]");
  const matches = root.querySelector("[data-pdf-matches]");
  const toc = root.querySelector("[data-pdf-outline]");
  const find = root.querySelector("[data-pdf-query]");
  const message = key => {
    status.hidden = false;
    status.textContent = t(key);
  };
  const storePosition = () => {
    try { localStorage.setItem(positionKey, JSON.stringify({ page: pageNumber, zoom })); } catch {}
  };

  function clearSelection() {
    selection = null;
    onSelect(null);
  }

  function selectionChanged() {
    const active = window.getSelection();
    if (!active || active.isCollapsed || !textLayer?.div?.isConnected || !active.rangeCount) return;
    const range = active.getRangeAt(0);
    const layer = textLayer.div;
    if (!layer.contains(range.startContainer) || !layer.contains(range.endContainer)) return;
    const base = sheet.getBoundingClientRect();
    const rects = Array.from(range.getClientRects())
      .filter(r => r.width > 0.5 && r.height > 0.5 && r.right > base.left && r.left < base.right)
      .slice(0, 80).map(r => [
        clamp((r.left - base.left) / base.width), clamp((r.top - base.top) / base.height),
        clamp(r.width / base.width), clamp(r.height / base.height),
      ]);
    const text = active.toString().replace(/\s+/g, " ").trim().slice(0, 1500);
    if (!text || !rects.length) return;
    selection = { document: doc.id, page: pageNumber, rects, text };
    onSelect(selection);
  }

  function overlay(container) {
    for (const annotation of annotations.filter(item => item.page === pageNumber && item.document === doc.id
      && ["highlight", "note", "evidence", "discuss"].includes(item.kind))) {
      for (const rect of annotation.rects) {
        const mark = document.createElement("span");
        mark.className = "pdf-mark " + (["amber", "mint", "lavender"].includes(annotation.color) ? annotation.color : "amber");
        mark.style.left = `${rect[0] * 100}%`;
        mark.style.top = `${rect[1] * 100}%`;
        mark.style.width = `${rect[2] * 100}%`;
        mark.style.height = `${rect[3] * 100}%`;
        container.append(mark);
      }
    }
  }

  function show(number) {
    return track(renderPage(number));
  }

  async function renderPage(number) {
    if (!pdf || disposed) return;
    const sequence = ++renderNumber;
    currentRender?.cancel();
    textLayer?.task.cancel();
    clearSelection();
    pageNumber = Math.max(1, Math.min(pdf.numPages, Math.trunc(number) || 1));
    input.value = pageNumber;
    input.max = pdf.numPages;
    root.querySelector("[data-zoom]").textContent = Math.round(zoom * 100) + "%";
    root.querySelector('[data-pdf="previous"]').disabled = pageNumber <= 1;
    root.querySelector('[data-pdf="next"]').disabled = pageNumber >= pdf.numPages;
    storePosition();
    message("Rendering page…");
    root.dataset.pdfReady = "false";
    onReady(false);
    try {
      const page = await pdf.getPage(pageNumber);
      if (disposed || sequence !== renderNumber) return;
      const original = page.getViewport({ scale: 1 });
      const width = Math.min(950, Math.max(260, scrolling.clientWidth - 26));
      const viewport = page.getViewport({ scale: width / original.width * zoom });
      const canvas = document.createElement("canvas");
      const factor = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.floor(viewport.width * factor);
      canvas.height = Math.floor(viewport.height * factor);
      const marks = document.createElement("div");
      marks.className = "pdf-marks";
      const div = document.createElement("div");
      div.className = "textLayer";
      sheet.style.width = `${viewport.width}px`;
      sheet.style.height = `${viewport.height}px`;
      sheet.style.setProperty("--total-scale-factor", viewport.scale);
      sheet.replaceChildren(canvas, marks, div);
      overlay(marks);
      scrolling.scrollTop = 0;
      const render = page.render({ canvas, viewport, transform: [factor, 0, 0, factor, 0, 0] });
      currentRender = render;
      const renderDone = track(render.promise.then(() => null, error => error));
      const content = await page.getTextContent();
      if (disposed || sequence !== renderNumber) return;
      const text = textOf(content);
      index.set(pageNumber, text);
      const task = new TextLayer({ textContentSource: content, container: div, viewport });
      textLayer = { task, div };
      const [renderError] = await Promise.all([renderDone, task.render()]);
      if (renderError) throw renderError;
      if (disposed || sequence !== renderNumber) return;
      message(text.trim() ? "" : "No extractable text on this page. You can still read the image and bookmark the page.");
      status.hidden = Boolean(text.trim());
      root.dataset.pdfReady = text.trim() ? "true" : "image";
      onReady(Boolean(text.trim()));
    } catch (error) {
      if (!disposed && sequence === renderNumber && error.name !== "RenderingCancelledException") message("This PDF page could not be rendered.");
    }
  }

  async function search() {
    if (!pdf) return;
    const query = normalize(find.value);
    const key = ++searchNumber;
    matches.hidden = false;
    if (!query) { matches.textContent = t("Enter a search term."); return; }
    matches.textContent = t("Searching all PDF pages…");
    const results = [];
    try {
      for (let page = 1; page <= pdf.numPages; page++) {
        if (disposed || key !== searchNumber) return;
        if (!index.has(page)) index.set(page, textOf(await (await pdf.getPage(page)).getTextContent()));
        const text = normalize(index.get(page));
        const offset = text.indexOf(query);
        if (offset !== -1) results.push({ page, sample: text.slice(Math.max(0, offset - 38), offset + query.length + 48) });
      }
      if (disposed || key !== searchNumber) return;
      matches.innerHTML = results.length
        ? results.map(hit => `<button type="button" data-pdf-jump="${hit.page}" class="button quiet">P. ${hit.page} · ${e(hit.sample)}</button>`).join("")
        : label("No matching extractable text.");
    } catch {
      if (!disposed && key === searchNumber) matches.textContent = t("PDF text search could not finish.");
    }
  }

  async function open() {
    try {
      const local = doc.id.startsWith("local-") ? await localFile(doc.id) : null;
      if (doc.id.startsWith("local-") && !local) { message("Import this PDF again to open it in this browser."); return; }
      if (disposed) return;
      const input = local ? { ...options, data: new Uint8Array(await local.file.arrayBuffer()) }
        : { ...options, url: pdfUrl(doc.id) };
      if (disposed) return;
      loading = getDocument(input);
      pdf = await loading.promise;
      if (disposed) return;
      root.querySelector("[data-pdf-total]").textContent = `/ ${pdf.numPages}`;
      const items = [...outline];
      if (!items.length) {
        for (const item of (await pdf.getOutline()) || []) {
          const dest = typeof item.dest === "string" ? await pdf.getDestination(item.dest) : item.dest;
          if (!dest?.[0] && dest?.[0] !== 0) continue;
          try {
            const page = Number.isInteger(dest[0]) ? dest[0] + 1 : (await pdf.getPageIndex(dest[0])) + 1;
            items.push({ title: item.title, page });
          } catch {}
        }
      }
      toc.hidden = !items.length;
      toc.innerHTML = `<option value="">${label("Paper sections")}</option>` + items.map(
        item => `<option value="${item.page}">${e(item.title)} · ${item.page}</option>`).join("");
      await show(pageNumber);
    } catch {
      if (!disposed) message("The PDF could not be opened. Try the original source or import it again.");
    }
  }

  root.addEventListener("click", event => {
    const button = event.target.closest("[data-pdf], [data-pdf-jump]");
    if (!button || !pdf) return;
    const action = button.dataset.pdf;
    if (button.dataset.pdfJump) show(Number(button.dataset.pdfJump));
    if (action === "previous" || action === "next") show(pageNumber + (action === "previous" ? -1 : 1));
    if (action === "in" || action === "out") {
      zoom = Math.max(0.75, Math.min(2.5, zoom + (action === "in" ? 0.25 : -0.25)));
      show(pageNumber);
    }
    if (action === "search") track(search());
    if (action === "bookmark") onBookmark({ document: doc.id, page: pageNumber, rects: [], text: "" });
  });
  input.addEventListener("change", () => show(Number(input.value)));
  toc.addEventListener("change", () => { if (toc.value) show(Number(toc.value)); });
  find.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); track(search()); } });
  document.addEventListener("selectionchange", selectionChanged);
  let lastWidth = scrolling.clientWidth;
  const resize = new ResizeObserver(() => {
    const width = scrolling.clientWidth;
    if (Math.abs(width - lastWidth) < 4) return;
    lastWidth = width;
    if (width && pdf && !disposed) show(pageNumber);
  });
  resize.observe(scrolling);
  track(open());
  return {
    refreshMarks() {
      const marks = sheet.querySelector(".pdf-marks");
      if (marks) { marks.replaceChildren(); overlay(marks); }
    },
    selection: () => selection,
    show,
    destroy() {
      disposed = true;
      currentRender?.cancel();
      textLayer?.task.cancel();
      resize.disconnect();
      document.removeEventListener("selectionchange", selectionChanged);
      Promise.allSettled([...pending]).then(() => loading?.destroy()).catch(() => {});
    },
  };
}

export async function loadPaper(id){
  if(!id.startsWith("local-"))return getDocument({...options,url:pdfUrl(id)}).promise
  const record=await localFile(id)
  if(!record)throw Error("当前浏览器找不到材料，请重新导入 PDF。")
  return getDocument({...options,data:new Uint8Array(await record.file.arrayBuffer())}).promise
}
