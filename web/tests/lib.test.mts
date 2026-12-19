// Regression tests for the pure front-end logic. Run with `npm test` (Node's built-in test runner).
import assert from "node:assert/strict";
import { test } from "node:test";
import { normaliseHeader, parseCsv } from "../src/lib/csvPreview.ts";
import { DEMO_MODULI, REGISTER_SIZE, coprimeBases, evaluateBase, findPeriod, modularSequence, periodFromPeak, qftDistribution } from "../src/lib/shor.ts";

const rows = (text: string) => parseCsv(text, ",").map((r) => [r.line, r.cells]);

test("CSV line numbers match Python's csv.reader line_num (record's last line)", () => {
  assert.deepEqual(rows('h1,h2\n"a\nb",x\nc,d'), [[1, ["h1", "h2"]], [3, ["a\nb", "x"]], [4, ["c", "d"]]]);
  assert.deepEqual(rows('h1,h2\r"a\rb",x\rc,d'), [[1, ["h1", "h2"]], [3, ["a\rb", "x"]], [4, ["c", "d"]]]);
  assert.deepEqual(rows("a,b\r\n\r\nc,d\r\n"), [[1, ["a", "b"]], [3, ["c", "d"]]]);
});

test("a quote in the middle of a field is literal and does not swallow the file", () => {
  assert.deepEqual(rows('h1,h2\n5" disk,x\nc,d'), [[1, ["h1", "h2"]], [2, ['5" disk', "x"]], [3, ["c", "d"]]]);
  assert.deepEqual(rows('a\n"q""uote",z'), [[1, ["a"]], [2, ['q"uote', "z"]]]);
});

test("header aliases match the backend parser", () => {
  assert.equal(normaliseHeader(" Owner "), "owner_team");
  assert.equal(normaliseHeader("Sensitivity"), "data_sensitivity");
  assert.equal(normaliseHeader("Migration-Estimate Years"), "migration_estimate_years");
  assert.equal(normaliseHeader("app_name"), "app_name");
});

test("Shor: the default (strongest) peak recovers the true period for every demo input", () => {
  for (const n of DEMO_MODULI) {
    for (const a of coprimeBases(n)) {
      const r = findPeriod(a, n);
      const dist = qftDistribution(modularSequence(a, n), 1);
      let best = 1;
      for (let k = 1; k < dist.length; k++) if ((dist[k] ?? 0) > (dist[best] ?? 0)) best = k;
      assert.equal(periodFromPeak(best, REGISTER_SIZE, a, n), r, `N=${n} a=${a}`);
      const q = evaluateBase(a, n, r);
      if (q.ok) assert.equal(q.factors[0] * q.factors[1], n);
    }
  }
});

test("Shor: QFT output is a probability distribution", () => {
  const total = qftDistribution(modularSequence(7, 15), 1).reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(total - 1) < 1e-9);
});
