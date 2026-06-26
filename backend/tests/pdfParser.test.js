import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseIndianAmount,
  parseTransactionBlock,
  parseTransactionsFromText,
  splitTransactionBlocks,
} from '../src/services/pdfParser.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = readFileSync(
  join(__dirname, 'fixtures', 'sample-statement.txt'),
  'utf-8'
);

test('parseIndianAmount removes commas', () => {
  assert.equal(parseIndianAmount('17,959.82'), 17959.82);
  assert.equal(parseIndianAmount('0.00'), 0);
});

test('splitTransactionBlocks groups multi-line narration', () => {
  const blocks = splitTransactionBlocks(fixture);
  assert.equal(blocks.length, 4);
  assert.match(blocks[2], /for monthly services/);
});

test('parseTransactionsFromText parses sample fixture', () => {
  const transactions = parseTransactionsFromText(fixture);
  assert.equal(transactions.length, 4);

  const opening = transactions[0];
  assert.equal(opening.txn_type, 'OPENING_BALANCE');
  assert.equal(opening.credit, 17959.82);
  assert.equal(opening.balance, 17959.82);

  const credit = transactions[1];
  assert.equal(credit.txn_type, 'IMPS Credit Transaction');
  assert.equal(credit.ref_chq_no, '509108355551');
  assert.equal(credit.credit, 170);
  assert.match(credit.narration, /UPIC/);

  const debit = transactions[2];
  assert.equal(debit.txn_type, 'IMPS Debit Transaction');
  assert.match(debit.narration, /maintenance/);
  assert.equal(debit.debit, 1400);
});

test('parseTransactionBlock handles OPENING_BALANCE', () => {
  const block =
    '1 01-04-2025 00:00:00 01-04-2025 OPENING_BALANCE 0.00 17,959.82 17,959.82';
  const txn = parseTransactionBlock(block);
  assert.equal(txn.txn_type, 'OPENING_BALANCE');
  assert.equal(txn.debit, 0);
  assert.equal(txn.credit, 17959.82);
});

test('parseTransactionBlock does not treat ref txn as branch', () => {
  const block =
    '1 02-04-2025 09:15:00 02-04-2025 IMPS Debit Transaction 123456789012 Invoice 123 20250402091500112233 1,400.00 0.00 16,729.82';
  const txn = parseTransactionBlock(block);
  assert.equal(txn.ref_chq_no, '123456789012');
  assert.equal(txn.ref_txn_no, '20250402091500112233');
  assert.equal(txn.txn_branch, '');
  assert.match(txn.narration, /Invoice 123/);
});

test('parseTransactionsFromText parses shabeer statement tail', () => {
  const tail = readFileSync(
    join(__dirname, 'fixtures', 'shabeer-tail.txt'),
    'utf-8'
  );
  const opening =
    '01-04-2025 00:00:0001-04-2025OPENING_BALANCE0.0017,959.8217,959.82 ';
  const transactions = parseTransactionsFromText(opening + tail.replace(/\n/g, ' '));
  assert.equal(transactions.length, 5);

  const last = transactions[transactions.length - 1];
  assert.equal(last.txn_type, 'IMPS Debit Transaction');
  assert.equal(last.ref_chq_no, '645652110702');
  assert.equal(last.debit, 3500);
  assert.equal(last.balance, 11333.83);

  const credit = transactions[transactions.length - 2];
  assert.equal(credit.ref_chq_no, '645620228878');
  assert.equal(credit.credit, 120);
  assert.equal(credit.balance, 14833.83);
});

test('parseTransactionsFromText parses shabeer glued format sample', () => {
  const sample = readFileSync(
    join(__dirname, 'fixtures', 'shabeer-extracted-sample.txt'),
    'utf-8'
  );
  const transactions = parseTransactionsFromText(sample);
  assert.ok(transactions.length > 100);

  const credit = transactions.find((t) => t.ref_chq_no === '509108355551');
  assert.ok(credit);
  assert.equal(credit.txn_type, 'IMPS Credit Transaction');
  assert.equal(credit.credit, 170);
  assert.match(credit.narration, /UPI\/CR/);

  const nach = transactions.find(
    (t) => t.txn_type === 'NACH/ECS Customer Debit'
  );
  assert.ok(nach);
  assert.equal(nach.txn_branch, '3474');
  assert.equal(nach.debit, 2397);
  assert.equal(nach.credit, 0);
  assert.equal(nach.balance, 14001.82);
});
