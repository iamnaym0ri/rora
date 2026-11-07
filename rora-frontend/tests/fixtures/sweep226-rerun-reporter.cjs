const fs = require('node:fs');
const path = require('node:path');
module.exports = class {
  onBegin(_config, suite) {
    this.phase = process.env.SWEEP226_RECONCILE_PHASE
      || (process.env.SWEEP226_BASELINE === '1' ? 'baseline-rerun' : 'candidate-rerun');
    this.results = [];
    this.count = suite.allTests().length;
    this.output = `test-results/${this.phase}.ndjson`;
    fs.writeFileSync(this.output, '');
  }
  onTestEnd(test, result) {
    const row = {
      file: path.relative(process.cwd(), test.location.file).replaceAll('\\', '/'),
      line: test.location.line, title: test.titlePath().slice(1).join(' > '),
      status: result.status, expectedStatus: test.expectedStatus,
      durationMs: result.duration,
      errors: result.errors.map(error => (error.message || '').replace(/\u001b\[[0-9;]*m/g, '').slice(0, 5000)),
    };
    this.results.push(row);
    fs.appendFileSync(this.output, `${JSON.stringify(row)}\n`);
  }
  onEnd(result) {
    const counts = {};
    for (const row of this.results) counts[row.status] = (counts[row.status] || 0) + 1;
    fs.writeFileSync(`test-results/${this.phase}.json`, JSON.stringify({
      status: result.status, collected: this.count, recorded: this.results.length,
      counts, failures: this.results.filter(row => row.status !== row.expectedStatus),
    }, null, 2));
  }
};
