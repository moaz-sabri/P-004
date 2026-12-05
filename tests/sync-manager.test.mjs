import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const en = JSON.parse(fs.readFileSync(path.join(ROOT, "src/i18n/en.json"), "utf8"));
// The app's classic modules read the global I18n that src/js/i18n.js sets up in the browser.
const I18n = { t: key => en[key] ?? key, lang: "en", locale: "en-GB", dir: "ltr", defaultLabel: (key, stored) => stored || en[key] || key };
const run = (context, file) => vm.runInContext(fs.readFileSync(path.join(ROOT, "src/js", file), "utf8"), context);

function createStorage(initial) {
  const values = new Map(Object.entries(initial || {}));
  return {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

function loadManager(storage, fetchImpl) {
  const listeners = {};
  const window = {
    addEventListener: (name, fn) => { listeners[name] = fn; },
  };
  const context = {
    window,
    navigator: { onLine: false },
    localStorage: storage,
    setInterval: () => 0,
    clearInterval: () => {},
    fetch: fetchImpl || (() => Promise.resolve({ ok: false })),
    console,
    Date,
    Math,
    Promise,
    crypto: undefined,
  };
  context.I18n = I18n;
  context.document = { cookie: "" };
  vm.createContext(context);
  run(context, "utils.js");
  window.StudioUtils = context.StudioUtils ?? window.StudioUtils;
  run(context, "services/sync-manager.js");
  return { manager: context.window.StudioSync, window: context.window };
}

test("new queued changes receive an operation_id", () => {
  const storage = createStorage();
  const manager = loadManager(storage).manager;
  manager.enqueueChange("project", "p-1", "create", { name: "Test" });

  const queue = JSON.parse(storage.getItem("p004.syncQueue"));
  assert.equal(queue.length, 1);
  assert.equal(typeof queue[0].operation_id, "string");
  assert.equal(queue[0].operation_id, queue[0].id);
});

test("failed sync rejects and preserves pending changes", async () => {
  const storage = createStorage();
  const { manager, window } = loadManager(storage, () => Promise.reject(new Error("network down")));
  manager.isOnline = true;
  manager.queue = [{ id: "op-1", operation_id: "op-1", entity_type: "item", entity_id: "i-1", action: "update", payload: {}, client_timestamp: 1 }];
  manager._notify = () => {};
  manager._saveQueue = () => {};
  window.StudioAuth = { isLoggedIn: () => true, getToken: () => "token" };
  await assert.rejects(manager.sync(), error => error.code === "offline");
  assert.equal(manager.queue.length, 1);
});

test("undo after delete sends a create, not the delete", () => {
  const manager = loadManager(createStorage()).manager;
  manager.enqueueChange("item", "i-1", "delete", {});
  manager.enqueueChange("item", "i-1", "create", { title: "Back" });
  assert.equal(manager.queue.length, 1);
  assert.equal(manager.queue[0].action, "create");
  assert.equal(manager.queue[0].payload.title, "Back");
});
