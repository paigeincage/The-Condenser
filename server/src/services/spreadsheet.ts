import path from 'path';
import ExcelJS, { type CellValue } from 'exceljs';

function cellText(value: CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('result' in value && value.result !== undefined) return String(value.result ?? '');
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('');
    }
  }
  return String(value);
}

/** Read supported spreadsheet rows without SheetJS's unpatched parser surface. */
export async function readSpreadsheetTables(
  filePath: string,
  firstSheetOnly = false,
): Promise<string[][][]> {
  const workbook = new ExcelJS.Workbook();
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.csv' || ext === '.tsv' || ext === '.txt') {
    await workbook.csv.readFile(filePath, {
      parserOptions: ext === '.tsv' ? { delimiter: '\t' } : undefined,
    });
  } else {
    await workbook.xlsx.readFile(filePath);
  }

  const sheets = firstSheetOnly ? workbook.worksheets.slice(0, 1) : workbook.worksheets;
  return sheets.map((sheet) => {
    const rows: string[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      rows.push(values.map((value) => cellText(value as CellValue).trim()));
    });
    return rows;
  });
}

/**
 * Flattened compatibility view used by imports that intentionally read one
 * table. Extraction uses readSpreadsheetTables so worksheet boundaries are
 * never lost.
 */
export async function readSpreadsheetRows(
  filePath: string,
  firstSheetOnly = false,
): Promise<string[][]> {
  const tables = await readSpreadsheetTables(filePath, firstSheetOnly);
  return tables.flat();
}
