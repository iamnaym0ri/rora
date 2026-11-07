const fs = require('node:fs');
const path = require('node:path');
module.exports = class {
  onBegin(_config, suite) {
    fs.mkdirSync('test-results', { recursive: true });
    this.results = fs.existsSync('test-results/sweep226-completed.ndjson')
      ? fs.readFileSync('test-results/sweep226-completed.ndjson', 'utf8').trim().split('\n').filter(Boolean).map(line => JSON.parse(line))
      : [];
    this.carried = this.results.length;
    this.count = suite.allTests().length + this.carried;
    fs.writeFileSync('test-results/sweep226-executed.ndjson', this.results.map(row => `${JSON.stringify(row)}\n`).join(''));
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
    fs.appendFileSync('test-results/sweep226-executed.ndjson', `${JSON.stringify(row)}\n`);
  }
  onEnd(result) {
    const counts = {};
    for (const row of this.results) counts[row.status] = (counts[row.status] || 0) + 1;
    fs.writeFileSync('test-results/sweep226-summary.json', JSON.stringify({
      status: this.results.some(row => row.status !== row.expectedStatus) ? 'failed' : result.status,
      collected: this.count, recorded: this.results.length, carriedExecuted: this.carried, counts,
      failures: this.results.filter(row => row.status !== row.expectedStatus),
    }, null, 2));
  }
};
