const assert = require("node:assert/strict");
const { test } = require("node:test");
const { computeDeal, isSameDeal, collapseSamePrice } = require("../src/utils/deals");

const d = (iso) => new Date(`${iso}T00:00:00Z`);
const row = (price, iso, comparePrice = null) => ({ price, comparePrice, recordedAt: d(iso) });
const now = d("2026-12-04");
const old = d("2025-01-01"); // producto que existía antes de que empezara el historial

const deal = (rows, current, extra = {}) =>
  computeDeal({ rows, current, available: true, createdAt: old, now, ...extra });

// --- Con historial suficiente manda el historial ---

test("bajada real: compara con el más bajo de los 30 días previos, no con el 'antes' de la tienda", () => {
  const rows = [row(30000, "2026-09-01"), row(20000, "2026-12-02", 40000)];
  assert.deepEqual(deal(rows, { price: 20000, comparePrice: 40000 }), {
    price: 20000,
    referencePrice: 30000,
    percent: 33,
    source: "history",
    startedAt: d("2026-12-02"),
    activeSince: d("2026-12-02"),
  });
});

test("descuento inflado: subió antes de 'rebajar' y el mínimo de 30 días queda por debajo", () => {
  // 20.000 → sube a 35.000 → "rebaja" a 25.000: no es más barato que hace dos semanas.
  const rows = [row(20000, "2026-09-01"), row(35000, "2026-11-15"), row(25000, "2026-12-01", 35000)];
  assert.equal(deal(rows, { price: 25000, comparePrice: 35000 }), null);
});

test("oferta eterna: con 30 días de historial sin bajadas, el 'antes' de la tienda no cuenta", () => {
  const rows = [row(20000, "2026-09-01", 40000)];
  assert.equal(deal(rows, { price: 20000, comparePrice: 40000 }), null);
});

test("bajadas en varios pasos se cuentan desde la primera; la fecha es la de la última", () => {
  const rows = [row(30000, "2026-09-01"), row(25000, "2026-11-20"), row(21000, "2026-12-03")];
  const result = deal(rows, { price: 21000, comparePrice: null });
  assert.equal(result.referencePrice, 30000);
  assert.equal(result.percent, 30);
  assert.deepEqual(result.startedAt, d("2026-12-03"));
  assert.deepEqual(result.activeSince, d("2026-11-20"));
});

test("un cambio solo del 'antes' no corta la racha de bajadas", () => {
  const rows = [row(30000, "2026-09-01"), row(24000, "2026-11-28"), row(24000, "2026-12-01", 30000)];
  const result = deal(rows, { price: 24000, comparePrice: 30000 });
  assert.equal(result.source, "history");
  assert.equal(result.percent, 20);
  assert.deepEqual(result.startedAt, d("2026-11-28"));
});

test("si el precio volvió a subir un poco ya no es oferta", () => {
  const rows = [row(30000, "2026-09-01"), row(20000, "2026-11-20"), row(22000, "2026-12-01")];
  assert.equal(deal(rows, { price: 22000, comparePrice: null }), null);
});

// --- Con poco historial se usa lo que declara la tienda ---

test("con poco historial acepta el 'antes' de la tienda; sin fecha de inicio si ya estaba así", () => {
  const rows = [row(20000, "2026-11-27", 30000)];
  assert.deepEqual(deal(rows, { price: 20000, comparePrice: 30000 }), {
    price: 20000,
    referencePrice: 30000,
    percent: 33,
    source: "store",
    startedAt: null,
    activeSince: d("2026-11-27"),
  });
});

test("con poco historial, una rebaja que vimos empezar tiene fecha", () => {
  const rows = [row(30000, "2026-11-27"), row(20000, "2026-12-02", 30000)];
  const result = deal(rows, { price: 20000, comparePrice: 30000 });
  assert.equal(result.source, "store");
  assert.deepEqual(result.startedAt, d("2026-12-02"));
});

test("producto nuevo que llega rebajado: la oferta empieza cuando apareció", () => {
  const rows = [row(20000, "2026-12-03", 30000)];
  const result = deal(rows, { price: 20000, comparePrice: 30000 }, { createdAt: d("2026-12-03") });
  assert.deepEqual(result.startedAt, d("2026-12-03"));
});

test("sin 'antes' de la tienda y poco historial no hay oferta", () => {
  const rows = [row(30000, "2026-11-27"), row(20000, "2026-12-02")];
  assert.equal(deal(rows, { price: 20000, comparePrice: null }), null);
});

test("un 'antes' que no coincide con el historial cuenta desde la última fila, sin fecha de inicio", () => {
  const rows = [row(20000, "2026-11-27")];
  const result = deal(rows, { price: 20000, comparePrice: 30000 });
  assert.equal(result.startedAt, null);
  assert.deepEqual(result.activeSince, d("2026-11-27"));
});

// --- Límites ---

test("vence a los 60 días", () => {
  const rows = [row(30000, "2026-06-01"), row(20000, "2026-10-01")];
  assert.equal(deal(rows, { price: 20000, comparePrice: null }), null);
  const fresh = [row(30000, "2026-06-01"), row(20000, "2026-10-10")];
  assert.ok(deal(fresh, { price: 20000, comparePrice: null }));
});

test("10% justo cuenta; menos no", () => {
  assert.equal(deal([row(9000, "2026-12-01", 10000)], { price: 9000, comparePrice: 10000 }).percent, 10);
  assert.equal(deal([row(9100, "2026-12-01", 10000)], { price: 9100, comparePrice: 10000 }), null);
});

test("descarta descuentos absurdos, precios bajos y productos no disponibles", () => {
  assert.equal(deal([row(2000, "2026-12-01", 30000)], { price: 2000, comparePrice: 30000 }), null);
  assert.equal(deal([row(900, "2026-12-01", 1500)], { price: 900, comparePrice: 1500 }), null);
  const rows = [row(20000, "2026-12-01", 30000)];
  assert.equal(deal(rows, { price: 20000, comparePrice: 30000 }, { available: false }), null);
  assert.equal(deal(rows, null), null);
});

test("ignora filas futuras y no depende del orden", () => {
  const rows = [row(20000, "2026-12-02", 40000), row(9000, "2027-01-01"), row(30000, "2026-09-01")];
  assert.equal(deal(rows, { price: 20000, comparePrice: 40000 }).referencePrice, 30000);
});

// --- Utilidades ---

test("collapseSamePrice deja la primera fila de cada precio", () => {
  const rows = [row(100, "2026-11-01"), row(100, "2026-11-02", 150), row(90, "2026-11-03"), row(90, "2026-11-04")];
  assert.deepEqual(collapseSamePrice(rows), [rows[0], rows[2]]);
});

test("isSameDeal compara fechas por valor y trata null/ausente igual", () => {
  const a = { price: 1, referencePrice: 2, percent: 50, source: "store", startedAt: d("2026-12-01"), activeSince: d("2026-12-01") };
  assert.equal(isSameDeal(a, { ...a, startedAt: d("2026-12-01") }), true);
  assert.equal(isSameDeal(a, { ...a, percent: 40 }), false);
  assert.equal(isSameDeal(null, undefined), true);
  assert.equal(isSameDeal(a, null), false);
});
