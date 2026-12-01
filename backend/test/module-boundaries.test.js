import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { posix, sep } from 'node:path';
import { test } from 'node:test';
import { Linter } from 'eslint';

function moduleName(file) {
  const [directory, name] = file.split('/');
  return directory === 'modules' ? name : undefined;
}

function readImports(linter, file, source) {
  const imports = [];
  const collect = (node) => {
    if (typeof node.source?.value === 'string') imports.push(node.source.value);
  };
  const diagnostics = linter.verify(source, [{
    languageOptions: { sourceType: 'module' },
    plugins: {
      soundwave: {
        rules: {
          'collect-imports': {
            create: () => ({
              ImportDeclaration: collect,
              ExportNamedDeclaration: collect,
              ExportAllDeclaration: collect,
              ImportExpression: collect,
            }),
          },
        },
      },
    },
    rules: { 'soundwave/collect-imports': 'error' },
  }], { filename: file });
  assert.deepEqual(diagnostics, [], `Could not inspect imports in ${file}`);
  return imports;
}

function findCycle(graph) {
  const checked = new Set();
  const path = [];

  function visit(name) {
    const start = path.indexOf(name);
    if (start >= 0) return [...path.slice(start), name];
    if (checked.has(name)) return;

    path.push(name);
    for (const dependency of graph.get(name) ?? []) {
      const cycle = visit(dependency);
      if (cycle) return cycle;
    }
    path.pop();
    checked.add(name);
  }

  for (const name of graph.keys()) {
    const cycle = visit(name);
    if (cycle) return cycle;
  }
}

function checkBoundaries(files) {
  const linter = new Linter();
  const graph = new Map();
  const violations = [];

  for (const [file, source] of Object.entries(files)) {
    const owner = moduleName(file);
    if (owner && !graph.has(owner)) graph.set(owner, new Set());

    for (const specifier of readImports(linter, file, source)) {
      if (!specifier.startsWith('./') && !specifier.startsWith('../')) continue;
      const target = posix.normalize(posix.join(posix.dirname(file), specifier));
      const dependency = moduleName(target);
      if (!dependency || dependency === owner) continue;

      const entrypoint = `modules/${dependency}/index.js`;
      if (target !== entrypoint) {
        violations.push(`${file} reaches ${target}. Import from ${entrypoint}.`);
      }
      if (owner) graph.get(owner).add(dependency);
    }
  }

  const cycle = findCycle(graph);
  if (cycle) violations.push(`Module dependency cycle: ${cycle.join(' -> ')}.`);
  return violations;
}

test('module boundaries allow callers to use entrypoints and modules to use their own files', () => {
  assert.deepEqual(checkBoundaries({
    'app.js': "import './modules/auth/index.js';",
    'modules/auth/index.js': "import './infrastructure/users.repository.js';",
    'modules/creator/index.js': "import '../auth/index.js';",
  }), []);
});

test('module boundaries reject imports and re-exports of another module’s internals', () => {
  const violations = checkBoundaries({
    'app.js': "import './modules/auth/http/auth.routes.js';",
    'modules/creator/index.js': "export * from '../auth/infrastructure/users.repository.js';",
    'modules/tracks/index.js': "const route = import('../auth/http/auth.routes.js');",
  });
  assert.equal(violations.length, 3);
  for (const violation of violations) assert.match(violation, /Import from modules\/auth\/index\.js\./);
});

test('module boundaries reject a cycle even when every import uses an entrypoint', () => {
  assert.deepEqual(checkBoundaries({
    'modules/auth/index.js': "import '../creator/index.js';",
    'modules/creator/index.js': "import '../auth/index.js';",
  }), ['Module dependency cycle: auth -> creator -> auth.']);
});

test('backend source respects module boundaries', () => {
  const root = new URL('../src/', import.meta.url);
  const files = Object.fromEntries(readdirSync(root, { recursive: true })
    .filter((name) => name.endsWith('.js'))
    .sort()
    .map((name) => {
      const file = name.split(sep).join('/');
      return [file, readFileSync(new URL(file, root), 'utf8')];
    }));
  assert.deepEqual(checkBoundaries(files), []);
});
