import * as XLSX from 'xlsx';

const COLUMNS = [
  { key: 'ctr_batch_no', header: 'Batch No' },
  { key: 'txn_dt', header: 'Txn Date' },
  { key: 'post_date', header: 'Post Date' },
  { key: 'txn_type', header: 'Type' },
  { key: 'ref_chq_no', header: 'Ref Chq No' },
  { key: 'narration', header: 'Narration' },
  { key: 'ref_txn_no', header: 'Ref Txn No' },
  { key: 'txn_branch', header: 'Branch' },
  { key: 'debit', header: 'Debit' },
  { key: 'credit', header: 'Credit' },
  { key: 'balance', header: 'Balance' },
];

export function generateExcelBuffer(transactions) {
  const rows = transactions.map((txn) => {
    const row = {};
    for (const col of COLUMNS) {
      row[col.header] = txn[col.key] ?? '';
    }
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');

  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
}
