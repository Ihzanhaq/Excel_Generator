import { formatINR } from '../utils/formatters';

export default function SummaryStats({ transactions }) {
  if (!transactions?.length) return null;

  const totalCredits = transactions.reduce((sum, t) => sum + (t.credit || 0), 0);
  const totalDebits = transactions.reduce((sum, t) => sum + (t.debit || 0), 0);
  const lastBalance = transactions[transactions.length - 1]?.balance ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
        <p className="text-sm text-slate-500 mb-1">Total Credits</p>
        <p className="text-2xl font-semibold text-emerald-600">
          {formatINR(totalCredits)}
        </p>
      </div>
      <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
        <p className="text-sm text-slate-500 mb-1">Total Debits</p>
        <p className="text-2xl font-semibold text-red-600">
          {formatINR(totalDebits)}
        </p>
      </div>
      <div className="rounded-xl bg-white border border-slate-200 p-5 shadow-sm">
        <p className="text-sm text-slate-500 mb-1">Final Balance</p>
        <p className="text-2xl font-semibold text-blue-700">
          {formatINR(lastBalance)}
        </p>
      </div>
    </div>
  );
}
