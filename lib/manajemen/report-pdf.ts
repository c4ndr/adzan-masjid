import PDFDocument from 'pdfkit';
import { formatRupiah, publicDonorName } from '@/lib/manajemen/finance';
import type { ReportData } from '@/lib/manajemen/reports';

export interface ReportPdfMeta {
  mosqueName: string;
  mosqueAddress: string;
  periodLabel: string;
  chairName: string | null;
  treasurerName: string | null;
}

function fmtDate(d: Date): string {
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

// PDF ini sewaktu-waktu bisa jadi file yang beredar di luar panel admin (diunduh lalu
// dibagikan manual, atau lewat tautan publik BR-22) — jadi nama donatur SELALU disamarkan
// di sini sesuai BR-14 ("di luar admin... tampil sebagai Hamba Allah"), apa pun jalur
// unduhnya. Nama asli tetap kelihatan di buku kas live /manajemen/keuangan.
export function generateReportPdf(data: ReportData, meta: ReportPdfMeta): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(16).fillColor('#14532D').text(meta.mosqueName, { align: 'center' });
    doc.fontSize(10).fillColor('#5B635C').text(meta.mosqueAddress, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(13).fillColor('#1A1D1A').text('Laporan Keuangan', { align: 'center' });
    doc.fontSize(10).fillColor('#5B635C').text(meta.periodLabel, { align: 'center' });
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#1A1D1A').text('Ringkasan Pos Dana');
    doc.moveDown(0.3);
    for (const f of data.funds) {
      doc
        .fontSize(10)
        .fillColor('#1A1D1A')
        .text(
          `${f.fundName} — Saldo awal ${formatRupiah(f.openingBalance)} | Masuk ${formatRupiah(f.income)} | Keluar ${formatRupiah(f.expense)} | Saldo akhir ${formatRupiah(f.closingBalance)}`
        );
    }
    doc.moveDown(1);

    doc.fontSize(12).fillColor('#1A1D1A').text('Rincian Transaksi');
    doc.moveDown(0.3);
    if (data.transactions.length === 0) {
      doc.fontSize(10).fillColor('#5B635C').text('Tidak ada transaksi pada periode ini.');
    }
    for (const t of data.transactions) {
      const sign = t.direction === 'in' ? '+' : '-';
      const donor = t.donorName ? ` (${publicDonorName(t.donorName, t.donorNamePublic)})` : '';
      doc
        .fontSize(9)
        .fillColor(t.direction === 'in' ? '#14532D' : '#9B2C1F')
        .text(
          `${fmtDate(t.trxDate)} — ${t.fundName} / ${t.categoryName} — ${t.description}${donor}: ${sign}${formatRupiah(t.amount)}`
        );
    }

    doc.moveDown(2);
    doc.fontSize(10).fillColor('#1A1D1A');
    doc.text(`Ketua: ${meta.chairName ?? '-'}`);
    doc.text(`Bendahara: ${meta.treasurerName ?? '-'}`);

    doc.end();
  });
}
