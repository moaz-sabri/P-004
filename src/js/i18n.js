// I18n — Arabic, English, German on top of Foundation's i18n.
// Order: saved choice → browser language → Arabic. Static markup is translated through data-i18n
// attributes; the rest of the app (classic scripts) uses the global I18n.t(key).
import { createI18n } from "./foundation/i18n.js";
import ar from "../i18n/ar.json" with { type: "json" };
import en from "../i18n/en.json" with { type: "json" };
import de from "../i18n/de.json" with { type: "json" };

export const LANG_KEY = "p004.lang";
// The server reads this cookie to render pages and errors in the same language.
const LANG_COOKIE = "p004_lang";

const i18n = createI18n({ messages: { ar, en, de }, storageKey: LANG_KEY, meta: { ar: { locale: "ar-EG" } } });
i18n.setLang(i18n.detect());

function syncCookie() {
    try { document.cookie = `${LANG_COOKIE}=${i18n.getLang()}; path=/; max-age=31536000; SameSite=Lax`; } catch { /* no cookies */ }
}

function apply(root = document) {
    i18n.apply(root);
    if (root === document && document.body?.dataset.i18nDocTitle) {
        document.title = `${i18n.t(document.body.dataset.i18nDocTitle)} · ${i18n.t("app.title")}`;
    }
    document.querySelectorAll("[data-lang-select]").forEach(sel => { sel.value = i18n.getLang(); });
}

/** Reloads so every view, cached label and date format switches together (instant from the offline cache). */
function setLang(next) {
    if (!i18n.languages.includes(next) || next === i18n.getLang()) return;
    i18n.setLang(next);
    syncCookie();
    location.reload();
}

function bindSelectors() {
    document.querySelectorAll("[data-lang-select]").forEach(sel => {
        if (!sel.options.length) {
            for (const code of i18n.languages) sel.append(new Option(i18n.name(code), code));
        }
        sel.value = i18n.getLang();
        sel.addEventListener("change", () => setLang(sel.value));
    });
}

/** Shows the stored label unless it is still one of the built-in default names (any language). */
function defaultLabel(key, stored) {
    const builtIn = [ar[key], en[key], de[key]];
    return !stored || builtIn.includes(stored) ? i18n.t(key) : stored;
}

globalThis.I18n = {
    t: i18n.t,
    apply,
    setLang,
    defaultLabel,
    get lang() { return i18n.getLang(); },
    get locale() { return i18n.locale(); },
    get dir() { return i18n.dir(); },
    supported: i18n.languages.slice()
};

syncCookie();
const run = () => { apply(); bindSelectors(); };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run);
else run();
