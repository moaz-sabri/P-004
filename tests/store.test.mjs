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

function loadStore(saved) {
  const values = new Map(Object.entries(saved || {}));
  const context = {
    localStorage: {
      getItem: (key) => values.has(key) ? values.get(key) : null,
      setItem: (key, value) => values.set(key, String(value)),
      removeItem: (key) => values.delete(key),
    },
    navigator: { onLine: false },
    document: { documentElement: { setAttribute() {}, removeAttribute() {} } },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {},
    console,
  };
  context.window = context;
  context.I18n = I18n;
  vm.createContext(context);
  for (const file of ["utils.js", "ui/icons.js", "ui/templates.js", "services/store.js"]) run(context, file);
  return context.StudioStore;
}

test("an appointment without a date needs booking and is never urgent", () => {
  const store = loadStore();
  const appointment = store.addItem({ title: "dentist", type: "appointment" });
  const task = store.addItem({ title: "task" });

  assert.equal(appointment.date, "");
  assert.equal(store.needsBooking(appointment), true);
  assert.notEqual(task.date, "");
  assert.deepEqual(Array.from(store.getUrgentItems(), (i) => i.id), [task.id]);
  assert.equal(store.getStats().late, 0);
});

test("only the last two default phases count as finished", () => {
  const store = loadStore();

  assert.equal(store.isPhaseDone(2), false);
  assert.equal(store.isPhaseDone(3), true);
});

test("a party's details are stored once and items point to it", () => {
  const store = loadStore();
  const party = store.addClient({ name: "clinic", phone: "123" });
  const item = store.addItem({ title: "visit", cid: party.id });

  assert.equal("who" in item || "phone" in item, false);
  store.updateClient(party.id, { name: "new clinic" });
  assert.equal(store.getClientName(item.cid), "new clinic");
  assert.equal(store.getUnifiedItems({ query: "new clinic" }).length, 1);
});

test("a weekly shift repeats on its days, except skipped ones", () => {
  const store = loadStore();
  // 2027-01-04 is a Monday.
  const shift = store.addItem({ title: "work", type: "shift", date: "2027-01-04", days: "1,3", until_date: "2027-01-13" });
  const dates = () => Array.from(store.getOccurrences("2027-01-01", "2027-01-31"), (i) => i.date);

  assert.deepEqual(dates(), ["2027-01-04", "2027-01-06", "2027-01-11", "2027-01-13"]);
  store.skipOccurrence(shift.id, "2027-01-06");
  assert.deepEqual(dates(), ["2027-01-04", "2027-01-11", "2027-01-13"]);
  assert.equal(store.getUrgentItems().length, 0);
});

test("a linked item waits for the earlier one and cannot form a loop", () => {
  const store = loadStore();
  const first = store.addItem({ title: "first" });
  const second = store.addItem({ title: "second", after_id: first.id });

  assert.equal(store.getBlocker(second).id, first.id);
  assert.equal(store.getLinkCandidates(first.id).length, 0);
  store.toggleItemDone(first.id);
  assert.equal(store.getBlocker(second), null);
});

test("a backup carries custom project phases", () => {
  const source = loadStore();
  const phases = source.getProjectPhases();
  phases[0].label = "idea";
  source.saveProjectPhases(phases);

  const target = loadStore();
  assert.equal(target.importData(source.exportData()).success, true);
  assert.equal(target.getProjectPhases()[0].label, "idea");
});

test("shared rows follow the server and stay out of the export", () => {
  const store = loadStore();
  const family = {
    role: "member", members: [{ id: 7, name: "Sam", role: "owner" }], clients: [],
    items: [{ id: "f1", title: "theirs", owner: 7, shared: true, date: "2026-01-01", cid: "" }], projects: [],
  };
  store.applyServerChanges({ family });

  assert.equal(store.getOwnerName(store.getItem("f1")), "Sam");
  store.deleteItem("f1");
  assert.ok(store.getItem("f1"), "only the creator deletes");
  assert.equal(store.updateItem("f1", { shared: false }).shared, true);
  assert.equal(store.exportData().includes("theirs"), false);

  store.applyServerChanges({ family: null });
  assert.equal(store.getItem("f1"), null);
});
