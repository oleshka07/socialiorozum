// Виправлення аудиту 30.12: адреса клієнта для лімітів, вільний час у календарі, місцева північ у поясі.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clientIp } from "../dist/clientip.js";
import { slotNets, freeAt } from "../dist/schedule.js";
import { zonedToUtc } from "../dist/tgcompose.js";

const req = (peer, headers = {}) => ({ headers, raw: { socket: { remoteAddress: peer } } });

test("clientIp: від проксі поруч - X-Real-IP, X-Forwarded-For не впливає ніколи", () => {
  assert.equal(clientIp(req("172.18.0.1", { "x-real-ip": "203.0.113.7", "x-forwarded-for": "1.1.1.1" })), "203.0.113.7");
  assert.equal(clientIp(req("::ffff:127.0.0.1", { "x-real-ip": "2001:db8::5" })), "2001:db8::5");
  assert.equal(clientIp(req("172.18.0.1", { "x-forwarded-for": "1.1.1.1" })), "172.18.0.1");
});
test("clientIp: чужому сусіду й сміттю в заголовку не віримо", () => {
  assert.equal(clientIp(req("198.51.100.9", { "x-real-ip": "203.0.113.7" })), "198.51.100.9");
  assert.equal(clientIp(req("10.0.0.2", { "x-real-ip": "не адреса" })), "10.0.0.2");
});
test("slotNets: власна підмножина слота, інакше мережі поста, інакше Telegram", () => {
  const post = { telegram: { on: true }, threads: { on: true }, facebook: { on: false } };
  assert.deepEqual(slotNets({ threads: { on: true } }, post), ["threads"]);
  assert.deepEqual(slotNets(null, post), ["telegram", "threads"]);
  assert.deepEqual(slotNets(null, null), ["telegram"]);
});
test("freeAt: обходить зайнятий час лише тієї самої мережі", () => {
  const at = Date.UTC(2027, 0, 5, 9, 0), busy = [{ at, nets: ["telegram"] }, { at: at + 90 * 60000, nets: ["telegram"] }];
  assert.equal(freeAt(new Date(at), ["threads"], busy).getTime(), at);
  assert.equal(freeAt(new Date(at), ["telegram"], busy).getTime(), at + 180 * 60000);
});
test("zonedToUtc: вечір, що припадає на північ UTC, лишається в тому самому дні", () => {
  assert.equal(zonedToUtc(2026, 12, 31, 22, 0, "Europe/Kyiv").toISOString(), "2026-12-31T20:00:00.000Z");
  assert.equal(zonedToUtc(2026, 12, 31, 2, 0, "Europe/Kyiv").toISOString(), "2026-12-31T00:00:00.000Z");
  assert.equal(zonedToUtc(2026, 7, 15, 21, 30, "Europe/Kyiv").toISOString(), "2026-07-15T18:30:00.000Z");
});
