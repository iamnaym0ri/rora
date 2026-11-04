import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/main/mobile/useProfilePullRefresh.js', import.meta.url), 'utf8').replace(/^import .*;\r?\n/, '').replace('export default function', 'function');
function harness({ refresh = async () => {}, enabled = true, canStart = true } = {}) {
  const classes = new Set(), styles = new Map(), handlers = new Map(), timers = new Map(), states = [];
  let effect, id = 0;
  const root = { scrollTop: 0, parentElement: null, closest: () => null,
    classList: { add: (...xs) => xs.forEach(x => classes.add(x)), remove: (...xs) => xs.forEach(x => classes.delete(x)), toggle: (x,on) => on ? classes.add(x) : classes.delete(x) },
    style: { setProperty: (k,v) => styles.set(k,v) }, addEventListener: (k,v) => handlers.set(k,v), removeEventListener: k => handlers.delete(k),
  };
  const context = vm.createContext({ useEffect: fn => { effect=fn; }, useRef: value => ({current:value}), useState: value => [value,next=>states.push(next)],
    document: {scrollingElement:{scrollTop:0}}, Date, Promise, setTimeout: fn => {timers.set(++id,fn);return id;}, clearTimeout: key => timers.delete(key) });
  vm.runInContext(source+';globalThis.hook = useProfilePullRefresh;',context);
  context.hook({current:root},{refresh,enabled,canStart,scope:1});
  const dispose = effect();
  const fire = (name,x=0,y=0,extra={}) => handlers.get(name)?.({touches:[{clientX:x,clientY:y}],target:root,cancelable:true,preventDefault(){},stopPropagation(){},...extra});
  const pull = () => {fire('touchstart');fire('touchmove',0,160);fire('touchend');};
  const flush = async () => { for(let n=0;n<8;n++) await Promise.resolve(); for(const [key,fn] of [...timers]) {timers.delete(key);fn();} };
  return {root,classes,styles,handlers,timers,states,dispose,fire,pull,flush,timerCount:()=>id};
}
test('trigger dispatches once and holds until the refresh promise settles', async () => {
 let resolve,calls=0;const h=harness({refresh:()=>{calls++;return new Promise(r=>{resolve=r;});}});
 h.pull();await h.flush();assert.equal(calls,1);assert.equal(h.states.at(-1),'refreshing');assert.equal(h.styles.get('--profile-pull'),'52px');
 h.pull();await h.flush();assert.equal(calls,1);
 resolve();await h.flush();await h.flush();assert.equal(h.states.at(-1),'idle');assert.equal(h.styles.get('--profile-pull'),'0px');h.dispose();
});
test('failure settles and a new gesture can retry',async()=>{
 let calls=0;const h=harness({refresh:()=>{calls++;throw Error('offline');}});h.pull();await h.flush();await h.flush();assert.equal(h.states.at(-1),'failed');h.pull();await h.flush();assert.equal(calls,2);h.dispose();
});
test('unmount after release but before microtask never dispatches a stale refresh',async()=>{
 let calls=0;const h=harness({refresh:()=>calls++});h.pull();h.dispose();await h.flush();assert.equal(calls,0);assert.equal(h.timers.size,0);assert.equal(h.handlers.size,0);
});
test('settlement after unmount cannot schedule old-scope timers or update state',async()=>{
 let resolve;const h=harness({refresh:()=>new Promise(r=>{resolve=r;})});h.pull();await h.flush();h.dispose();const before=h.states.length, timersBefore=h.timerCount();resolve();await h.flush();assert.equal(h.timerCount(),timersBefore);assert.equal(h.timers.size,0);assert.equal(h.states.length,before);assert.equal(h.classes.size,0);
});
test('short, horizontal, upward, cancelled and multi-touch gestures never refresh',async()=>{
 let calls=0;const h=harness({refresh:()=>calls++});
 for(const [x,y] of [[0,80],[100,20],[0,-30]]) {h.fire('touchstart');h.fire('touchmove',x,y);h.fire('touchend');}
 h.fire('touchstart');h.fire('touchmove',0,170);h.fire('touchcancel');h.fire('touchend');
 h.fire('touchstart');h.fire('touchmove',0,170,{touches:[{},{}]});h.fire('touchend');await h.flush();assert.equal(calls,0);h.dispose();
});
test('existing scroll, controls and blocked start do not steal gestures',async()=>{
 let calls=0;const h=harness({refresh:()=>calls++});h.root.scrollTop=40;h.pull();h.root.scrollTop=0;
 h.fire('touchstart',0,0,{target:{closest:()=>true}});h.fire('touchmove',0,160);h.fire('touchend');await h.flush();assert.equal(calls,0);h.dispose();
 const blocked=harness({canStart:false,refresh:()=>calls++});blocked.pull();await blocked.flush();assert.equal(calls,0);blocked.dispose();
});
test('disabled pull installs no handlers',()=>{const h=harness({enabled:false});assert.equal(h.handlers.size,0);});
