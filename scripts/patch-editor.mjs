import fs from 'node:fs';
import assert from 'node:assert/strict';
const file = 'node_modules/@toast-ui/editor/dist/esm/index.js';
let source = fs.readFileSync(file, 'utf8');
const before = 'this.handleResize = throttle_1(function () {';
// TOAST UI 3.2.2 leaves its throttled resize callback queued after destroy().
const after = `${before}\n            if (!_this.refs.el?.isConnected) return;`;
if (!source.includes(after)) {
  assert.equal(source.split(before).length, 2, 'Review the TOAST UI resize patch before updating the editor.');
  source=source.replace(before, after);
}

const linkBefore="        linkUrlEl.value = linkUrl || '';\n        linkTextEl.value = linkText || '';";
// Focus after the popup is mounted and visible, without scrolling the document.
const linkAfter=linkBefore+"\n        queueMicrotask(() => { if (linkUrlEl.isConnected && this.props.show) { linkUrlEl.focus({ preventScroll: true }); linkUrlEl.select(); } });";
if(!source.includes(linkAfter)){
  assert.equal(source.split(linkBefore).length,2,'Review the TOAST UI link-focus patch before updating the editor.');
  source=source.replace(linkBefore,linkAfter);
}
const tableBefore = `    Table.prototype.moveToCell = function (direction) {
        return function (state, dispatch) {
            var selection = state.selection, tr = state.tr, schema = state.schema;
            var _a = getResolvedSelection(selection), anchor = _a.anchor, head = _a.head;
            if (anchor && head) {
                var map = TableOffsetMap.create(anchor);
                var cellIndex = map.getCellIndex(anchor);`;
// Grow the table on Tab from its last cell, using the editor's own row command.
const tableAfter = tableBefore.replace('        return function', '        var table = this;\n        return function') + `
                if (direction === 'right' && selection.empty &&
                    cellIndex[0] === map.totalRowCount - 1 && cellIndex[1] === map.totalColumnCount - 1 &&
                    table.addRow('down')()(state, dispatch)) {
                    return table.moveToCell(direction)(table.context.view.state, dispatch);
                }`;
if (!source.includes(tableAfter)) {
  assert.equal(source.split(tableBefore).length, 2, 'Review the TOAST UI table-Tab patch before updating the editor.');
  source = source.replace(tableBefore, tableAfter);
}

// Let ProseMirror select and move the original image node, including its link mark.
const imageSchemaBefore = "attrs: __assign$1({ imageUrl: { default: '' }, altText: { default: null }, rawHTML: { default: null } }, getDefaultCustomAttrs()),\n                group: 'inline',\n                selectable: false,";
const imageSchemaAfter = imageSchemaBefore.replace('selectable: false,', 'selectable: true,\n                draggable: true,');
if (!source.includes(imageSchemaAfter)) {
  assert.equal(source.split(imageSchemaBefore).length, 2, 'Review the TOAST UI image schema patch.');
  source = source.replace(imageSchemaBefore, imageSchemaAfter);
}
const imageEventsBefore = `ImageView.prototype.stopEvent = function () {
        return true;
    };`;
const imageEventsAfter = `ImageView.prototype.stopEvent = function (event) {
        return !/^(mousedown|dragstart|dragend|dragover|dragenter|dragleave|drop)$/.test(event.type);
    };`;
if (!source.includes(imageEventsAfter)) {
  assert.equal(source.split(imageEventsBefore).length, 2, 'Review the TOAST UI image drag events patch.');
  source = source.replace(imageEventsBefore, imageEventsAfter);
}
const imageLinkBefore = `        this.handleMousedown = function (ev) {
            ev.preventDefault();
            var target = ev.target, offsetX = ev.offsetX, offsetY = ev.offsetY;
            if (_this.imageLink &&
                isFunction_1(_this.getPos) &&
                hasClass_1(target, IMAGE_LINK_CLASS_NAME)) {
                var style = getComputedStyle(target, ':before');
                ev.stopPropagation();
                if (isPositionInBox(style, offsetX, offsetY)) {`;
const imageLinkAfter = imageLinkBefore.replace('            ev.preventDefault();\n', '').replace('                ev.stopPropagation();\n', '') + '\n                    ev.preventDefault();\n                    ev.stopPropagation();';
if (!source.includes(imageLinkAfter)) {
  assert.equal(source.split(imageLinkBefore).length, 2, 'Review the TOAST UI linked-image mouse patch.');
  source = source.replace(imageLinkBefore, imageLinkAfter);
}
// Internal image moves must reach ProseMirror; external file drops still upload.
const dropStart = source.indexOf('function dropImage(_a) {');
const dropEnd = source.indexOf('\nvar Node$2', dropStart);
assert.ok(dropStart >= 0 && dropEnd > dropStart, 'Review the TOAST UI image drop patch.');
const dropBefore = source.slice(dropStart, dropEnd);
if (!dropBefore.includes('if (view.dragging) return false;')) {
  assert.ok(dropBefore.includes('drop: function (_, ev) {') && dropBefore.includes('                    return true;\n                },'));
  const dropAfter = dropBefore.replace('drop: function (_, ev) {', 'drop: function (view, ev) {\n                    if (view.dragging) return false;').replace('                    return true;\n                },', '                    return !!ev.defaultPrevented;\n                },');
  source = source.slice(0, dropStart) + dropAfter + source.slice(dropEnd);
}

fs.writeFileSync(file,source);
