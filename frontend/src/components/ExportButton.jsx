export default function ExportButton({ onExport, disabled, loading, successMessage }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={onExport}
        disabled={disabled || loading}
        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? (
          <>
            <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            Exporting...
          </>
        ) : (
          <>📥 Export Excel</>
        )}
      </button>
      {successMessage && (
        <p className="text-sm text-emerald-600">{successMessage}</p>
      )}
    </div>
  );
}
