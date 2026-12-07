import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const source = fs.readFileSync(path.join(path.dirname(require.resolve('@toast-ui/editor')), 'esm/index.js'), 'utf8');
const begin = source.indexOf('Table.prototype.moveToCell = '), end = source.indexOf('Table.prototype.moveInCell', begin);
assert.ok(begin >= 0 && end > begin);
const body = source.slice(begin, end).replace('Table.prototype.moveToCell = ', '').trim().replace(/;$/, '');
function fixture({ cell = [2, 1], empty = true, inside = true } = {}) {
  let rows = 3;
  const calls = [];
  const state = { selection: { empty }, tr: {}, schema: {} };
  const move = vm.runInNewContext('(' + body + ')', {
    getResolvedSelection: () => inside ? { anchor: {}, head: {} } : {},
    TableOffsetMap: { create: () => ({ totalRowCount: rows, totalColumnCount: 2, getCellIndex: () => cell }) },
    canBeOutOfTable: () => false,
    moveToCell: (direction) => { calls.push(['move', direction]); return {}; },
  });
  const table = { context: { view: { state } }, moveToCell: move, addRow: direction => () => () => { calls.push(['add', direction]); rows++; return true; } };
  return { calls, run: direction => move.call(table, direction)(state, () => calls.push(['dispatch'])) };
}
test('Tab from the final cell adds one row and moves into it', () => {
  const f = fixture();
  assert.equal(f.run('right'), true);
  assert.deepEqual(f.calls, [['add', 'down'], ['move', 'right'], ['dispatch']]);
});
test('other cells, Shift-Tab and range selections never grow the table', () => {
  for (const [options, direction] of [[{ cell: [1, 1] }, 'right'], [{ cell: [2, 0] }, 'right'], [{}, 'left'], [{ empty: false }, 'right']]) {
    const f = fixture(options); assert.equal(f.run(direction), true);
    assert.equal(f.calls.some(([action]) => action === 'add'), false);
  }
});
test('Tab outside a table retains the editor default', () => {
  const f = fixture({ inside: false }); assert.equal(f.run('right'), false); assert.deepEqual(f.calls, []);
});

test('table buttons preserve the cell, run native commands, and disable outside body/header contexts', () => {
  let cell = null, rich = true;
  const events = {}, calls = [];
  const editor = { isWysiwygMode: () => rich, on: (name, callback) => { events[name] = callback; }, exec: name => calls.push(name), focus() {} };
  const root = { contains: target => target === cell };
  const controlsSource = fs.readFileSync(new URL('../src/table-tools.js', import.meta.url), 'utf8');
  const tools = vm.runInNewContext(controlsSource.replace('export function', 'function') + '\ntableTools()', {
    document: { createElement: () => ({ setAttribute() {} }) },
    window: { getSelection: () => ({ anchorNode: { nodeType: 1, closest: () => cell } }) },
    queueMicrotask: callback => callback(),
  });
  tools.bind(editor, root);
  const [row, column] = tools.items.map(item => item.el);
  assert.equal(row.disabled, true); assert.equal(column.disabled, true);
  cell = { tagName: 'TD' }; events.caretChange();
  assert.equal(row.disabled, false); assert.equal(column.disabled, false);
  let prevented = false; row.onmousedown({ preventDefault: () => { prevented = true; } });
  row.onclick(); column.onclick();
  assert.equal(prevented, true); assert.deepEqual(calls, ['addRowToDown', 'addColumnToRight']);
  cell = { tagName: 'TH' }; events.caretChange();
  assert.equal(row.disabled, true); assert.equal(column.disabled, false);
  rich = false; events.changeMode();
  assert.equal(row.disabled, true); assert.equal(column.disabled, true);
  rich = true; cell = null; events.caretChange();
  assert.equal(row.disabled, true); assert.equal(column.disabled, true);
});
