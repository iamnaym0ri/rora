import { describe, expect, it } from "vitest";
import pino from "pino";
import { Writable } from "node:stream";
import { minimizeLogFields, serializeError, serializeRequest, serializeResponse } from "../shared/logPrivacy.js";

describe("log privacy at the sink boundary", () => {
  it("keeps method/status/correlation while excluding request secrets and content", () => {
    let output = "";
    const sink = new Writable({ write(chunk, encoding, done) { output += chunk.toString(); done(); } });
    const log = pino({
      serializers: { req: serializeRequest, res: serializeResponse, err: serializeError },
      hooks: { logMethod(args, method) { args[0] = minimizeLogFields(args[0]); return method.apply(this, args); } },
    }, sink);
    // PS-MON-API-034: the message is now kept, scrubbed: its private parts (a quoted literal, a token) never reach the sink.
    const error = Object.assign(new Error('insert failed: "private-message-SENTINEL" token=token-SENTINEL'), {
      code: "ETIMEDOUT", config: { headers: { Authorization: "Bearer-token-SENTINEL" } },
      cause: { password: "password-SENTINEL" },
    });
    log.error({
      requestId: "synthetic-request", req: { method: "POST", url: "/reset/token-SENTINEL?code=query-SENTINEL", route: { path: "/reset/:token" }, headers: { cookie: "session-SENTINEL" }, body: { text: "body-SENTINEL" } },
      res: { statusCode: 503, headers: { "set-cookie": "cookie-SENTINEL" } }, err: error,
      nested: { deeper: { signupToken: "signup-SENTINEL", verificationCode: "code-SENTINEL", prompt: "prompt-SENTINEL" }, attempts: 2 },
    }, "Request failed");
    expect(output).not.toContain("SENTINEL");
    const row = JSON.parse(output);
    expect(row.req).toEqual({ method: "POST", route: "/reset/:token" });
    expect(row.res.statusCode).toBe(503);
    expect(row.requestId).toBe("synthetic-request");
    expect(row.err.code).toBe("ETIMEDOUT");
    expect(row.err.message).toBe('insert failed: "[value omitted]" [credential omitted]');
    expect(row.nested.attempts).toBe(2);
  });
});

it('omits birthdays and eligibility details at every structured log depth', () => {
 const output = minimizeLogFields({birth_date:'2000-02-29',birthDate:'2000-02-29',nested:{dateOfBirth:'2000-02-29',birth_hash:'private-hash',eligibility_review_reason:'private-reason',status:'held'}});
 expect(output).toEqual({nested:{status:'held'}});
});

it('production logger transport removes aliases, nested credentials, child bindings and URL/query text',async()=>{
 const {createLogger}=await import('../shared/logger.js');let output='';const sink=new Writable({write(chunk,_encoding,done){output+=chunk.toString();done();}});
 const log=createLogger({destination:sink,pretty:false}).child({Session_ID:'SESSION_SENTINEL',requestId:'fixture-trace'});
 log.info({sessionID:'SESSION_SENTINEL',nested:{sid:'SID_SENTINEL',OAuth_State:'STATE_SENTINEL',authorizationCode:'CODE_SENTINEL',accessToken:'TOKEN_SENTINEL',requestURL:'https://fixture.test/CREDENTIAL_SENTINEL?code=QUERY_SENTINEL'},state:'running',attempts:2,err:Object.assign(Error('fetch failed for "ERROR_SENTINEL"'),{code:'ETIMEDOUT',cause:{sessionId:'CAUSE_SENTINEL'}})},'fetch https://fixture.test/PATH_SENTINEL?code=CODE_SENTINEL session_id=TEXT_SENTINEL');
 expect(output).not.toContain('SENTINEL');const row=JSON.parse(output);expect(row.requestId).toBe('fixture-trace');expect(row.state).toBe('running');expect(row.attempts).toBe(2);expect(row.err.code).toBe('ETIMEDOUT');
});
