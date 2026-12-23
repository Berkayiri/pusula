'use strict';

const NOTE_TABLE_ROWS = 40;
const NOTE_TABLE_COLUMNS = 12;

function makeNoteCell(tag = 'td') {
  const cell = el(tag);
  if (tag === 'th') cell.scope = 'col';
  cell.append(el('br'));
  return cell;
}
function makeNoteTable(rows, columns, header) {
  const table = el('table');
  if (header) {
    const head = table.createTHead().insertRow();
    for (let column = 0; column < columns; column++) head.append(makeNoteCell('th'));
  }
  const body = table.createTBody();
  for (let row = header ? 1 : 0; row < rows; row++) {
    const line = body.insertRow();
    for (let column = 0; column < columns; column++) line.append(makeNoteCell());
  }
  return table;
}
function tableDialog(insertTable) {
  const body = openModal('Tablo ekle');
  const form = el('form');
  const rows = input('rows', 3, 'number');
  const columns = input('columns', 3, 'number');
  for (const [control, max] of [[rows, NOTE_TABLE_ROWS], [columns, NOTE_TABLE_COLUMNS]]) {
    control.required = true;
    control.min = 2;
    control.max = max;
  }
  const header = input('header', 'yes', 'checkbox');
  header.checked = true;
  const check = field('İlk satır başlık olsun', header);
  check.className = 'check';
  const dimensions = el('div', 'field-row');
  dimensions.append(field('Satır', rows), field('Sütun', columns));
  form.append(dimensions, check);
  saveButtons(form, 'Tabloyu ekle');
  formSubmit(form, () => {
    const table = makeNoteTable(Number(rows.value), Number(columns.value), header.checked);
    modal.close();
    insertTable(table);
  });
  body.append(form);
  rows.focus();
}
function changeNoteTable(cell, action) {
  const table = cell.closest('table');
  const row = cell.parentElement;
  const column = cell.cellIndex;
  if (action === 'row-add' && table.rows.length < NOTE_TABLE_ROWS) {
    const body = table.tBodies[0] || table.createTBody();
    const next = body.insertRow(row.parentElement === body ? row.sectionRowIndex + 1 : 0);
    for (let index = 0; index < row.cells.length; index++) next.append(makeNoteCell());
    return next.cells[column];
  }
  if (action === 'column-add' && row.cells.length < NOTE_TABLE_COLUMNS) {
    for (const line of table.rows) {
      const next = makeNoteCell(line.parentElement.tagName === 'THEAD' ? 'th' : 'td');
      if (line.cells[column]) line.cells[column].after(next);
      else line.append(next);
    }
    return row.cells[column + 1];
  }
  if (action === 'row-remove' && table.rows.length > 1) {
    const next = table.rows[row.rowIndex + 1] || table.rows[row.rowIndex - 1];
    row.remove();
    return next.cells[column];
  }
  if (action === 'column-remove' && row.cells.length > 1) {
    for (const line of table.rows) line.cells[column]?.remove();
    return row.cells[column] || row.cells[column - 1];
  }
  return cell;
}
