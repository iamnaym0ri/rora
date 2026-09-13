import pino from 'pino';
import {minimizeLogFields,serializeError,serializeRequest,serializeResponse} from './logPrivacy.js';
export function createLogger({destination,pretty=process.env.NODE_ENV!=='production'}={}) {
 const log=pino({
  level:process.env.LOG_LEVEL||'info',base:{service:'rora-backend'},timestamp:pino.stdTimeFunctions.isoTime,
  serializers:{err:serializeError,req:serializeRequest,res:serializeResponse},
  formatters:{bindings:bindings=>minimizeLogFields(bindings),log:fields=>minimizeLogFields(fields)},
  hooks:{logMethod(args,method){return method.apply(this,args.map(value=>minimizeLogFields(value)));}},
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
