// Runs against a live API: API_URL=http://127.0.0.1:8004/api npm run test:api
// Use a disposable database: it creates accounts. Accounts live in TAM, so test accounts come from
// `php bin/console user:test-session` (SESSION_CMD overrides how it is run).
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import test from "node:test";

const BASE = process.env.API_URL;

async function call(path, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(`${BASE}/${path}`, {
    method: body ? "POST" : "GET", headers, body: body && JSON.stringify(body),
  });
  const json = await response.json();
  return json.ok ? json.data : json;
}

const SESSION_CMD = process.env.SESSION_CMD || "docker compose exec -T app-004 php bin/console user:test-session";

async function register() {
  return execSync(SESSION_CMD, { encoding: "utf8" }).trim().split("\n").pop();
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

  await sync(alice, "item", "i1", "create", { title: "T", date: "2026-01-01" });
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

  const claim = await call("auth/claim",
    { items: [{ id: "i1", title: "again" }, { id: "i2", title: "new" }] }, alice);
  assert.equal(claim.claimed_count, 1, "existing rows are not overwritten");

  assert.ok(Array.isArray((await call("change-log?limit=5", null, alice)).logs));
});

test("family sharing: only shared rows, only allowed edits", { skip: !BASE && "API_URL is not set" }, async () => {
  const [owner, member, outsider] = [await register(), await register(), await register()];
  const pull = (token) => sync(token, "setting", "theme", "update", { value: "auto" });
  const shared = async (token, id) => (await pull(token)).server_changes.family.items.find((row) => row.id === id);

  const space = (await call("space", { action: "create", name: "home" }, owner)).space;
  const joined = (await call("space", { action: "join", code: space.invite_code }, member)).space;
  assert.equal(joined.invite_code, null, "only the owner sees the code");
  const [ownerId, memberId] = joined.members.map((m) => m.id);

  await sync(owner, "client", "c1", "create", { name: "clinic", phone: "1", email: "a@b.c", notes: [{ text: "secret" }] });
  await sync(owner, "item", "pub", "create", { title: "shared", date: "2026-01-01", cid: "c1", shared: true });
  await sync(owner, "item", "priv", "create", { title: "private", date: "2026-01-01" });

  const family = (await pull(member)).server_changes.family;
  assert.deepEqual(family.items.map((row) => row.id), ["pub"]);
  assert.deepEqual(Object.keys(family.clients[0]).sort(), ["id", "name", "owner", "phone"]);
  assert.equal((await pull(outsider)).server_changes.family, null);
  const intruder = await sync(outsider, "item", "pub", "update", { owner: ownerId, title: "x" });
  assert.equal(intruder.rejected.length, 1);

  await sync(member, "item", "pub", "update", { owner: ownerId, done: true, shared: false, cid: "" });
  let row = await shared(member, "pub");
  assert.deepEqual([row.done, row.shared, row.cid], [true, true, "c1"]);
  assert.equal((await sync(member, "item", "pub", "delete", { owner: ownerId })).rejected.length, 1);
  assert.equal((await sync(member, "item", "priv", "update", { owner: ownerId, title: "x" })).rejected.length, 1);

  await call("space", { action: "set_role", user_id: memberId, role: "viewer" }, owner);
  assert.equal((await sync(member, "item", "pub", "update", { owner: ownerId, done: false })).rejected.length, 1);
  assert.equal((await call("space", { action: "remove", user_id: ownerId }, member)).ok, false);

  await call("space", { action: "remove", user_id: memberId }, owner);
  assert.equal((await pull(member)).server_changes.family, null);
  assert.equal((await sync(member, "item", "pub", "update", { owner: ownerId, done: false })).rejected.length, 1);

  await call("space", { action: "leave" }, owner);
  const next = (await call("space", { action: "create", name: "again" }, owner)).space;
  await call("space", { action: "join", code: next.invite_code }, member);
  assert.equal(await shared(member, "pub"), undefined, "closing a space unshares everything");
});
