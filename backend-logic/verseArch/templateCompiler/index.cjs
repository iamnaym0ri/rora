'use strict';

const { compileVersePayload }    = require('./compiler.cjs');
const { validateCompiledPayload } = require('./validator.cjs');

module.exports = { compileVersePayload, validateCompiledPayload };
