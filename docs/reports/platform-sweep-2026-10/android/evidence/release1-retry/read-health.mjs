import {writeFileSync} from 'node:fs';
const response = await fetch('https://api.rorasocial.com/health');
const body = await response.json();
const result = {at:new Date().toISOString(), evidence:'passive live GET /health',httpStatus:response.status,status:body.status,deployedSha:body.deployedSha,knownContent:body.knownContent};
if (!result.knownContent) result.availableKeys=Object.keys(body);
writeFileSync(new URL(`health-${process.argv[2]}.json`,import.meta.url),JSON.stringify(result,null,2)+'\n');
process.stdout.write(JSON.stringify(result,null,2)+'\n');
