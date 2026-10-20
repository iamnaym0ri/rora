const n = window.__ownerFixesNet; if (!n) return { installed: false };
n.stop(); delete window.__ownerFixesNet;
return { since: n.since, counts: n.counts, failures: n.log, dialogs: n.dialogs, restored: XMLHttpRequest.prototype.send.toString().includes('[native code]') && window.fetch.toString().includes('[native code]') };
