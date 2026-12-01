const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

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
  vm.createContext(context);
  for (const file of ["utils", "icons", "templates", "store"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", file + ".js"), "utf8"), context);
  }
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

test("phases saved before the done flag keep their meaning", () => {
  const store = loadStore({
    studio_kanban_phases: JSON.stringify([{ id: 2, label: "a" }, { id: 3, label: "b" }]),
  });

  assert.equal(store.isPhaseDone(2), false);
  assert.equal(store.isPhaseDone(3), true);
});
