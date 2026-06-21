import { useState } from 'react';
import { formatINR, formatDate } from '../utils/formatters';

const COLUMNS = [
  { key: 'row_index', label: '#', sortable: true, numeric: true },
  { key: 'txn_dt', label: 'Transaction Date', sortable: true },
  { key: 'post_date', label: 'Post Date', sortable: true },
  { key: 'txn_type', label: 'Type', sortable: true },
  { key: 'narration', label: 'Narration', sortable: false },
  { key: 'ref_chq_no', label: 'Ref No', sortable: true },
  { key: 'debit', label: 'Debit', sortable: true, numeric: true },
  { key: 'credit', label: 'Credit', sortable: true, numeric: true },
  { key: 'balance', label: 'Balance', sortable: true, numeric: true },
];

const PAGE_SIZE = 50;

function compareValues(a, b, numeric) {
  if (numeric) return (a ?? 0) - (b ?? 0);
  return String(a ?? '').localeCompare(String(b ?? ''));
}

export default function TransactionTable({ transactions }) {
  const [sortConfig, setSortConfig] = useState({ key: 'row_index', direction: 'asc' });
  const [page, setPage] = useState(0);

  if (!transactions?.length) return null;

  const sorted = [...transactions].sort((a, b) => {
    const col = COLUMNS.find((c) => c.key === sortConfig.key);
    const cmp = compareValues(a[sortConfig.key], b[sortConfig.key], col?.numeric);
    return sortConfig.direction === 'asc' ? cmp : -cmp;
  });

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const pageData = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction: prev.key === key && prev.direction === 'asc' ? 'desc' : 'asc',
    }));
    setPage(0);
  };

  return (
    <div className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-100 text-slate-600">
            <tr>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-left font-semibold whitespace-nowrap ${
                    col.sortable ? 'cursor-pointer select-none hover:bg-slate-200' : ''
                  }`}
                  onClick={() => col.sortable && handleSort(col.key)}
                >
                  {col.label}
                  {sortConfig.key === col.key && (
                    <span className="ml-1">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageData.map((txn, idx) => (
              <tr key={`${txn.ref_txn_no}-${txn.row_index ?? idx}`} className="hover:bg-slate-50">
                <td className="px-4 py-3 whitespace-nowrap text-slate-500">
                  {(txn.row_index ?? page * PAGE_SIZE + idx) + 1}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{formatDate(txn.txn_dt)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{txn.post_date}</td>
                <td className="px-4 py-3 whitespace-nowrap max-w-[160px] truncate" title={txn.txn_type}>
                  {txn.txn_type}
                </td>
                <td className="px-4 py-3 max-w-xs truncate" title={txn.narration}>
                  {txn.narration || '—'}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">{txn.ref_chq_no || '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap text-red-600 font-medium">
                  {txn.debit > 0 ? formatINR(txn.debit) : '—'}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-emerald-600 font-medium">
                  {txn.credit > 0 ? formatINR(txn.credit) : '—'}
                </td>
                <td className="px-4 py-3 whitespace-nowrap font-medium">
                  {formatINR(txn.balance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>
            Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, sorted.length)} of{' '}
            {sorted.length}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40 hover:bg-slate-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-40 hover:bg-slate-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
