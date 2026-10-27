// Minimize at the shared logger boundary, including child bindings and free text.
const PRIVATE_KEYS=new Set(['authorization','proxyauthorization','cookie','setcookie','cookies','password','passwordhash','secret','token','accesstoken','refreshtoken','signuptoken','verificationcode','codehash','clientsecret','apikey','birthdate','dateofbirth','birthhash','eligibilityreviewreason','body','input','prompt','messages','headers','config','request','response','session','sessionid','sid','connectsid','sessioncookie','oauthstate','oauthcode','authorizationcode','idtoken','xverseinvite','redirect','location']);
const SAFE_STATES=new Set(['active','inactive','idle','pending','running','failed','succeeded','complete','completed','queued','closed','open','ready','unavailable','retry_required','accepted','skipped']);
const normalizedKey=key=>String(key).toLowerCase().replace(/[^a-z0-9]/g,'');
export function sanitizeLogText(value) {
 return String(value).slice(0,4000)
  .replace(/(?:https?|wss?):\/\/[^\s<>"']+/gi,'[url omitted]')
  .replace(/\b(?:Bearer|Basic)\s+[^\s,;]+/gi,'[credential omitted]')
  .replace(/\b(?:connect[._-]?sid|session[._-]?id|oauth[._-]?(?:state|code)|access[._-]?token|refresh[._-]?token|authorization|cookie|password|client[._-]?secret|state|code)\s*[=:]\s*["']?[^\s,;"']+/gi,'[credential omitted]')
  // VERSE-B6S2 (SR-CE9-01): a relative path can carry a credential. Path
  // segments that ARE credentials (invite tokens, draft previews, delivery
  // tickets) go, and so does any long opaque segment (32+ base64url characters)
  // that isn't a UUID. Route templates (":token") and invite ids stay.
  .replace(/(\/(?:join|draft-preview|delivery-status)\/)(?!:)[^\s/?#"'<>]+/gi,'$1[credential omitted]')
  .replace(/(\/invites\/)(?!id\/|:)[^\s/?#"'<>]+/gi,'$1[credential omitted]')
  .replace(/(\/)([A-Za-z0-9_-]{32,})(?=[/?#\s"']|$)/g,(match,slash,segment)=>(
   /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)?match:`${slash}[credential omitted]`));
}
export function serializeRequest(req={}) {
 const route=typeof req.route?.path==='string'?req.route.path:typeof req.route==='string'?req.route:undefined;
 return {id:req.id||req.requestId,method:req.method,route:route&&!/[?#]/.test(route)?sanitizeLogText(route):undefined};
}
export function serializeResponse(res={}) {return {statusCode:res.statusCode};}
export function serializeError(error) {
 if(!error||typeof error!=='object')return {type:'Error'};
 const name=error.name||error.type;
 const type=/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name||'')?name:'Error';
 const rawCode=String(error.code||'');
 const code=/^(?:[A-Z0-9_]{1,64}|[a-z_]{1,60}(?:failed|pending|unavailable|denied|mismatch|required|disabled|lost))$/.test(rawCode)?rawCode:undefined;
 const frames=(Array.isArray(error.frames)?error.frames:String(error.stack||'').split('\n').slice(1))
  .flatMap(line=>{const m=String(line).match(/^\s*at\s+(?:([\w.$<>]+)\s+)?\(?(?:[^?\s]*\/)?([\w.-]+\.(?:[cm]?js|tsx?)):(\d+):(\d+)\)?$/);return m?[`at ${m[1]||'<anonymous>'} (${m[2]}:${m[3]}:${m[4]})`]:[];}).slice(0,12);
 return {type,code,frames};
}
export function minimizeLogFields(value,depth=0) {
 if(depth>12)return '[omitted]';
 if(value instanceof Error)return serializeError(value);
 if(Array.isArray(value))return value.slice(0,100).map(item=>minimizeLogFields(item,depth+1));
 if(typeof value==='string')return sanitizeLogText(value);
 if(!value||typeof value!=='object')return value;
 const result={};
 for(const [key,item] of Object.entries(value)){
  const normalized=normalizedKey(key);
  if(PRIVATE_KEYS.has(normalized)||/(?:url|uri|href)$/.test(normalized)||/(?:sessionid|accesstoken|refreshtoken|oauthstate|oauthcode)$/.test(normalized))continue;
  if(normalized==='state'&&!SAFE_STATES.has(item))continue;
  if(normalized==='code'&&!/^(?:[A-Z_]{2,40}|[0-9]{3,5})$/.test(String(item)))continue;
  if(normalized==='err'||normalized==='error')result[key]=serializeError(item);
  else if(normalized==='req')result[key]=serializeRequest(item);
  else if(normalized==='res')result[key]=serializeResponse(item);
  else result[key]=minimizeLogFields(item,depth+1);
 }
 return result;
}
