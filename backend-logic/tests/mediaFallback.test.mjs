import {expect,test} from 'vitest';
import {installMediaFallback} from '../../rora-frontend/src/utils/mediaFallback.js';
import {verseHeroStyle,NEUTRAL_HERO} from '../../rora-frontend/src/main/utils/verseHeroStyle.js';
test('failed managed images get a local fallback without requesting a raw origin',()=>{
 let handler;const doc={location:{origin:'https://app.test',href:'https://app.test/main'},addEventListener:(_n,h)=>handler=h,removeEventListener:()=>{handler=null;}};
 const stop=installMediaFallback({document:doc,backendUrl:'https://api.test'});
 const img={tagName:'IMG',src:'https://api.test/media/v1/o/opaque.jpg',alt:'',removeAttribute:n=>{expect(n).toBe('srcset');}};
 handler({target:img});expect(img.src).toBe('/media-unavailable.svg');expect(img.alt).toBe('Image unavailable');
 handler({target:img});expect(img.src).toBe('/media-unavailable.svg');stop();expect(handler).toBe(null);
});
test('external providers, scripts and unrelated images are untouched',()=>{
 let handler;installMediaFallback({document:{location:{origin:'https://app.test',href:'https://app.test/'},addEventListener:(_n,h)=>handler=h},backendUrl:'https://api.test'});
 for(const [tagName,src] of [['IMG','https://provider.test/media/owned/one'],['SCRIPT','https://api.test/media/owned/one'],['IMG','https://api.test/other.png']]){
  const node={tagName,src};handler({target:node});expect(node.src).toBe(src);
 }
});
test('Verse hero keeps its neutral bed when its image is unavailable',()=>{
 expect(verseHeroStyle({heroImageUrl:'https://api.test/media/owned/denied'}).backgroundImage).toContain(NEUTRAL_HERO);
 expect(verseHeroStyle({})).toEqual({background:NEUTRAL_HERO});
});
