import { Router } from 'express';
import multer from 'multer';
import { parsePdfBuffer } from '../services/pdfParser.js';
import { generateExcelBuffer } from '../utils/excelExport.js';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files allowed'));
    }
  },
});

router.post('/parse-pdf', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: 'No file uploaded' });
    }

    const transactions = await parsePdfBuffer(req.file.buffer);

    res.json({
      success: true,
      data: transactions,
      count: transactions.length,
    });
  } catch (err) {
    if (err.message === 'No transactions found') {
      return res.status(422).json({ success: false, error: err.message });
    }
    next(err);
  }
});

router.post('/export-excel', (req, res, next) => {
  try {
    const { transactions } = req.body;

    if (!Array.isArray(transactions) || transactions.length === 0) {
      return res
        .status(400)
        .json({ success: false, error: 'No transaction data provided' });
    }

    const buffer = generateExcelBuffer(transactions);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="statement-export.xlsx"'
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});

export default router;
