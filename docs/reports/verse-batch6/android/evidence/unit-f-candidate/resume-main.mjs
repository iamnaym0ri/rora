import {readFileSync} from 'node:fs';
import {tap,byLabel,exit} from './matrix.mjs';
await tap(byLabel('Cancel edit'));
await exit('initial-cabinet-cleanup',JSON.parse(readFileSync(new URL('./F-showcase-whiteCube-origin.json',import.meta.url))));
