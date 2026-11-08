import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceFunction } from '../../../tests/contracts/cpSourceHarness.mjs';

function render(native,door) {
  const element=(type,props,...children)=>({type,props,children});
  return sourceFunction('main/components/MainFrontDoor.jsx','MainFrontDoor',{
    React:{createElement:element,Fragment:'fragment'}, Navigate:'navigate', LoadingState:'loading',
    useAuth:()=>({user:{id:999,username:'fixture'}}), useSyncExternalStore:()=>({userId:999,loaded:true,data:{}}),
    useState:()=>[false,()=>{}], useEffect:()=>{}, isNativeTrial:()=>native,
    subscribeTutorial(){},getTutorialState(){},wasAnsweredOnThisDevice:()=>false,resolveFrontDoor:()=>door,
    MAIN_HOME_PATH:'/main/verses',
  })();
}
test('ordinary installed cold open always lands at Feed while the start screen covers the redirect',()=>{
  for(const door of [null,'hub','profile']) {
    const tree=render(true,door);
    assert.equal(tree.children[0].type,'loading');
    assert.deepEqual(tree.children[1].props,{to:'/main/feed',replace:true});
  }
});
test('website tutorial and returning-profile destinations keep their existing behavior',()=>{
  assert.equal(render(false,null).type,'loading');
  assert.equal(render(false,'hub').props.to,'/main/verses');
  assert.equal(render(false,'profile').props.to,'/profile/fixture');
});
