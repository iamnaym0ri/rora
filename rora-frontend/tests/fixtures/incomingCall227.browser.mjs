import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { chromium } from 'playwright';
import { sourceFunction } from '../contracts/cpSourceHarness.mjs';

// Actual island JSX and CSS, with polling/hooks inert and no network/capture.
const sample={name:'@'+ 'longname'.repeat(20),sessionId:'901',threadId:'991',video:true};
function markup() {
  const values=[null,sample,false,0,false];
  const Component=sourceFunction('main/messages/notifications/IncomingCallIsland.jsx','IncomingCallIsland',{
    React, useAuth:()=>({user:{id:999},accountState:{status:'active'}}), useCall:()=>({}),
    useLocation:()=>({pathname:'/main/feed'}),useNavigate:()=>()=>{},
    useState:()=>[values.shift(),()=>{}],useRef:value=>({current:value}),useEffect:()=>{},
    createIncomingRing:()=>({}),createPortal:child=>child,document:{body:{}},
    ProtectedImage:()=>React.createElement('span',{className:'incoming-call-island-avatar'}),
    Phone:()=>React.createElement('svg'),DEFAULT_PFP_URL:'',key:value=>String(value||''),
    LEAVE_MS:260,
  });
  return renderToStaticMarkup(React.createElement(Component));
}
const css=readFileSync(new URL('../../src/main/messages/notifications/incoming-call-island.css',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true});
const page=await browser.newPage();
let externalRequests=0;
await page.route('**/*',route=>{externalRequests++;return route.abort();});
const cases=[];
try {
  for(const width of [280,320,360,390,768,1280]) for(const rootSize of [16,32]) {
    await page.setViewportSize({width,height:850});
    await page.setContent(`<style>html{font-size:${rootSize}px} ${css} *{animation:none!important;transition:none!important}</style>${markup()}`);
    const result=await page.evaluate(()=>{
      const phrase=document.querySelector('.incoming-call-island-phrase'),dots=document.querySelector('.incoming-call-island-dots');
      const box=document.querySelector('.incoming-call-island-copy').getBoundingClientRect();
      const range=document.createRange();range.selectNodeContents(phrase.firstChild);
      const words=range.getBoundingClientRect(),d=dots.getBoundingClientRect();
      return {text:phrase.firstChild.textContent,wordsFit:words.left>=box.left-.5&&words.right<=box.right+.5,
        dotsFit:d.left>=words.right-.5&&d.right<=box.right+.5,
        copyOverflow:getComputedStyle(phrase.parentElement).textOverflow,
        phraseOverflow:getComputedStyle(phrase).textOverflow,dotCount:dots.children.length};
    });
    assert.equal(result.text,'is video calling');assert.equal(result.wordsFit,true,JSON.stringify({width,rootSize,result}));
    assert.equal(result.dotsFit,true,JSON.stringify({width,rootSize,result}));assert.equal(result.dotCount,3);
    assert.notEqual(result.copyOverflow,'ellipsis');assert.notEqual(result.phraseOverflow,'ellipsis');
    cases.push({width,rootSize,...result});
  }
  assert.equal(externalRequests,0);
  const dir=resolve('../docs/reports/platform-sweep-2026-10/android/evidence/release227-client');mkdirSync(dir,{recursive:true});
  writeFileSync(resolve(dir,'incoming-island-browser.json'),JSON.stringify({proof:'Chromium fixture; actual JSX/CSS; no device proof',externalRequests,cases},null,2)+'\n');
  process.stdout.write(`${cases.length} incoming-island geometry checks passed; ${externalRequests} external requests\n`);
} finally { await browser.close(); }
