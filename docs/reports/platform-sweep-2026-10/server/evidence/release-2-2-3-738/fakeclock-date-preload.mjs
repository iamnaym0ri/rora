const RealDate = Date;
const offset = new RealDate(process.env.FAKE_NOW).getTime() - RealDate.now();
class FakeDate extends RealDate {
  constructor(...args) { if (args.length === 0) super(RealDate.now() + offset); else super(...args); }
  static now() { return RealDate.now() + offset; }
}
globalThis.Date = FakeDate;
