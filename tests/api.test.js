// Runs against a live API: API_URL=http://localhost:8080/api npm run test:api
// Use a disposable database: it creates accounts.
const assert = require("node:assert/strict");
const test = require("node:test");

const BASE = process.env.API_URL;

async function call(path, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(`${BASE}/${path}`, {
    method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body),
  });
  return response.json();
}

async function register() {
  const username = "t" + Math.random().toString(36).slice(2, 12);
  return (await call("auth/register", { username, password: "password12345" })).token;
}

let operation = 0;
function sync(token, type, id, action, payload, editedAt = Date.now()) {
  return call("sync", {
    last_sync_timestamp: 0,
    changes: [{ entity_type: type, entity_id: id, action, payload, client_timestamp: editedAt,
      operation_id: `op-${Date.now()}-${operation++}` }],
  }, token);
}

const find = (result, table, id) => result.server_changes[table].find((row) => row.id === id);

test("sync, conflicts and isolation", { skip: !BASE && "API_URL is not set" }, async () => {
  const alice = await register();
  const bob = await register();

  await sync(alice, "item", "i1", "create", { title: "T", date: "2026-01-01", who: "x" });
  let result = await sync(alice, "item", "i1", "update", { done: true });
  assert.equal(find(result, "items", "i1").title, "T", "partial update keeps other fields");
  assert.equal(find(result, "items", "i1").done, true);

  result = await sync(bob, "item", "i1", "create", { title: "Bob", date: "2026-01-01" });
  assert.equal(find(result, "items", "i1").title, "Bob");

  result = await sync(alice, "item", "i1", "update", { title: "OLD" }, Date.now() - 100000);
  const conflict = result.conflicts[0];
  assert.equal(conflict.conflict_type, "stale_update");
  assert.equal(find(result, "items", "i1").title, "T", "users do not see each other's rows");

  await call("sync/resolve", { conflict_id: conflict.conflict_id, resolution: "keep_local" }, alice);
  result = await sync(alice, "setting", "theme", "update", { value: "auto" });
  assert.equal(find(result, "items", "i1").title, "OLD");

  const claim = await call("auth/claim_local_data",
    { items: [{ id: "i1", title: "again" }, { id: "i2", title: "new" }] }, alice);
  assert.equal(claim.claimed_count, 1, "existing rows are not overwritten");

  assert.equal((await call("change_log?limit=5", null, alice)).success, true);
});
