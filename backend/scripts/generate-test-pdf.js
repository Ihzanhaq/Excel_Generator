import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const text = readFileSync(join(__dirname, '..', 'tests', 'fixtures', 'sample-statement.txt'), 'utf-8')
  .split('\n')
  .join(' ');

const pdf = buildMinimalPdf(text);
writeFileSync(join(__dirname, '..', 'tests', 'fixtures', 'sample-statement.pdf'), pdf);
console.log('Generated sample-statement.pdf');

function buildMinimalPdf(content) {
  const escaped = content.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT\n/F1 9 Tf\n10 750 Td\n(${escaped}) Tj\nET`;
  const streamLen = Buffer.byteLength(stream);

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamLen} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  const header = '%PDF-1.4\n';
  let offset = Buffer.byteLength(header);
  const objOffsets = [0];
  let body = header;

  for (const obj of objects) {
    objOffsets.push(offset);
    body += obj;
    offset += Buffer.byteLength(obj);
  }

  const xrefStart = offset;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 1; i <= 5; i++) {
    xref += `${String(objOffsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  body += xref + trailer;

  return Buffer.from(body, 'utf8');
}
