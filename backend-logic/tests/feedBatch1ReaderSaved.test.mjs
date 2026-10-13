import { beforeEach, expect, test, vi } from "vitest";

const h = vi.hoisted(() => ({ rows: [], posts: new Map(), denied: false, error: null, reads: [], nativeCalls: [] }));
vi.mock("../shared/db.js", () => ({ supabase: {
  from(table) {
    const filters = {}; let ids = null, single = false, remove = false;
    const q = { select() { return q; }, eq(k,v) { filters[k]=v; return q; },
      in(k,v) { ids={k,v}; return q; }, order() { return q; }, range() { return q; }, lt() { return q; },
      maybeSingle() { single=true;return q; }, delete() { remove=true;return q; },
      then(resolve, reject) {
        h.reads.push({ table, filters });
        const rows=h.rows.filter(row => Object.entries(filters).every(([k,v]) => row[k] === v)
          && (!ids || ids.v.map(String).includes(String(row[ids.k]))));
        const error=remove ? h.deleteError : h.error;
        if(remove&&!error) h.rows=h.rows.filter(row=>!rows.includes(row));
        return Promise.resolve({ data: single ? rows[0] || null : rows, error }).then(resolve,reject);
      },
    }; return q;
  },
} }));
vi.mock("../shared/logger.js", () => ({ logger: { error() {}, warn() {} } }));
vi.mock("../roraArch/services/mainPostAccess.js", async importOriginal => ({
  ...await importOriginal(), visiblePostReferences: async () => h.posts,
  accessiblePostReference: async id => h.posts.get(String(id)),
}));
vi.mock("../verseArch/recipes/readerRuntimeService.js", () => {
  class ReaderRuntimeError extends Error { constructor() { super("Reader not found"); this.httpStatus=404; } }
  return { ReaderRuntimeError, resolveReaderRuntimeAuthority: async ({verseId,userId}) => {
    h.nativeCalls.push({verseId,userId}); if (h.denied) throw new ReaderRuntimeError();
    return { userId,verseId,membership:{subaccount_id:18},verse:{verse_id:verseId,slug:`archive-${verseId}`,is_predefined:false,
      template_key:"aesthetic_club",owner_user_id:7,compiled_payload:{manifest:{recipe:{key:"reader"},archetype:{key:"editorial_journal"},runtime:{defaultSurface:"feed"}}}} };
  } };
});
vi.mock("../verseArch/shared/verseContentSubstrate.js", () => ({
  filterSelfVersePostsByVisibility: async ({posts}) => posts.filter(p => !p.metadata?.reader?.archivedAt),
}));
vi.mock("../verseArch/recipes/recipePublicationRead.js", () => ({ filterRecipePublicationRows: async rows => rows.filter(r => !r.hidden) }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ filterPosts: async rows => rows }));

import { feedSavedIdentity } from "../roraArch/contracts/feedSavedIdentity.js";
import { checkSavedBatch, getSavedContent, getSavedContentForProfile, toggleSave } from "../roraArch/services/savedContentService.js";
import { savedPostId } from "../roraArch/services/mainPostAccess.js";
import { getSavedDestination, packetFromSaved } from "../../rora-frontend/src/main/profileLibrary/savedContentPresentation.js";

beforeEach(() => {
  h.rows=[{id:1,user_id:8,content_id:"100",content_type:"reader_work",source_verse_key:"verse:41",
    title_snapshot:"Stale title",media_snapshot:null,nav_target:{kind:"reader_work",verseId:41,workId:"100"},saved_at:"2026-10-12T00:00:00Z"}];
  h.posts=new Map([["100",{id:100,user_id:7,verse_id:"41",verse_type:"self_verse",post_type:"verse_post",verse_subaccount_id:17,
    visibility:"public",metadata:{reader:{kind:"work",title:"Current work",discussionEnabled:true}}}]]);
  h.denied=false;h.error=null;h.deleteError=null;h.reads=[];h.nativeCalls=[];
});
const verse = { is_predefined:false,compiled_payload:{manifest:{recipe:{key:"reader"}}} };
test("Feed uses the native Reader bookmark key while retaining non-Reader identity", () => {
  const post=h.posts.get("100");
  expect(feedSavedIdentity(post,verse)).toEqual({contentId:"100",contentType:"reader_work",sourceVerseKey:"verse:41"});
  expect(feedSavedIdentity(post,{...verse,is_predefined:true})).toEqual({contentId:"100",contentType:"self_verse_post"});
  expect(feedSavedIdentity({...post,metadata:{}},verse).contentType).toBe("self_verse_post");
  expect(savedPostId(h.rows[0])).toBe(100);
});
test("saved state is isolated by account and exact source Verse, and does not accept the old generic duplicate", async () => {
  const identity=feedSavedIdentity(h.posts.get("100"),verse);
  expect(await checkSavedBatch(8,[identity])).toEqual(new Set(["100:reader_work"]));
  expect(await checkSavedBatch(9,[identity])).toEqual(new Set());
  expect(await checkSavedBatch(8,[{...identity,sourceVerseKey:"verse:42"}])).toEqual(new Set());
  h.rows[0].content_type="self_verse_post";
  expect(await checkSavedBatch(8,[identity])).toEqual(new Set());
});
test("failed saved lookup is an error instead of falsely rendering Unsaved", async () => {
  h.error={code:"08006"};
  await expect(checkSavedBatch(8,[feedSavedIdentity(h.posts.get("100"),verse)])).rejects.toMatchObject({code:"08006"});
});
async function list() {
  const res={status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await getSavedContent({session:{user:{id:8}},query:{}},res); return res;
}
test("Main Saved projects a native null-media row and existing client opens the exact Reader work", async () => {
  const before=structuredClone(h.rows);
  const response=await list();
  const item=response.body.items[0];
  expect(item).toMatchObject({contentType:"reader_work",titleSnapshot:"Current work",mediaSnapshot:null,
    navTarget:{kind:"reader_work",verseId:41,workId:"100",params:{recipeKey:"reader",verseId:41,postId:100}}});
  expect(getSavedDestination(item,packetFromSaved(item))).toBe("/verse/archive-41/feed?work=100");
  expect(h.rows).toEqual(before); // Projection never rewrites legitimate saved records.
});
test.each(["removed-membership","deleted-work","archived-work","hidden-work","wrong-source-verse"])("%s cannot expose a stale native saved title or route", async reason => {
  if(reason==="removed-membership") h.denied=true;
  if(reason==="deleted-work") h.posts.clear();
  if(reason==="archived-work") h.posts.get("100").metadata.reader.archivedAt="2026-10-12T00:00:00Z";
  if(reason==="hidden-work") h.posts.get("100").hidden=true;
  if(reason==="wrong-source-verse") h.rows[0].source_verse_key="verse:42";
  expect((await list()).body.items).toEqual([]);
});
test("profile Saved rechecks Reader access for its actual viewer", async () => {
  h.denied=true;
  expect((await getSavedContentForProfile(8,{viewerUserId:9})).items).toEqual([]);
  expect(h.nativeCalls).toContainEqual({verseId:41,userId:9});
});
test("generic toggle cannot mint a forged native Reader save", async () => {
  h.rows=[];
  const res={status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await toggleSave({session:{user:{id:8}},body:{contentId:"100",contentType:"reader_work"}},res);
  expect(res.code).toBe(409);expect(res.body.code).toBe("native_save_required");expect(h.rows).toEqual([]);
});
test("Main Saved can remove its existing native bookmark without affecting another account", async () => {
  h.rows.push({...h.rows[0],id:2,user_id:9});
  const res={status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await toggleSave({session:{user:{id:8}},body:{contentId:"100",contentType:"reader_work"}},res);
  expect(res.body).toEqual({saved:false});expect(h.rows.map(r=>r.user_id)).toEqual([9]);
});
test.each(["lookup","delete"])("a failed saved %s cannot return an unsaved success", async step => {
  if(step==="lookup") h.error={code:"08006"}; else h.deleteError={code:"08006"};
  const res={status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
  await toggleSave({session:{user:{id:8}},body:{contentId:"100",contentType:"reader_work"}},res);
  expect(res.code).toBe(500);expect(res.body.saved).toBeUndefined();expect(h.rows).toHaveLength(1);
});
