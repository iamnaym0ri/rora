const D = window.__diag; if (!D) return {disarmed: false};
HTMLInputElement.prototype.click = D.origClick; const log = D.log.slice(); D.inputs.length = 0; delete window.__diag;
return {disarmed: true, restored: HTMLInputElement.prototype.click === D.origClick, log};
