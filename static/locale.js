const choices = [
  ["zh-Hans", "简体中文"],
  ["en", "English"],
  ["zh-Hant", "繁體中文"],
];
const key = "reading-studio-language";
const saved = localStorage.getItem(key);
export const lang = choices.find(([code]) => code === saved)?.[0] || "zh-Hans";
document.documentElement.lang = lang;
const dictionary =
  lang === "zh-Hans"
    ? {}
    : await fetch(new URL("strings.json?v=16", import.meta.url)).then((r) =>
        r.json(),
      );
export function L(source) {
  if (!source || lang === "zh-Hans") return source;
  const key = source.trim();
  const result = dictionary[key]?.[lang === "en" ? 0 : 1];
  return result == null ? source : source.replace(key, () => result);
}
export function languagePicker() {
  return `<label class="localePicker">
 <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M3 9h18M3 15h18"/></svg>
 <select id="language" aria-label="${lang === "en" ? "Language" : lang === "zh-Hant" ? "語言" : "语言"}">${choices.map(([k, label]) => `<option value="${k}" lang="${k}" ${k === lang ? "selected" : ""}>${label}</option>`).join("")}</select>
 <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 8l5 5 5-5"/></svg></label>`;
}
document.addEventListener("change", (e) => {
  if (
    e.target.id !== "language" ||
    !choices.some(([k]) => k === e.target.value)
  )
    return;
  localStorage.setItem(key, e.target.value);
  location.reload();
});
