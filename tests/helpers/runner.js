// Tiny zero-dependency async test runner shared by all suites.
// test(name, fn)  -> must pass
// known(name, fn) -> documents a REAL current bug: expected to fail. Reported separately and
//                    never breaks the build; if it starts passing the runner says "now fixed".
function createSuite(title) {
  const tests = [];
  const api = {
    test(name, fn) { tests.push({ name, fn, known: false }); },
    known(name, fn) { tests.push({ name, fn, known: true }); },
    async run() {
      let passed = 0, failed = 0, knownOpen = 0, nowFixed = 0;
      console.log(`\n=== ${title} ===\n`);
      for (const t of tests) {
        let err = null;
        try { await t.fn(); } catch (e) { err = e; }
        if (!t.known) {
          if (!err) { passed++; console.log(`✅ PASS: ${t.name}`); }
          else { failed++; console.error(`❌ FAIL: ${t.name}\n   -> ${err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n      ') : err}`); }
        } else if (err) {
          knownOpen++; console.log(`🐞 KNOWN ISSUE (open): ${t.name}\n   -> ${String(err.message).split('\n')[0]}`);
        } else {
          nowFixed++; console.log(`🎉 KNOWN ISSUE NOW FIXED — promote to a normal test: ${t.name}`);
        }
      }
      console.log(`\nSummary [${title}]: ${passed} passed, ${failed} failed, ${knownOpen} known issues open${nowFixed ? `, ${nowFixed} now fixed` : ''} (Total: ${tests.length})\n`);
      return { passed, failed, knownOpen, nowFixed, total: tests.length };
    }
  };
  return api;
}
module.exports = { createSuite };
