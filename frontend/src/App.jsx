import { useState } from 'react';
import FileUpload from './components/FileUpload';
import TransactionTable from './components/TransactionTable';
import SummaryStats from './components/SummaryStats';
import ExportButton from './components/ExportButton';
import { parsePdf, exportExcel } from './services/api';

export default function App() {
  const [file, setFile] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState('');
  const [exportSuccess, setExportSuccess] = useState('');

  const handleParse = async () => {
    if (!file) {
      setError('Please select a PDF file first.');
      return;
    }

    setLoading(true);
    setError('');
    setExportSuccess('');
    setUploadProgress(0);

    try {
      const result = await parsePdf(file, setUploadProgress);
      setTransactions(result.data);
      setUploadProgress(100);
    } catch (err) {
      const message =
        err.response?.data?.error ||
        err.message ||
        'Failed to parse PDF. Please try again.';
      setError(message);
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    if (!transactions.length) return;

    setExporting(true);
    setError('');
    setExportSuccess('');

    try {
      await exportExcel(transactions);
      setExportSuccess('Excel file downloaded successfully.');
    } catch (err) {
      const message =
        err.response?.data?.error ||
        err.message ||
        'Failed to export Excel. Please try again.';
      setError(message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="bg-gradient-to-r from-blue-800 to-blue-900 text-white">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <h1 className="text-3xl font-bold">Bank Statement Parser</h1>
          <p className="mt-2 text-blue-100">
            Upload your PDF statement to parse transactions and export to Excel
          </p>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-8 space-y-8">
        <section className="rounded-xl bg-white border border-slate-200 p-6 shadow-sm space-y-4">
          <FileUpload
            file={file}
            onFileSelect={(f) => {
              setFile(f);
              setTransactions([]);
              setError('');
              setExportSuccess('');
              setUploadProgress(0);
            }}
            uploadProgress={uploadProgress}
            disabled={loading || exporting}
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleParse}
              disabled={!file || loading || exporting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <>
                  <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Parsing...
                </>
              ) : (
                <>📄 Parse PDF</>
              )}
            </button>

            <ExportButton
              onExport={handleExport}
              disabled={!transactions.length}
              loading={exporting}
              successMessage={exportSuccess}
            />
          </div>

          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
        </section>

        {transactions.length > 0 && (
          <>
            <section>
              <h2 className="text-lg font-semibold text-slate-800 mb-4">
                Summary ({transactions.length} transactions)
              </h2>
              <SummaryStats transactions={transactions} />
            </section>

            <section>
              <h2 className="text-lg font-semibold text-slate-800 mb-4">
                Transactions
              </h2>
              <TransactionTable transactions={transactions} />
            </section>
          </>
        )}

        {loading && (
          <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
            <div className="bg-white rounded-xl px-8 py-6 shadow-xl flex items-center gap-3">
              <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
              <span className="font-medium text-slate-700">Parsing your statement...</span>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
