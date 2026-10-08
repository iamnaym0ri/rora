const R = window.__rpt; if (!R) return {disarmed: false};
clearInterval(R.churn); R.root?.remove(); const log = R.log.slice(); delete window.__rpt;
return {disarmed: true, overlayGone: !document.body.contains(R.root), log};
