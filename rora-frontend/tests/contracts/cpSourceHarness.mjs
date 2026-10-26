import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

// Execute the real callback, not a reimplementation or a source-text assertion.
// Only its closure dependencies are injected. No app bootstrap, HTTP or DOM runs.
// This deliberately does NOT certify React effects, navigation, or physical UI.
export function sourceFunction(relativePath, name, bindings = {}) {
  const url = new URL(`../../src/${relativePath}`, import.meta.url);
  const source = process.env.CP_TEST_SOURCE_REF
    ? execFileSync('git', ['show', `${process.env.CP_TEST_SOURCE_REF}:rora-frontend/src/${relativePath}`], { encoding: 'utf8' })
    : readFileSync(url, 'utf8');
  const tree = ts.createSourceFile(url.pathname, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSX);
  const matches = [];
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) matches.push(node);
    if (ts.isVariableDeclaration(node) && node.name.getText(tree) === name) {
      let value = node.initializer;
      if (value && ts.isCallExpression(value) && value.expression.getText(tree) === 'useCallback') value = value.arguments[0];
      if (value && (ts.isArrowFunction(value) || ts.isFunctionExpression(value))) matches.push(value);
    }
    ts.forEachChild(node, visit);
  }
  visit(tree);
  assert.equal(matches.length, 1, `${relativePath}: unique executable ${name}`);
  const expression = matches[0].getText(tree).replace(/^export\s+(?:default\s+)?/, '');
  const compiled = ts.transpileModule(`const subject = ${expression};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, module: ts.ModuleKind.None },
    reportDiagnostics: true,
  });
  assert.equal(compiled.diagnostics?.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
  return new Function(...Object.keys(bindings), `${compiled.outputText}\nreturn subject;`)(...Object.values(bindings));
}

export const fixtureRoot = new URL('../fixtures/verse-cp-v1/', import.meta.url);
export const fixture = name => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, fixtureRoot), 'utf8'));
export const errorFrom = sample => Object.assign(new Error(sample.body.error), {
  response: { status: sample.status, data: structuredClone(sample.body) },
});
export function stateStore(initial = {}) {
  const state = { ...initial };
  const set = key => value => { state[key] = typeof value === 'function' ? value(state[key]) : value; };
  return { state, set };
}

// Injected operation journal for callback tests. Browser tests use the real hook/store.
export function operationHarness() {
  let pending = null;
  return { current: () => pending, live: () => true,
    begin: async value => { if (pending) return false; pending = structuredClone(value); return true; },
    checkpoint: async value => { pending = structuredClone(value); return true; },
    settle: async () => { pending = null; return true; },
  };
}
