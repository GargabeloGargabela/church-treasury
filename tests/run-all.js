// Runs every suite and prints one combined report. Exit code 1 only on real FAILs (known issues don't break the build).
const suites = [
  require('./unit.test.js'),
  require('./ui.local.test.js'),
  require('./ui.firebase.test.js'),
  require('./branding.test.js'),
  require('./static.test.js')
];
(async () => {
  const tot = { passed: 0, failed: 0, knownOpen: 0, nowFixed: 0, total: 0 };
  for (const s of suites) { const r = await s.run(); for (const k in tot) tot[k] += r[k] || 0; }
  console.log('='.repeat(60));
  console.log(`TOTAL: ${tot.passed} passed, ${tot.failed} failed, ${tot.knownOpen} known app issues (documented, non-blocking)${tot.nowFixed ? ', ' + tot.nowFixed + ' now fixed' : ''} — ${tot.total} tests`);
  console.log('='.repeat(60));
  process.exit(tot.failed ? 1 : 0);
})();
