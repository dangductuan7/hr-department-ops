import React, { useEffect, useRef, useState } from 'react';
import { HardDrive, Save, Download, Upload, FolderOpen } from 'lucide-react';
import { UserProfileCfg } from '../lib/defaults';
import { saveFile, toast } from '../lib/runtime';
import { flush, snapshot, currentBackend } from '../lib/store';
import { TABLES, desktopP } from '../lib/storage';

const FIELDS: { k: keyof UserProfileCfg; label: string; ph: string; type?: string }[] = [
  { k: 'fullName', label: 'Họ và tên', ph: 'Nguyễn Văn A' },
  { k: 'jobTitle', label: 'Chức danh', ph: 'Chuyên viên tuyển dụng' },
  { k: 'organization', label: 'Đơn vị tuyển dụng', ph: 'Tên công ty, tổ chức' },
  { k: 'email', label: 'Email liên hệ tuyển dụng', ph: 'tuyendung@congty.vn', type: 'email' },
  { k: 'phone', label: 'Điện thoại liên hệ', ph: '09xx xxx xxx', type: 'tel' },
  { k: 'website', label: 'Website đơn vị', ph: 'https://…', type: 'url' },
  { k: 'workingHours', label: 'Thời gian làm việc (dùng khi AI soạn JD)', ph: 'Thứ Hai – Thứ Sáu, 8:00 – 17:00' },
];

export function ProfileStoragePanel({
  profile, onUpdateProfile, storageLabel, storageKind, onChangeStorage,
}: {
  profile: UserProfileCfg;
  onUpdateProfile: (p: UserProfileCfg) => void;
  storageLabel: string;
  storageKind: 'folder' | 'browser' | 'cloud';
  onChangeStorage: () => void;
}) {
  const [draft, setDraft] = useState(profile);
  useEffect(() => { setDraft(profile); }, [profile]);
  const fileRef = useRef<HTMLInputElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);

  async function exportBackup() {
    await flush();
    const data = { app: 'ung-dung-tuyen-dung', version: 1, exportedAt: new Date().toISOString(), tables: snapshot() };
    await saveFile(`sao-luu-tuyen-dung-${new Date().toISOString().slice(0, 10)}.json`, new Blob([JSON.stringify(data)], { type: 'application/json' }));
  }

  async function importBackup(f: File) {
    try {
      const data = JSON.parse(await f.text());
      if (data?.app !== 'ung-dung-tuyen-dung' || !data.tables) throw new Error('Tệp không phải bản sao lưu của ứng dụng.');
      const b = currentBackend();
      if (!b) throw new Error('Chưa chọn nơi lưu.');
      await flush();
      for (const t of TABLES) if (data.tables[t] !== undefined) await b.write(t, data.tables[t]);
      toast('Đã khôi phục bản sao lưu. Ứng dụng tải lại dữ liệu.');
      setTimeout(() => location.reload(), 800);
    } catch (e: any) {
      toast('Không khôi phục được: ' + (e?.message || e));
    }
  }

  async function openFolder() {
    const d = await desktopP;
    d?.shell?.openPath(storageLabel).catch((e: any) => toast('Không mở được thư mục: ' + (e?.message || e)));
  }

  const input = 'w-full px-3.5 py-2.5 neumorphic-inset rounded-[12px] text-[13px] text-[#1C1C1E] dark:text-white focus:outline-none placeholder:text-[#8E8E93]';
  const btn = 'h-9 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50';

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-[26px] p-6 space-y-5">
        <div>
          <h3 className="text-[17px] font-bold text-[#1C1C1E] dark:text-white tracking-tight">Hồ sơ người dùng</h3>
          <p className="text-[12px] text-[#8E8E93] mt-0.5">Ứng dụng dùng một tài khoản duy nhất. Thông tin này được dùng khi AI soạn JD, bài đăng và email phản hồi ứng viên; để trống thì AI ghi "chưa cập nhật", không tự bịa.</p>
        </div>
        <form
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          onSubmit={(e) => { e.preventDefault(); onUpdateProfile(draft); toast('Đã lưu hồ sơ.'); }}
        >
          {FIELDS.map((f) => (
            <label key={f.k} className={`block ${f.k === 'workingHours' ? 'sm:col-span-2' : ''}`}>
              <span className="block text-[12px] font-semibold text-[#3C3C43] dark:text-[#EBEBF5] mb-1.5">{f.label}</span>
              <input type={f.type || 'text'} value={draft[f.k] || ''} placeholder={f.ph} onChange={(e) => setDraft({ ...draft, [f.k]: e.target.value })} className={input} />
            </label>
          ))}
          <div className="sm:col-span-2">
            <button type="submit" disabled={!dirty} className={`${btn} btn-fluent-primary`}><Save className="w-3.5 h-3.5" />Lưu hồ sơ</button>
          </div>
        </form>
      </div>

      <div className="glass-panel rounded-[26px] p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] flex items-center justify-center shrink-0"><HardDrive className="w-5 h-5" /></div>
          <div className="min-w-0">
            <h3 className="text-[17px] font-bold text-[#1C1C1E] dark:text-white tracking-tight">Nơi lưu dữ liệu</h3>
            <p className="text-[12px] text-[#8E8E93] break-all">
              {storageKind === 'cloud' ? 'Cơ sở dữ liệu của artifact trên claude.ai: dùng được trên mọi thiết bị đăng nhập cùng tài khoản.' : storageKind === 'folder' ? <>Thư mục trên máy: <span className="font-mono text-[#1C1C1E] dark:text-white">{storageLabel}</span></> : 'Bộ nhớ của trình duyệt này (nên xuất bản sao lưu thường xuyên)'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {storageKind === 'folder' && <button type="button" onClick={onChangeStorage} className={`${btn} btn-fluent-glass`}><HardDrive className="w-3.5 h-3.5" />Đổi nơi lưu</button>}
          {storageKind === 'folder' && <button type="button" onClick={openFolder} className={`${btn} btn-fluent-glass`}><FolderOpen className="w-3.5 h-3.5" />Mở thư mục</button>}
          <button type="button" onClick={exportBackup} className={`${btn} btn-fluent-glass`}><Download className="w-3.5 h-3.5" />Xuất bản sao lưu</button>
          <button type="button" onClick={() => fileRef.current?.click()} className={`${btn} btn-fluent-glass`}><Upload className="w-3.5 h-3.5" />Khôi phục từ bản sao lưu</button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importBackup(f); }} />
        </div>
        <p className="text-[11px] text-[#8E8E93]">Khôi phục sẽ ghi đè dữ liệu hiện tại bằng dữ liệu trong tệp sao lưu.</p>
      </div>
    </div>
  );
}
