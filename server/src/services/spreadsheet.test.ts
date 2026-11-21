import { afterEach, describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import ExcelJS from 'exceljs';
import { readSpreadsheetRows, readSpreadsheetTables } from './spreadsheet';

const tempDirectories: string[] = [];

async function tempDirectory(): Promise<string> {
  const directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'condenser-sheet-'));
  tempDirectories.push(directory);
  return directory;
}

afterEach(async () => {
  await Promise.all(
    tempDirectories.splice(0).map((directory) =>
      fs.promises.rm(directory, { recursive: true, force: true }),
    ),
  );
});

describe('safe spreadsheet parsing', () => {
  it('reads xlsx rows and calculated values with ExcelJS', async () => {
    const directory = await tempDirectory();
    const filePath = path.join(directory, 'contacts.xlsx');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Contacts');
    sheet.addRow(['Name', 'Email', 'Trade']);
    sheet.addRow(['Pat Painter', 'pat@example.com', 'Painting & Touch-Up']);
    sheet.addRow(['Count', { formula: '1+1', result: 2 }, '']);
    await workbook.xlsx.writeFile(filePath);

    await expect(readSpreadsheetRows(filePath, true)).resolves.toEqual([
      ['Name', 'Email', 'Trade'],
      ['Pat Painter', 'pat@example.com', 'Painting & Touch-Up'],
      ['Count', '2', ''],
    ]);
  });

  it('reads quoted CSV rows', async () => {
    const directory = await tempDirectory();
    const filePath = path.join(directory, 'contacts.csv');
    await fs.promises.writeFile(
      filePath,
      'Name,Company,Trade\n"Jordan, Jr.","Best Build, LLC",Drywall\n',
      'utf8',
    );

    await expect(readSpreadsheetRows(filePath, true)).resolves.toEqual([
      ['Name', 'Company', 'Trade'],
      ['Jordan, Jr.', 'Best Build, LLC', 'Drywall'],
    ]);
  });

  it('preserves worksheet boundaries for extraction', async () => {
    const directory = await tempDirectory();
    const filePath = path.join(directory, 'punch-lists.xlsx');
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('First').addRows([
      ['Item', 'Room'],
      ['Replace leaking faucet', 'Kitchen'],
    ]);
    workbook.addWorksheet('Second').addRows([
      ['Room', 'Issue'],
      ['Bathroom', 'Patch cracked drywall'],
    ]);
    await workbook.xlsx.writeFile(filePath);

    await expect(readSpreadsheetTables(filePath)).resolves.toEqual([
      [
        ['Item', 'Room'],
        ['Replace leaking faucet', 'Kitchen'],
      ],
      [
        ['Room', 'Issue'],
        ['Bathroom', 'Patch cracked drywall'],
      ],
    ]);
  });
});
