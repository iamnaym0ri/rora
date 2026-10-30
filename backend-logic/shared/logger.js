import pino from 'pino';
import {minimizeLogFields,serializeError,serializeRequest,serializeResponse} from './logPrivacy.js';
import {createErrorTracker} from './errorTracker.js';
// PS-MON-API-034: error and fatal calls also go to the error tracker (inert without RORA_ERROR_TRACKER_DSN), AFTER minimisation.
export function createLogger({destination,pretty=process.env.NODE_ENV!=='production',tracker=createErrorTracker()}={}) {
 const log=pino({
  level:process.env.LOG_LEVEL||'info',base:{service:'rora-backend'},timestamp:pino.stdTimeFunctions.isoTime,
  serializers:{err:serializeError,req:serializeRequest,res:serializeResponse},
  formatters:{bindings:bindings=>minimizeLogFields(bindings),log:fields=>minimizeLogFields(fields)},
  hooks:{logMethod(args,method,level){const minimized=args.map(value=>minimizeLogFields(value));if(level>=50)tracker?.capture?.(level,minimized);return method.apply(this,minimized);}},
  ...(pretty&&!destination?{transport:{target:'pino-pretty'}}:{}),
 },destination);
 const protectChildren = instance => {
  const child = instance.child;
  instance.child = function(bindings, options) { return protectChildren(child.call(this,minimizeLogFields(bindings),options)); };
  return instance;
 };
 return protectChildren(log);
}
export const logger=createLogger();
