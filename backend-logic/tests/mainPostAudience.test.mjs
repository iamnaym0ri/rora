import { expect, test, vi } from 'vitest';
vi.mock('../shared/db.js', () => ({ supabase: {} }));
import { canReadMainPost, mainPostAudience, persistedMainVisibility, restrictMainPostQuery } from '../roraArch/contracts/mainPostAudience.js';
const post = visibility => ({ id: 10, user_id: 1, verse_type: null, visibility });
test('persisted audience matrix includes legacy null, rejects unknowns and preserves owner access', () => {
  for (const visibility of ['public', null]) expect(canReadMainPost(post(visibility))).toBe(true);
  for (const visibility of ['private', 'followers', 'friends', 'verse_only', 'PUBLIC', '', 'invented']) {
    expect(canReadMainPost(post(visibility), {viewerId:3})).toBe(false);
    expect(canReadMainPost(post(visibility), {viewerId:1})).toBe(true);
  }
  expect(canReadMainPost(post('followers'), {viewerId:2,friendAuthorIds:new Set([1])})).toBe(true);
  expect(canReadMainPost({...post('public'),verse_type:'reader'}, {viewerId:1})).toBe(false);
  expect(persistedMainVisibility('friends')).toBe('followers');
});
test('only mutually accepted relations count; invalid viewers never query', async () => {
  const database={from:vi.fn(()=>({select:()=>({eq:column=>Promise.resolve({data:column==='friend_id'?[{user_id:1},{user_id:4}]:[{friend_id:1},{friend_id:5}]})})}))};
  expect(await mainPostAudience('invalid',database)).toEqual({viewerId:null,friendAuthorIds:new Set()});
  expect(database.from).not.toHaveBeenCalled();
  expect(await mainPostAudience(2,database)).toEqual({viewerId:2,friendAuthorIds:new Set([1])});
});
test('relationship lookup failure fails closed instead of treating a cached flag as authority', async () => {
  const error=new Error('synthetic relationship unavailable');
  const database={from:()=>({select:()=>({eq:async()=>({error})})})};
  await expect(mainPostAudience(2,database)).rejects.toThrow(error);
});
test('query policy handles Main rows while preserving the existing Verse query branch', () => {
  const query={is:vi.fn(function(){return this;}),or:vi.fn(function(){return this;})};
  restrictMainPostQuery(query,{viewerId:2,friendAuthorIds:new Set([1])});
  expect(query.is).toHaveBeenCalledWith('verse_type',null);
  expect(query.or).toHaveBeenCalledWith('visibility.eq.public,visibility.is.null,user_id.eq.2,and(visibility.in.(friends,followers),user_id.in.(1))');
  query.or.mockClear();restrictMainPostQuery(query,{viewerId:null,friendAuthorIds:new Set()},{includeVerse:true});
  expect(query.or).toHaveBeenCalledWith('verse_type.not.is.null,and(verse_type.is.null,or(visibility.eq.public,visibility.is.null))');
});

test('historical Main shares remain source-bound even when their old contentType was nonstandard', async () => {
  vi.doMock('../moderationArch/moderationHooks.js', () => ({filterPosts: async rows => rows}));
  const { sharedPostId } = await import('../roraArch/services/mainPostAccess.js');
  expect(sharedPostId({meta:{sharedContent:{source:'main',contentType:'old-custom-type',contentId:'10'}}})).toBe(10);
  expect(sharedPostId({meta:{sharedContent:{source:'main',contentType:'old-custom-type',contentId:'invalid'}}})).toBe(-1);
  expect(sharedPostId({meta:{sharedContent:{contentType:'tracker',contentId:'10'}}})).toBe(null);
});
