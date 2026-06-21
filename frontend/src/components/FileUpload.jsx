import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';

export default function FileUpload({
  file,
  onFileSelect,
  uploadProgress,
  disabled,
}) {
  const onDrop = useCallback(
    (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        onFileSelect(acceptedFiles[0]);
      }
    },
    [onFileSelect]
  );

  const { getRootProps, getInputProps, isDragActive, fileRejections } =
    useDropzone({
      onDrop,
      accept: { 'application/pdf': ['.pdf'] },
      maxFiles: 1,
      disabled,
    });

  const rejection = fileRejections[0]?.errors[0]?.message;

  return (
    <div className="space-y-3">
      <div
        {...getRootProps()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          isDragActive
            ? 'border-blue-500 bg-blue-50'
            : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50'
        } ${disabled ? 'pointer-events-none opacity-50' : ''}`}
      >
        <input {...getInputProps()} />
        <div className="text-4xl mb-3">📤</div>
        <p className="text-lg font-medium text-slate-700">
          {isDragActive
            ? 'Drop your PDF here'
            : 'Drag & drop or click to upload'}
        </p>
        <p className="mt-1 text-sm text-slate-500">PDF bank statements only</p>
      </div>

      {file && (
        <div className="rounded-lg bg-white border border-slate-200 px-4 py-3 text-sm">
          <span className="font-medium">Selected:</span> {file.name}
        </div>
      )}

      {uploadProgress > 0 && uploadProgress < 100 && (
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-slate-500">
            <span>Uploading...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full bg-blue-600 transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {rejection && (
        <p className="text-sm text-red-600">{rejection}</p>
      )}
    </div>
  );
}
