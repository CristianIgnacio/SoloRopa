const assert = require("node:assert/strict");
const { test } = require("node:test");
const {
  initialLoadEnd,
  interleaveByBrand,
  rankNewArrivals,
  selectNewArrivals,
  NEW_ARRIVALS_MAX_PER_BRAND,
} = require("../src/utils/newArrivals");

const now = new Date("2026-12-05T12:00:00Z");
const hoursAgo = (n) => new Date(now.getTime() - n * 60 * 60 * 1000);
const item = (id, brand, ageHours, trendingScore = 0) => ({ id, brand, createdAt: hoursAgo(ageHours), trendingScore });
const ids = (list) => list.map((p) => p.id);

test("la carga inicial de una marca dura 24 horas desde su primer producto", () => {
  assert.equal(initialLoadEnd(hoursAgo(48)).getTime(), hoursAgo(24).getTime());
});

test("lo más nuevo va primero y dentro del mismo día sube lo que tiene interés", () => {
  const ranked = rankNewArrivals([
    item("viejo", "A", 72, 50),
    item("hoy-sin-interes", "A", 1, 0),
    item("hoy-con-interes", "A", 3, 4),
  ]);
  assert.deepEqual(ids(ranked), ["hoy-con-interes", "hoy-sin-interes", "viejo"]);
});

test("intercala marcas sin perder el orden dentro de cada una", () => {
  const result = interleaveByBrand([
    { id: "a1", brand: "A" }, { id: "a2", brand: "A" }, { id: "a3", brand: "A" },
    { id: "b1", brand: "B" }, { id: "c1", brand: "C" }, { id: "b2", brand: "B" },
  ]);
  assert.deepEqual(ids(result), ["a1", "b1", "c1", "a2", "b2", "a3"]);
});

test("un drop grande de una marca no llena la sección", () => {
  const drop = Array.from({ length: 20 }, (_, i) => item(`a${i}`, "A", 1 + i * 0.01));
  const others = [item("b1", "B", 30), item("c1", "C", 50), item("d1", "D", 70)];
  const result = selectNewArrivals([...drop, ...others], 6);
  assert.equal(result.filter((p) => p.brand === "A").length, NEW_ARRIVALS_MAX_PER_BRAND);
  assert.deepEqual(new Set(ids(result)), new Set(["a0", "a1", "a2", "b1", "c1", "d1"]));
});

test("si no alcanza, completa con el respaldo y al final sin tope", () => {
  const candidates = [item("a1", "A", 1), item("a2", "A", 2), item("a3", "A", 3), item("a4", "A", 4)];
  const fallback = [item("b1", "B", 200)];
  const result = selectNewArrivals(candidates, 6, fallback);
  assert.equal(result.length, 5);
  assert.deepEqual(ids(result), ["a1", "b1", "a2", "a3", "a4"]);
});

test("no repite productos que vienen en ambas listas", () => {
  const shared = item("a1", "A", 1);
  const result = selectNewArrivals([shared], 5, [shared, item("b1", "B", 2)]);
  assert.deepEqual(ids(result), ["a1", "b1"]);
});
