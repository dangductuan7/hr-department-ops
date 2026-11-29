import React, { useState } from 'react';
import { Wallet } from 'lucide-react';

import { JobPosition } from '../types';

// Đọc khoảng lương từ trường "Mức lương" của JD, ví dụ "15 - 25 triệu", "15-25tr", "20.000.000 - 30.000.000"
export function parseSalary(t: string): [number, number] | null {
  const nums = String(t || '').replace(/\.(?=\d{3}(?!\d))/g, '').replace(/,/g, '.').match(/\d+(?:\.\d+)?/g);
  if (!nums || nums.length < 2) return null;
  let [lo, hi] = nums.slice(0, 2).map(Number);
  if (lo > 1000) lo /= 1e6;
  if (hi > 1000) hi /= 1e6;
  if (!(lo > 0 && hi >= lo && hi < 1000)) return null;
  return [lo, hi];
}
const PALETTE = ['#0A6FE0', '#D97400', '#8A4CC2', '#0E9488', '#C2185B', '#5D6D7E'];

export const SalaryRangeChart: React.FC<{ jobs: JobPosition[] }> = ({ jobs }) => {
  const [hot, setHot] = useState<number | null>(null);
  const rows = jobs
    .map((j) => ({ ten: j.title, khoi: j.department || 'Chưa phân loại', r: parseSalary(j.salaryRange) }))
    .filter((x) => x.r)
    .map((x) => ({ ...x, lo: x.r![0], hi: x.r![1] }))
    .sort((a, b) => b.hi - a.hi || b.lo - a.lo);
  const skipped = jobs.length - rows.length;
  const groups = Array.from(new Set(rows.map((x) => x.khoi)));
  const COLOR: Record<string, string> = Object.fromEntries(groups.map((g, i) => [g, PALETTE[i % PALETTE.length]]));
  const MAX = Math.max(10, Math.ceil(Math.max(0, ...rows.map((x) => x.hi)) / 10) * 10);
  const TICKS = Array.from({ length: MAX / 10 + 1 }, (_, i) => i * 10);
  const SAL = rows.map((x) => [x.ten, x.khoi, x.lo, x.hi] as [string, string, number, number]);
  const pct = (v: number) => `${(v / MAX) * 100}%`;
  return (
    <div className="glass-panel rounded-[26px] p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[14px] bg-[#0A6FE0]/12 text-[#0A6FE0] flex items-center justify-center shrink-0"><Wallet className="w-5 h-5" /></div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-[#1C1C1E] dark:text-white">Khoảng lương công bố theo vị trí</h3>
        </div>
        <span className="text-xs text-[#8E8E93]">Triệu VNĐ/tháng · {SAL.length} vị trí có khoảng lương</span>
      </div>

      {!SAL.length && <p className="text-sm text-[#8E8E93]">Chưa có JD nào ghi khoảng lương (ví dụ "15 - 25 triệu"). Thêm mức lương trong Thư viện JD để biểu đồ hiển thị.</p>}
      {SAL.length > 0 && <>
      <div className="space-y-0.5" onMouseLeave={() => setHot(null)}>
        {SAL.map(([ten, khoi, lo, hi], i) => (
          <div
            key={ten}
            onMouseEnter={() => setHot(i)}
            onClick={() => setHot(hot === i ? null : i)}
            className={`grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] items-center gap-3 py-1 rounded-lg transition-opacity ${hot !== null && hot !== i ? 'opacity-40' : ''}`}
            title={`${ten} · ${khoi}: ${lo}–${hi} triệu`}
          >
            <span className="text-right text-[11.5px] sm:text-[12.5px] text-[#1C1C1E] dark:text-white leading-tight line-clamp-2 break-words">{ten}</span>
            <div className="relative h-5">
              {TICKS.map((t) => (
                <div key={t} className="absolute top-0 bottom-0 border-l border-dashed border-black/10 dark:border-white/10" style={{ left: pct(t) }} />
              ))}
              <div className="absolute top-1/2 -translate-y-1/2 h-1.5 rounded-full" style={{ left: pct(lo), width: `calc(${pct(hi - lo)})`, background: COLOR[khoi], opacity: 0.45 }} />
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#1C1C1E]" style={{ left: pct(lo), background: COLOR[khoi] }} />
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full ring-2 ring-white dark:ring-[#1C1C1E]" style={{ left: pct(hi), background: COLOR[khoi] }} />
              <span
                className="absolute top-1/2 -translate-y-1/2 text-[11px] font-semibold tabular-nums text-[#1C1C1E] dark:text-white whitespace-nowrap"
                style={hi > MAX * 0.8 ? { right: `calc(${100 - (lo / MAX) * 100}% + 10px)` } : { left: `calc(${pct(hi)} + 10px)` }}
              >
                {lo}–{hi}
              </span>
            </div>
          </div>
        ))}
        <div className="grid grid-cols-[minmax(0,42%)_minmax(0,1fr)] sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] gap-3 pt-1">
          <span />
          <div className="relative h-4 border-t border-black/10 dark:border-white/10">
            {TICKS.map((t) => (
              <span key={t} className="absolute -translate-x-1/2 text-[11px] text-[#8E8E93] tabular-nums" style={{ left: pct(t) }}>{t}</span>
            ))}
          </div>
        </div>
      </div>

      </>}
      <div className="flex flex-wrap gap-4 mt-4 text-xs text-[#3C3C43] dark:text-[#EBEBF5]">
        {groups.map((k) => (
          <span key={k} className="inline-flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-[3px]" style={{ background: COLOR[k] }} />{k}</span>
        ))}
      </div>
      <p className="mt-2 text-xs text-[#8E8E93] leading-relaxed">
        Tính từ trường "Mức lương" của các JD (triệu VNĐ/tháng), màu theo phòng ban.{skipped > 0 ? ` Không gồm ${skipped} JD chưa ghi khoảng lương dạng "từ … đến …".` : ''}
      </p>
    </div>
  );
};
