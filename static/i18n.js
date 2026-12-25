const languages = [
  ["en", "English"],
  ["zh-Hans", "简体中文"],
  ["zh-Hant", "繁體中文"],
];
const storageKey = "reading-studio-language";
let language = "en";
try {
  const saved = localStorage.getItem(storageKey);
  if (languages.some(([code]) => code === saved)) language = saved;
} catch {
  // Local storage can be disabled. The selector still works for this page load.
}

const response = await fetch(new URL("messages.json?edition=academic2", import.meta.url));
const messages = await response.json();

export function getLanguage() {
  return language;
}

export function setLanguage(code) {
  if (!languages.some(([supported]) => supported === code)) return;
  language = code;
  try {
    localStorage.setItem(storageKey, code);
  } catch {
    // Keep the in-memory choice.
  }
}

export function t(key, values = {}) {
  return (messages[key]?.[language] ?? key).replace(/\{(\w+)\}/g,
    (placeholder, name) => Object.hasOwn(values, name) ? String(values[name]) : placeholder);
}

export function languageOptions() {
  return `<label class="role language"><span>${t("Language")}</span>
    <select id="language" aria-label="${t("Language")}">
    ${languages.map(([code, name]) =>
      `<option lang="${code}" value="${code}"${code === language ? " selected" : ""}>${name}</option>`).join("")}
    </select></label>`;
}
