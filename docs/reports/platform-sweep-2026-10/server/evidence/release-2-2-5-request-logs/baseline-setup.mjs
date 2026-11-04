import { execFileSync } from 'node:child_process';
const source = execFileSync('git', ['show', 'ccf5f1f27b76228b1140c7aa1fd3c72cc52f6ab8:backend-logic/server.js'], { encoding: 'utf8' });
const start = source.indexOf('app.use(pinoHttp(') + 'app.use(pinoHttp('.length;
const end = source.indexOf('));', start);
if (start < 16 || end < start) throw Error('Base logging registration not found');
globalThis.httpLoggingBaselineOptions = source.slice(start, end);
