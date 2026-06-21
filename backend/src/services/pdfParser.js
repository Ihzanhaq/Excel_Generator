import pdf from 'pdf-parse';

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

const GLUED_AMOUNT_PATTERN =
  /(\d{2})((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})((?:\d{1,3}(?:,\d{3})*|\d+)\.\d{2})/g;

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

export function parseIndianAmount(value) {
  if (value === null || value === undefined || value === '') return 0;
  const cleaned = String(value).replace(/,/g, '').trim();
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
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

function findLastGluedAmount(text) {
  const pattern = new RegExp(GLUED_AMOUNT_PATTERN.source, 'g');
  let last = null;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    last = match;
  }

  return last;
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
    const branchIdx = numericIndices[numericIndices.length - 1];
    const refTxnIdx = numericIndices[numericIndices.length - 2];
    const refChqIdx = numericIndices[0];

    txn_branch = tokens[branchIdx];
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

function parseGluedBlock(block) {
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

  const amountMatch = findLastGluedAmount(afterType);
  if (!amountMatch) {
    throw new Error('Could not parse glued amounts');
  }

  const debit = parseIndianAmount(amountMatch[2]);
  const credit = parseIndianAmount(amountMatch[3]);
  const balance = parseIndianAmount(amountMatch[4]);
  const txn_branch = amountMatch[1];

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

  for (let i = 0; i < blocks.length; i++) {
    try {
      const txn = parseGluedBlock(blocks[i]);
      transactions.push({ ...txn, row_index: i });
    } catch {
      // Skip unparseable blocks
    }
  }

  return transactions;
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
  const data = await pdf(buffer);
  return parseTransactionsFromText(data.text);
}
