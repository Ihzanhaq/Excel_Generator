import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
});

export async function parsePdf(file, onUploadProgress) {
  const formData = new FormData();
  formData.append('file', file);

  const { data } = await api.post('/parse-pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (event) => {
      if (onUploadProgress && event.total) {
        onUploadProgress(Math.round((event.loaded * 100) / event.total));
      }
    },
  });

  return data;
}

export async function exportExcel(transactions) {
  const response = await api.post('/export-excel', { transactions }, {
    responseType: 'blob',
  });

  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'statement-export.xlsx');
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}
