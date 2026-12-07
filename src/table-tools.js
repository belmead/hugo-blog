export function tableTools() {
  const commands = [
    ['addRowToDown', '+ Row', 'Add row below (select a body cell)'],
    ['addColumnToRight', '+ Column', 'Add column to the right'],
  ];
  const items = commands.map(([name, text, tooltip]) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'table-action';
    el.textContent = text;
    el.title = tooltip;
    el.setAttribute('aria-label', tooltip);
    el.disabled = true;
    // Keep the selected cell when clicking the toolbar.
    el.onmousedown = event => event.preventDefault();
    return { name, el, tooltip };
  });
  return { items, bind(editor, root) {
    const update = () => queueMicrotask(() => {
      const node = window.getSelection()?.anchorNode;
      const cell = (node?.nodeType === 1 ? node : node?.parentElement)?.closest('td, th');
      const inTable = editor.isWysiwygMode() && cell && root.contains(cell);
      items[0].el.disabled = !inTable || cell.tagName !== 'TD';
      items[1].el.disabled = !inTable;
    });
    for (const item of items) item.el.onclick = () => { editor.exec(item.name); editor.focus(); };
    editor.on('caretChange', update);
    editor.on('changeMode', update);
    editor.on('focus', update);
  } };
}
