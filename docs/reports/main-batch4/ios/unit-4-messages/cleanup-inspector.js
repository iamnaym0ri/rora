// Remove only settled inspector result slots captured at this unit boundary. No product state writes.
const candidates = ["__wi_0e4effe441", "__wi_77ca33951c", "__wi_a8d6779103", "__wi_d3654f7250"];
const removed=[]; const skipped=[];
for (const key of candidates) { if (/^__wi_[0-9a-f]{10}$/.test(key) && window[key] !== undefined) { delete window[key]; removed.push(key); } else skipped.push(key); }
return {removed,skipped,remainingSettled:Object.keys(window).filter(k=>/^__wi_[0-9a-f]{10}$/.test(k) && window[k]!==undefined)};
