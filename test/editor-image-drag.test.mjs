import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const source = fs.readFileSync(path.join(path.dirname(require.resolve('@toast-ui/editor')), 'esm/index.js'), 'utf8');
function method(start, end) {
  const begin = source.indexOf(start), finish = source.indexOf(end, begin);
  assert.ok(begin >= 0 && finish > begin);
  return source.slice(begin + start.length, finish).trim().replace(/;$/, '');
}
test('image nodes allow native selection and dragging without changing their Markdown attributes', () => {
  const start = source.indexOf('Object.defineProperty(Image.prototype, "schema"');
  const schema = source.slice(start, source.indexOf('Image.prototype', start + 50));
  assert.match(schema, /selectable: true/); assert.match(schema, /draggable: true/);
  assert.match(schema, /imageUrl/); assert.match(schema, /altText/);
});
test('image views pass selection and drag events to the native editor', () => {
  const stop = vm.runInNewContext('(' + method('ImageView.prototype.stopEvent = ', 'ImageView.prototype.destroy') + ')');
  for (const type of ['mousedown','dragstart','dragend','dragover','dragenter','dragleave','drop']) assert.equal(stop({ type }), false);
  for (const type of ['click','dblclick']) assert.equal(stop({ type }), true);
});
const dropBody = method('function dropImage', '\nvar Node$2');
function dropFixture(dragging = null) {
  const uploads = [];
  const makePlugin = vm.runInNewContext('(function dropImage' + dropBody + ')', {
    Plugin: function (config) { return config; },
    forEachArray_1: (items, callback) => { for (const item of items) if (callback(item) === false) break; },
    emitImageBlobHook: (emitter, file, type) => uploads.push({ file, type }),
  });
  const drop = makePlugin({ eventEmitter: {} }).props.handleDOMEvents.drop;
  return { uploads, run: files => {
    const event = { type: 'drop', dataTransfer: { files }, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {} };
    return { handled: drop({ dragging }, event), event };
  } };
}
test('internal moves bypass uploads even when the browser exposes a dragged image file', () => {
  const f = dropFixture({ slice: {} });
  assert.equal(f.run([{ type: 'image/jpeg' }]).handled, false); assert.equal(f.uploads.length, 0);
});
test('external image drops still upload; text and non-image drops reach native handling', () => {
  const f = dropFixture(), image = { type: 'image/png' };
  assert.equal(f.run([image]).handled, true); assert.equal(f.uploads.length, 1); assert.equal(f.uploads[0].file, image);
  assert.equal(f.run([]).handled, false); assert.equal(f.run([{ type: 'text/plain' }]).handled, false);
});
test('linked-image mouse handling only intercepts its link-edit icon', () => {
  const start = source.indexOf('        this.handleMousedown = function (ev) {', source.indexOf('var ImageView ='));
  const end = source.indexOf('        this.node = node;', start);
  const handler = source.slice(start, end).trim().replace('this.handleMousedown = ', '').replace(/;$/, '');
  for (const icon of [false, true]) {
    const calls = [], tr = { setSelection: selection => calls.push(selection) };
    const target = { imageLink: { attrs: { linkUrl: 'https://example.com' } }, getPos: () => 5, view: { state: { tr }, dispatch: () => calls.push('dispatch') }, eventEmitter: { emit: () => calls.push('popup') } };
    const onMouse = vm.runInNewContext('(' + handler + ')', { _this: target, isFunction_1: value => typeof value === 'function', hasClass_1: () => true, IMAGE_LINK_CLASS_NAME: 'image-link', getComputedStyle: () => ({}), isPositionInBox: () => icon, createTextSelection: () => 'link selection' });
    let prevented = false;
    onMouse({ target: {}, offsetX: 0, offsetY: 0, preventDefault: () => { prevented = true; }, stopPropagation() {} });
    assert.equal(prevented, icon); assert.equal(calls.length, icon ? 3 : 0);
  }
});
