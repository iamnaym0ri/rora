from flow import *

scenario('variant=not-applied')
tap(selector('input[type=checkbox]'))
snapshot('comments-uncertain')
tap(text('Check current setting'))
snapshot('comments-not-applied');receipts('comments-not-applied')
check('comments differing read settles without resend',"const p=window.__CP0607_FIXTURE__;return document.body.innerText.includes('Your change was not applied.')&&!document.querySelector('input[type=checkbox]').disabled&&p.requests.filter(r=>r.method==='patch').length===1&&p.operations().length===0;")

for recipe in ['reader','channel_hub','showcase_wall']:
 scenario('recipe='+recipe+'&page=overview')
 snapshot(recipe+'-overview')
 tap(row('Setup steps left'));snapshot(recipe+'-setup')
 check(recipe+' setup unknown distinct',"const s=window.__CP0607_FIXTURE__.recipeState.setup_summary;return document.body.innerText.includes(s.remaining+' remaining')&&document.body.innerText.includes(s.unknown+' not checked');")
 tap(label('Back to Command Panel'));snapshot(recipe+'-setup-return')
 scenario('recipe='+recipe+'&page=insights')
 snapshot(recipe+'-insights');receipts(recipe+'-insights')
 check(recipe+' insights real read',"return window.__CP0607_FIXTURE__.requests.some(r=>r.url?.endsWith('/operational-telemetry')&&r.params.scope==='analytics')&&document.querySelectorAll('[data-role=telemetry-metric]').length>0;")
 scenario('recipe='+recipe+'&page=about&tier=visitor')
 snapshot(recipe+'-visitor-about')
 check(recipe+' visitor no privileged reads',"return !window.__CP0607_FIXTURE__.requests.some(r=>/telemetry|audit|members|engagement-settings/.test(r.url));")

for tier in ['mod','member','visitor','noAnalytics']:
 scenario('page=overview&tier='+tier)
 snapshot('overview-tier-'+tier);receipts('overview-tier-'+tier)
 if tier in ['member','visitor','noAnalytics']:
  check(tier+' no analytics read',"return !window.__CP0607_FIXTURE__.requests.some(r=>r.url?.endsWith('/operational-telemetry'));")

scenario('page=diagnostics')
snapshot('health-stale')
check('stale never healthy',"return document.querySelector('[data-role=health-verdict]')?.getAttribute('data-health-tone')!=='good'&&!!document.querySelector('[data-role=health-verdict]');")
tap('[...document.querySelectorAll("summary")].find(e=>e.textContent.trim()==="Technical details")')
snapshot('health-technical');receipts('health-technical')
scenario('page=logs')
snapshot('activity-authored')
check('system event absent from authored',"return document.body.innerText.includes('Updated the Verse description')&&!document.body.innerText.includes('Recipe configuration checked');")
tap(row('Technical activity'));snapshot('activity-technical')
check('technical separate',"return document.body.innerText.includes('Recipe configuration checked')&&!document.body.innerText.includes('Updated the Verse description');")
back();snapshot('activity-return')
check('Activity nested Back',"return document.body.innerText.includes('Updated the Verse description')&&!document.body.innerText.includes('Recipe configuration checked');")
scenario('page=setup&variant=no-command')
snapshot('setup-no-command')
check('null command not access refusal',"return document.body.innerText.includes('Do this in the Verse.');")
scenario('page=setup&variant=old')
snapshot('setup-old-contract')
check('unknown setup not complete',"return document.body.innerText.includes('The setup total is not available yet.');")
for params,name in [('page=insights&variant=unavailable','insights-unavailable'),('page=insights&variant=denied','insights-denied'),('page=logs&variant=empty','activity-empty'),('page=about&variant=long&scale=200','about-long-200')]:
 scenario(params);snapshot(name)
 check(name+' no outer overflow','return document.documentElement.scrollWidth<=innerWidth;')
