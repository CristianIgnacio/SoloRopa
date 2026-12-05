const assert = require("node:assert/strict");
const { test } = require("node:test");
const { computeTrendingScores, decayFactor, pickWithBrandCap } = require("../src/utils/trending");

const now = new Date("2026-12-04T12:00:00Z");
const daysAgo = (n) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);
const signal = (productId, type, actor, ageDays) => ({ productId, type, actor, at: daysAgo(ageDays) });
const old = new Map([["a", daysAgo(100)], ["b", daysAgo(100)]]);

test("una interacción de hoy vale completa y a los 7 días vale la mitad", () => {
  assert.equal(decayFactor(now, now), 1);
  assert.equal(decayFactor(daysAgo(7), now), 0.5);
});

test("fuera de la ventana de 14 días no cuenta", () => {
  assert.equal(decayFactor(daysAgo(15), now), 0);
  const scores = computeTrendingScores([signal("a", "favorite", "u1", 15)], now, old);
  assert.equal(scores.has("a"), false);
});

test("pesos: vista 1, click a la tienda 3, favorito 5", () => {
  const scores = computeTrendingScores([
    signal("a", "view", "u1", 0),
    signal("a", "click", "u1", 0),
    signal("a", "favorite", "u1", 0),
  ], now, old);
  assert.equal(scores.get("a"), 9);
});

test("la misma persona suma una vista por día y un favorito en toda la ventana", () => {
  const scores = computeTrendingScores([
    signal("a", "view", "1.2.3.4", 0),
    signal("a", "view", "1.2.3.4", 0.1),   // mismo día: no suma
    signal("a", "view", "1.2.3.4", 7),     // otro día: suma 0.5
    signal("b", "favorite", "u1", 0),
    signal("b", "favorite", "u1", 3),      // ya contado
    signal("b", "favorite", "u2", 0),
  ], now, old);
  assert.equal(scores.get("a"), 1.5);
  assert.equal(scores.get("b"), 10);
});

test("lo reciente pesa más que lo antiguo con el mismo interés", () => {
  const scores = computeTrendingScores([
    signal("a", "favorite", "u1", 1),
    signal("b", "favorite", "u1", 12),
  ], now, old);
  assert.ok(scores.get("a") > scores.get("b"));
});

test("un producto recién llegado con interés sube un 50%", () => {
  const createdAt = new Map([["a", daysAgo(3)], ["b", daysAgo(30)]]);
  const scores = computeTrendingScores([signal("a", "view", "u1", 0), signal("b", "view", "u1", 0)], now, createdAt);
  assert.equal(scores.get("a"), 1.5);
  assert.equal(scores.get("b"), 1);
});

test("tope por marca: salta los que pasan el tope y completa una lista existente", () => {
  const p = (id, brand) => ({ id, brand });
  const candidates = [p("1", "mdf"), p("2", "mdf"), p("3", "mdf"), p("4", "treino"), p("5", "mdf")];
  assert.deepEqual(pickWithBrandCap(candidates, 3, 2).map((x) => x.id), ["1", "2", "4"]);

  const first = pickWithBrandCap(candidates, 5, 2);
  assert.deepEqual(first.map((x) => x.id), ["1", "2", "4"]);
  // Sin tope se completa con lo que faltaba, sin repetir.
  assert.deepEqual(pickWithBrandCap(candidates, 5, Infinity, first).map((x) => x.id), ["1", "2", "4", "3", "5"]);
});

test("sin sesión, una misma red suma como máximo 10 personas por producto y día", () => {
  const anon = (i, ip) => ({ ...signal("a", "view", `visitante-${i}`, 0), ip });
  const signals = [
    ...Array.from({ length: 15 }, (_, i) => anon(i, "red-1")),
    anon(99, "red-2"),
    signal("a", "view", "usuario-con-sesion", 0), // con sesión no tiene tope
  ];
  assert.equal(computeTrendingScores(signals, now, old).get("a"), 12);
});
