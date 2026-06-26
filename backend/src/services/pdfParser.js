import pdf from 'pdf-parse';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const KNOWN_TXN_TYPES = [
  'OPENING_BALANCE',
  'IMPS Credit Transaction',
  'IMPS Debit Transaction',
  'Service Charges Debit',
  'ATM WITHDRAWAL',
  'NACH/ECS Customer Debit',
  'Standing Order Debit',
  'Funds Transfer Debit',
  'RTGS',
  'NEFT',
];

const TXN_TYPE_PATTERN = KNOWN_TXN_TYPES.map((t) =>
  t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
).join('|');

const TXN_START_PATTERN =
  /^(\d+)\s+(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})\s+(\d{2}-\d{2}-\d{4})\s+/;

const GLUED_TXN_MARKER = new RegExp(
  `\\d{2}-\\d{2}-\\d{4}\\s+\\d{2}:\\d{2}:\\d{2}\\d{2}-\\d{2}-\\d{4}(?:${TXN_TYPE_PATTERN})`,
  'g'
);

const GLUED_DATE_PATTERN =
  /(\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2})(\d{2}-\d{2}-\d{4})/;

const AMOUNT_TAIL_PATTERN =
  /([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s*$/;

const AMOUNT_VALUE_SOURCE = String.raw`(?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2}`;
const GLUED_AMOUNT_PATTERNS = [2, 4].map(
  (branchLength) =>
    new RegExp(
      `(\\d{${branchLength}})(${AMOUNT_VALUE_SOURCE})(${AMOUNT_VALUE_SOURCE})(${AMOUNT_VALUE_SOURCE})`,
      'g'
    )
);

const GLUED_OPENING_AMOUNTS =
  /^([\d,]+\.\d{2})([\d,]+\.\d{2})([\d,]+\.\d{2})/;

const GLUED_TRAILING_FOOTER =
  /\d+\/\d{2}\/\d{2}\/\d{4}[\s\d:/]*$/;

const HEADER_FOOTER_PATTERNS = [
  /^CTR\s+BATCH\s+NO/i,
  /^CTR BATCH NOTXN/i,
  /^Page\s+\d+\s+of\s+\d+/i,
  /^Account\s+(No|Number|Name)/i,
  /^Statement\s+of\s+Account/i,
  /^CASA TRANSACTION DETAILS/i,
  /^Branch\s*:/i,
  /^IFSC\s*:/i,
  /^Customer\s+ID/i,
  /^From\s+Date/i,
  /^To\s+Date/i,
  /^Generated\s+on/i,
  /^BETWEEN$/i,
  /^AND$/i,
  /^Vizhinjam/i,
  /^SHABEER\s+P$/i,
  /^Apr\s+\d+/i,
  /^Mar\s+\d+/i,
  /^-{3,}$/,
  /^={3,}$/,
];

const PDF_LAYOUT_COLUMNS = [
  { key: 'ctr_batch_no', minX: 35, maxX: 105 },
  { key: 'txn_dt', minX: 105, maxX: 205 },
  { key: 'post_date', minX: 205, maxX: 265 },
  { key: 'txn_type', minX: 265, maxX: 380 },
  { key: 'ref_chq_no', minX: 380, maxX: 455 },
  { key: 'narration', minX: 455, maxX: 700 },
  { key: 'ref_txn_no', minX: 700, maxX: 815 },
  { key: 'txn_branch', minX: 815, maxX: 880 },
  { key: 'debit', minX: 880, maxX: 945 },
  { key: 'credit', minX: 945, maxX: 1015 },
  { key: 'balance', minX: 1015, maxX: 1095 },
];

const PDF_LAYOUT_Y_TOLERANCE = 2;

export function parseIndianAmount(value) {
  if (value === null || value === undefined || value === '') return 0;
  const cleaned = String(value).replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function normalizeCellValue(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function appendCellValue(existing, addition) {
  const next = normalizeCellValue(addition);
  if (!next) return normalizeCellValue(existing);
  const current = normalizeCellValue(existing);
  return current ? `${current} ${next}` : next;
}

export function isGluedBankFormat(text) {
  return /\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2}\d{2}-\d{2}-\d{4}(?:OPENING_BALANCE|IMPS)/.test(
    text
  );
}

export function normalizeText(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
    .filter((line) => !HEADER_FOOTER_PATTERNS.some((p) => p.test(line)))
    .join('\n');
}

export function flattenGluedText(text) {
  return normalizeText(text)
    .replace(/\n/g, ' ')
    .replace(/CTR BATCH NOTXN DTPOST DATETXN TYPEREF CHQ NONARRATIONREF TXN NOTXN BRANCHDEBITCREDITBALANCE/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasPriorAmountLine(before) {
  if (/[\d,]\.\d{2}\s*\d{0,2}$/.test(before)) return true;
  if (/[\d,]+\.\d{2}(?:\s*\d{1,6})?$/.test(before.slice(-30))) return true;
  return false;
}

function isValidGluedStart(flat, dateIndex) {
  if (dateIndex <= 10) return true;

  const before = flat.slice(Math.max(0, dateIndex - 40), dateIndex);
  if (hasPriorAmountLine(before)) return true;

  const snippet = flat.slice(dateIndex, dateIndex + 90);
  if (
    /^\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2}\d{2}-\d{2}-\d{4}OPENING_BALANCE/.test(
      snippet
    )
  ) {
    return true;
  }

  return false;
}

function adjustGluedBlockStart(flat, dateIndex) {
  let start = dateIndex;
  const prefix = flat.slice(Math.max(0, start - 24), start);
  const batchMatch = prefix.match(/(\d{1,2})$/);

  if (batchMatch) {
    const beforeBatch = prefix.slice(0, prefix.length - batchMatch[1].length);
    if (hasPriorAmountLine(beforeBatch) || start - batchMatch[1].length === 0) {
      start -= batchMatch[1].length;
    }
  }

  return start;
}

function nearlyEqual(a, b) {
  return Math.abs(a - b) < 0.01;
}

function findLastGluedAmount(text, previousBalance = null) {
  const candidates = [];

  for (const sourcePattern of GLUED_AMOUNT_PATTERNS) {
    const pattern = new RegExp(sourcePattern.source, 'g');
    let match;

    while ((match = pattern.exec(text)) !== null) {
      const candidate = {
        index: match.index,
        end: match.index + match[0].length,
        txn_branch: match[1],
        debit: parseIndianAmount(match[2]),
        credit: parseIndianAmount(match[3]),
        balance: parseIndianAmount(match[4]),
      };

      if (previousBalance !== null) {
        candidate.balanceDiff = Math.abs(
          previousBalance - candidate.debit + candidate.credit - candidate.balance
        );
      }

      candidates.push(candidate);
    }
  }

  if (candidates.length === 0) return null;

  const lastEnd = Math.max(...candidates.map((candidate) => candidate.end));
  const lastCandidates = candidates.filter((candidate) => candidate.end === lastEnd);

  if (previousBalance !== null) {
    const reconciled = lastCandidates
      .filter((candidate) =>
        nearlyEqual(
          previousBalance - candidate.debit + candidate.credit,
          candidate.balance
        )
      )
      .sort((a, b) => a.balanceDiff - b.balanceDiff);

    if (reconciled.length > 0) return reconciled[0];
  }

  return lastCandidates.sort(
    (a, b) => a.txn_branch.length - b.txn_branch.length
  )[0];
}

export function splitGluedTransactionBlocks(text) {
  const flat = flattenGluedText(text);
  const blocks = [];
  const markers = [...flat.matchAll(GLUED_TXN_MARKER)].filter((m) =>
    isValidGluedStart(flat, m.index)
  );

  if (markers.length === 0) return blocks;

  const starts = markers.map((m) => adjustGluedBlockStart(flat, m.index));

  for (let i = 0; i < starts.length; i++) {
    const end = i + 1 < starts.length ? starts[i + 1] : flat.length;
    blocks.push(flat.slice(starts[i], end).trim());
  }

  return blocks;
}

export function splitTransactionBlocks(text) {
  const lines = text.split('\n');
  const blocks = [];
  let current = null;

  for (const line of lines) {
    if (TXN_START_PATTERN.test(line)) {
      if (current) blocks.push(current);
      current = line;
    } else if (current) {
      current += ' ' + line;
    }
  }

  if (current) blocks.push(current);
  return blocks;
}

function extractTxnType(remainder) {
  const sorted = [...KNOWN_TXN_TYPES].sort((a, b) => b.length - a.length);
  for (const type of sorted) {
    const idx = remainder.toLowerCase().indexOf(type.toLowerCase());
    if (idx === 0) {
      return {
        txnType: type,
        afterType: remainder.slice(type.length).trim(),
      };
    }
  }

  const words = remainder.split(' ');
  if (words.length >= 3) {
    const guess = words.slice(0, 3).join(' ');
    return { txnType: guess, afterType: words.slice(3).join(' ').trim() };
  }

  return { txnType: remainder.trim(), afterType: '' };
}

function isBranchToken(token) {
  return /^\d{2,4}$/.test(token);
}

function parseMiddleFields(afterType) {
  if (!afterType) {
    return { ref_chq_no: '', narration: '', ref_txn_no: '', txn_branch: '' };
  }

  const tokens = afterType.split(' ').filter(Boolean);
  const numericIndices = [];
  tokens.forEach((t, i) => {
    if (/^\d+$/.test(t)) numericIndices.push(i);
  });

  let ref_chq_no = '';
  let ref_txn_no = '';
  let txn_branch = '';
  let narration = '';

  if (numericIndices.length >= 3) {
    const lastNumericIdx = numericIndices[numericIndices.length - 1];
    const hasBranch = isBranchToken(tokens[lastNumericIdx]);
    const branchIdx = hasBranch ? lastNumericIdx : -1;
    const refTxnIdx = hasBranch
      ? numericIndices[numericIndices.length - 2]
      : lastNumericIdx;
    const refChqIdx = numericIndices[0];

    txn_branch = hasBranch ? tokens[branchIdx] : '';
    ref_txn_no = tokens[refTxnIdx];
    ref_chq_no = tokens[refChqIdx];
    narration = tokens.slice(refChqIdx + 1, refTxnIdx).join(' ').trim();
  } else if (numericIndices.length === 2) {
    ref_chq_no = tokens[numericIndices[0]];
    ref_txn_no = tokens[numericIndices[1]];
    narration = tokens.slice(numericIndices[0] + 1, numericIndices[1]).join(' ').trim();
  } else if (numericIndices.length === 1) {
    ref_chq_no = tokens[numericIndices[0]];
    narration = tokens.slice(0, numericIndices[0]).join(' ').trim();
  } else {
    narration = afterType.trim();
  }

  return { ref_chq_no, narration, ref_txn_no, txn_branch };
}

function parseGluedBlock(block, previousBalance = null) {
  const startMatch = block.match(
    new RegExp(
      `^(?:(\\d{1,2}))?${GLUED_DATE_PATTERN.source}(${TXN_TYPE_PATTERN})`
    )
  );

  if (!startMatch) {
    throw new Error('Invalid glued transaction block');
  }

  const ctr_batch_no = startMatch[1] || '1';
  const txn_dt = startMatch[2];
  const post_date = startMatch[3];
  const txnType = startMatch[4];
  let afterType = block.slice(startMatch[0].length);
  afterType = afterType.replace(GLUED_TRAILING_FOOTER, '').trim();

  if (txnType === 'OPENING_BALANCE') {
    const amountMatch = afterType.match(GLUED_OPENING_AMOUNTS);
    if (!amountMatch) {
      throw new Error('Could not parse opening balance amounts');
    }

    return {
      ctr_batch_no,
      txn_dt,
      post_date,
      txn_type: txnType,
      ref_chq_no: '',
      narration: '',
      ref_txn_no: '',
      txn_branch: '',
      debit: parseIndianAmount(amountMatch[1]),
      credit: parseIndianAmount(amountMatch[2]),
      balance: parseIndianAmount(amountMatch[3]),
    };
  }

  const amountMatch = findLastGluedAmount(afterType, previousBalance);
  if (!amountMatch) {
    throw new Error('Could not parse glued amounts');
  }

  const debit = amountMatch.debit;
  const credit = amountMatch.credit;
  const balance = amountMatch.balance;
  const txn_branch = amountMatch.txn_branch;

  const beforeAmounts = afterType.slice(0, amountMatch.index).trim();
  const refTxnMatch = beforeAmounts.match(/(\d{17,20})\s*$/);
  const ref_txn_no = refTxnMatch ? refTxnMatch[1] : '';
  const middle = refTxnMatch
    ? beforeAmounts.slice(0, refTxnMatch.index).trim()
    : beforeAmounts;

  const refChqMatch = middle.match(/^(\d{10,12})/);
  const ref_chq_no = refChqMatch ? refChqMatch[1] : '';
  const narration = refChqMatch
    ? middle.slice(refChqMatch[0].length).trim()
    : middle.trim();

  return {
    ctr_batch_no,
    txn_dt,
    post_date,
    txn_type: txnType,
    ref_chq_no,
    narration,
    ref_txn_no,
    txn_branch,
    debit,
    credit,
    balance,
  };
}

export function parseTransactionBlock(block) {
  const startMatch = block.match(TXN_START_PATTERN);
  if (!startMatch) {
    throw new Error('Invalid transaction block');
  }

  const [, ctr_batch_no, txn_dt, post_date] = startMatch;
  let remainder = block.slice(startMatch[0].length);

  const amountMatch = remainder.match(AMOUNT_TAIL_PATTERN);
  if (!amountMatch) {
    throw new Error('Could not parse amounts from transaction');
  }

  const debit = parseIndianAmount(amountMatch[1]);
  const credit = parseIndianAmount(amountMatch[2]);
  const balance = parseIndianAmount(amountMatch[3]);

  remainder = remainder.slice(0, amountMatch.index).trim();

  const { txnType, afterType } = extractTxnType(remainder);
  const middle = parseMiddleFields(afterType);

  return {
    ctr_batch_no,
    txn_dt,
    post_date,
    txn_type: txnType,
    ref_chq_no: middle.ref_chq_no,
    narration: middle.narration,
    ref_txn_no: middle.ref_txn_no,
    txn_branch: middle.txn_branch,
    debit,
    credit,
    balance,
  };
}

function parseSpacedTransactions(text) {
  const normalized = normalizeText(text);
  const blocks = splitTransactionBlocks(normalized);

  const transactions = [];
  for (const block of blocks) {
    try {
      transactions.push(parseTransactionBlock(block));
    } catch {
      // Skip unparseable blocks
    }
  }

  return transactions;
}

function parseGluedTransactions(text) {
  const blocks = splitGluedTransactionBlocks(text);
  const transactions = [];
  let previousBalance = null;

  for (let i = 0; i < blocks.length; i++) {
    try {
      const txn = parseGluedBlock(blocks[i], previousBalance);
      transactions.push({ ...txn, row_index: i });
      previousBalance = txn.balance;
    } catch {
      // Skip unparseable blocks
    }
  }

  return transactions;
}

function assignLayoutItemsToColumns(items) {
  const cells = {};

  for (const item of [...items].sort((a, b) => a.x - b.x)) {
    const column = PDF_LAYOUT_COLUMNS.find(
      (col) => item.x >= col.minX && item.x < col.maxX
    );

    if (column) {
      cells[column.key] = appendCellValue(cells[column.key], item.text);
    }
  }

  return cells;
}

function groupLayoutItemsIntoLines(items) {
  const lines = [];

  for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    let line = lines.find(
      (candidate) => Math.abs(candidate.y - item.y) <= PDF_LAYOUT_Y_TOLERANCE
    );

    if (!line) {
      line = { y: item.y, items: [] };
      lines.push(line);
    }

    line.items.push(item);
  }

  return lines
    .map((line) => ({
      y: line.y,
      items: line.items.sort((a, b) => a.x - b.x),
    }))
    .sort((a, b) => b.y - a.y);
}

function isLayoutTransactionStart(cells) {
  return (
    /^\d{2}-\d{2}-\d{4}\s+\d{2}:\d{2}:\d{2}$/.test(cells.txn_dt || '') &&
    /^\d{2}-\d{2}-\d{4}$/.test(cells.post_date || '')
  );
}

function createLayoutTransaction(cells, rowIndex) {
  let txnType = normalizeCellValue(cells.txn_type);
  let narration = normalizeCellValue(cells.narration);

  if (!txnType && narration === 'OPENING_BALANCE') {
    txnType = narration;
    narration = '';
  }

  return {
    row_index: rowIndex,
    ctr_batch_no: normalizeCellValue(cells.ctr_batch_no) || '1',
    txn_dt: normalizeCellValue(cells.txn_dt),
    post_date: normalizeCellValue(cells.post_date),
    txn_type: txnType,
    ref_chq_no: normalizeCellValue(cells.ref_chq_no),
    narration,
    ref_txn_no: normalizeCellValue(cells.ref_txn_no),
    txn_branch: normalizeCellValue(cells.txn_branch),
    debit: parseIndianAmount(cells.debit),
    credit: parseIndianAmount(cells.credit),
    balance: parseIndianAmount(cells.balance),
  };
}

function mergeLayoutContinuation(transaction, cells) {
  if (!transaction) return;

  for (const key of ['narration', 'ref_txn_no']) {
    transaction[key] = appendCellValue(transaction[key], cells[key]);
  }
}

async function parseTransactionsFromLayoutBuffer(buffer) {
  const data = new Uint8Array(buffer);
  const document = await pdfjsLib.getDocument({ data, disableWorker: true }).promise;
  const transactions = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const items = textContent.items
      .map((item) => ({
        text: normalizeCellValue(item.str),
        x: item.transform[4],
        y: item.transform[5],
      }))
      .filter((item) => item.text.length > 0);

    let current = null;

    for (const line of groupLayoutItemsIntoLines(items)) {
      const cells = assignLayoutItemsToColumns(line.items);

      if (isLayoutTransactionStart(cells)) {
        current = createLayoutTransaction(cells, transactions.length);
        transactions.push(current);
      } else {
        mergeLayoutContinuation(current, cells);
      }
    }
  }

  return transactions.filter((txn) => txn.txn_dt && txn.post_date);
}

export function parseTransactionsFromText(text) {
  if (isGluedBankFormat(text)) {
    const transactions = parseGluedTransactions(text);
    if (transactions.length > 0) return transactions;
  }

  const transactions = parseSpacedTransactions(text);

  if (transactions.length === 0) {
    throw new Error('No transactions found');
  }

  return transactions;
}

export async function parsePdfBuffer(buffer) {
  try {
    const transactions = await parseTransactionsFromLayoutBuffer(buffer);
    if (transactions.length > 0) return transactions;
  } catch {
    // Fall back to text parsing for simple PDFs or unsupported layouts.
  }

  const data = await pdf(buffer);
  return parseTransactionsFromText(data.text);
}
