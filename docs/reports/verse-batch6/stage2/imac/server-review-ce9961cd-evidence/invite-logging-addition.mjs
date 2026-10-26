
vi.mock("../shared/logger.js", async (original) => {
  const {createLogger}=await original();
  return {logger:createLogger({pretty:false,destination:{write(line){mocks.logs.push(line);}}})};
});
test("IMAC invite lookup failure must not log the URL credential", async () => {
  mocks.logs=[];
  mocks.failures["verse_invites:select"]={code:"57014",message:"fixture timeout"};
  const synthetic="imac-fixture-invite-not-a-real-credential";
  app.get("/review-invite/:token",verseService.resolveVerseInvite);
  const response=await request(app).get(`/review-invite/${synthetic}`);
  expect(response.status).toBe(500);
  expect(mocks.logs.length).toBeGreaterThan(0);
  // Do not print the captured lines or the credential even on a failure.
  expect(mocks.logs.some(line=>line.includes(synthetic))).toBe(false);
});
