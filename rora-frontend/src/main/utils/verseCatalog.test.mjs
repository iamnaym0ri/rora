import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogQuery, catalogPage, mergeCatalogRows, buildDiscoverShelves, catalogCanSelfJoin } from './verseCatalog.js';
const shelves = [{key:'predefined',title:'Predefined'},{key:'public',title:'Public'},{key:'invite_only',title:'Invite-only'},
 {key:'recipe:reader',title:'Reader Recipe Verses'},{key:'first_generation',title:'First generation'}];
const row = (id, extra = {}) => ({verse_id:id,name:'Duplicate',slug:`verse-${id}`,catalog_section:'public',join_mode:'public',library_shelves:['public'],...extra});
test('catalog pages preserve authoritative shelves, progress, exact IDs and fail closed on incomplete contracts', () => {
 const response = {catalogVersion:1,offset:0,total:2,nextOffset:2,verses:[row(1),row(2)],libraryShelves:shelves};
 assert.equal(catalogPage(response,0).shelves,shelves);
 assert.equal(catalogPage({...response,verses:[]},0).nextOffset,2);
 for (const patch of [{libraryShelves:null},{verses:[row(1,{library_shelves:null})]},{offset:1},{nextOffset:0},{catalogVersion:0}]) assert.throws(()=>catalogPage({...response,...patch},0));
 assert.deepEqual(mergeCatalogRows([row(1),row(2)],[row(2,{name:'Updated'})]).map(r=>r.name),['Duplicate','Updated']);
});
test('shelf membership and order come only from server; visibility/recipe guesses never add entries', () => {
 const rows=[row(1,{name:'Zed',library_shelves:['public','recipe:reader']}),row(2,{name:'Alpha',library_shelves:['public','recipe:reader']}),
 row(3,{recipe_key:'reader',library_shelves:['first_generation']}),row(4,{recipe_key:'reader',library_shelves:['predefined']})];
 const result=buildDiscoverShelves(rows,shelves);
 assert.deepEqual(result.map(s=>s.label),['Predefined','Public','Reader Recipe Verses','First generation']);
 assert.deepEqual(result.find(s=>s.key==='recipe:reader').rows.map(r=>r.verse_id),[2,1]);
 assert.deepEqual(buildDiscoverShelves(rows),[]);
 assert.deepEqual(buildDiscoverShelves([],shelves),[]);
 assert.deepEqual(buildDiscoverShelves([row(1,{library_shelves:[]})],shelves),[]);
});
test('admission remains separate from shelving; search filters keep existing contract', () => {
 assert.deepEqual(catalogQuery(' Quiet ','recipe:reader'),{q:'Quiet',recipe_key:'reader'});
 assert.deepEqual(catalogQuery('','section:first_generation'),{section:'first_generation'});
 assert.equal(catalogCanSelfJoin(row(1,{join_mode:'invite_only',library_shelves:['public']})),false);
 assert.equal(catalogCanSelfJoin({visibility:'public'}),false);
});
