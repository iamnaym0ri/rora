import { vi } from "vitest";
vi.useFakeTimers({ now: new Date(process.env.FAKE_NOW || "2027-01-15T00:00:00Z"), toFake: ["Date"], shouldAdvanceTime: true });
