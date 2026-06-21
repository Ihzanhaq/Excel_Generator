import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePdfBuffer } from '../src/services/pdfParser.js';
import { generateExcelBuffer } from '../src/utils/excelExport.js';
import { parseTransactionsFromText } from '../src/services/pdfParser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixtureText = readFileSync(
  join(__dirname, 'fixtures', 'sample-statement.txt'),
  'utf-8'
);

test('generateExcelBuffer returns xlsx buffer', () => {
  const transactions = parseTransactionsFromText(fixtureText);
  const buffer = generateExcelBuffer(transactions);
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 0);
  assert.equal(buffer[0], 0x50); // PK zip header
  assert.equal(buffer[1], 0x4b);
});

test('parsePdfBuffer parses minimal PDF fixture', async () => {
  const pdfBuffer = readFileSync(join(__dirname, 'fixtures', 'sample-statement.pdf'));
  const transactions = await parsePdfBuffer(pdfBuffer);
  assert.ok(transactions.length >= 1);
  assert.equal(transactions[0].txn_type, 'OPENING_BALANCE');
});
