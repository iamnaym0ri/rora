// Routine accountability is not a copy of the request, evidence or credentials.
// Specific safety/legal evidence belongs in its purpose-bound restricted store.
const sensitive = /password|secret|token|cookie|authorization|email|birthday|birth_date|body|message|correspondence|description|(^|_)name$|raw|evidence|content|prompt|attachment/i;
export function minimizeAuditPayload(value, depth=0) {
 if(depth>5)return '[omitted-depth]';
 if(value===null||typeof value==='boolean'||typeof value==='number')return value;
 if(typeof value==='string')return /@|https?:\/\/|\bBearer\s/i.test(value)?'[restricted-reference-required]':value.slice(0,160);
 if(Array.isArray(value))return value.slice(0,30).map(v=>minimizeAuditPayload(v,depth+1));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).slice(0,60).map(([key,v])=>[key,sensitive.test(key)?'[omitted]':minimizeAuditPayload(v,depth+1)]));
 return null;
}
