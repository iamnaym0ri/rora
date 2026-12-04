// Offsets the process clock so "now" is just after 00:00 UTC on 1 Jan 2027 (proof that the year does not reach the frozen bytes).
const RealDate = Date;
const offset = RealDate.parse('2027-01-01T00:05:00Z') - RealDate.now();
globalThis.Date = class extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + offset); }
  static now() { return RealDate.now() + offset; }
};
