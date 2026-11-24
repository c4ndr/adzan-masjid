'use client';

import { useState } from 'react';
import { formatRupiah } from '@/lib/manajemen/format-client';

interface Point {
  month: string; // "2026-11"
  income: string;
  expense: string;
}

const INCOME_COLOR = '#14532D';
const EXPENSE_COLOR = '#B7832B';

function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('id-ID', { month: 'short' });
}

// Grafik batang arus kas 6 bulan (6.1) — dua seri (Pemasukan/Pengeluaran), warna sesuai
// gaya admin PRD. Mark tipis, ujung membulat, ada legend+tooltip hover (panduan dataviz),
// label nilai cuma muncul on-hover (bukan di tiap batang) supaya tidak penuh sesak.
export function CashflowChart({ data }: { data: Point[] }) {
  const [hover, setHover] = useState<{ month: string; series: 'income' | 'expense'; value: number } | null>(null);

  const max = Math.max(1, ...data.flatMap((d) => [Number(d.income), Number(d.expense)]));
  const chartHeight = 160;

  return (
    <div>
      <div className="mb-3 flex items-center gap-4 text-xs" style={{ color: '#5B635C' }}>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: INCOME_COLOR }} /> Pemasukan
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: EXPENSE_COLOR }} /> Pengeluaran
        </span>
      </div>

      <div className="relative flex items-end gap-4" style={{ height: chartHeight }}>
        {data.map((d) => {
          const incomeH = (Number(d.income) / max) * chartHeight;
          const expenseH = (Number(d.expense) / max) * chartHeight;
          return (
            <div key={d.month} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-full items-end gap-[2px]">
                <div
                  className="w-4 cursor-default rounded-t"
                  style={{ height: Math.max(2, incomeH), background: INCOME_COLOR }}
                  onMouseEnter={() => setHover({ month: d.month, series: 'income', value: Number(d.income) })}
                  onMouseLeave={() => setHover(null)}
                />
                <div
                  className="w-4 cursor-default rounded-t"
                  style={{ height: Math.max(2, expenseH), background: EXPENSE_COLOR }}
                  onMouseEnter={() => setHover({ month: d.month, series: 'expense', value: Number(d.expense) })}
                  onMouseLeave={() => setHover(null)}
                />
              </div>
              <span className="text-xs" style={{ color: '#5B635C' }}>{monthLabel(d.month)}</span>
            </div>
          );
        })}

        {hover && (
          <div
            className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full rounded-md px-2 py-1 text-xs text-white shadow"
            style={{ background: '#1A1D1A' }}
          >
            {hover.series === 'income' ? 'Pemasukan' : 'Pengeluaran'} {monthLabel(hover.month)}: {formatRupiah(hover.value)}
          </div>
        )}
      </div>
    </div>
  );
}
