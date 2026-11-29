import React, { useEffect, useState } from 'react';
import { FolderOpen, MonitorDown, Globe, HardDrive, ArrowLeft, AlertCircle } from 'lucide-react';
import { Backend, CFG_FILE, browserBackend, folderBackend, writeLocalCfg } from '../lib/storage';

type Any = any;
const DEFAULT_DIR = '~/Documents/Ung dung tuyen dung';
const PRESETS = [
  { label: 'Thư mục Tài liệu', path: '~/Documents/Ung dung tuyen dung' },
  { label: 'Màn hình nền', path: '~/Desktop/Ung dung tuyen dung' },
];

const errText = (e: Any) => {
  const m = String(e?.message || e || '');
  if (m.startsWith('EPERM')) return 'Ứng dụng chưa được phép đọc, ghi tệp trên máy. Bấm "Mở quyền của ứng dụng" để cho phép.';
  if (m.startsWith('EACCES')) return 'Hệ điều hành không cho ghi vào thư mục này. Chọn thư mục khác.';
  if (m.startsWith('ENOTSUP')) return 'Cửa sổ ứng dụng đang ẩn. Mở cửa sổ rồi bấm lại.';
  return 'Không dùng được thư mục này: ' + m;
};

export function StorageSetup({
  desktop, savedPath, current, onReady, onCancel,
}: {
  desktop: Any;
  savedPath?: string;
  current?: Backend | null;
  onReady: (b: Backend, mode: 'keep' | 'copy') => void;
  onCancel?: () => void;
}) {
  const [path, setPath] = useState(savedPath || DEFAULT_DIR);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [denied, setDenied] = useState(false);
  const [installState, setInstallState] = useState<string>('unavailable');
  const [existing, setExisting] = useState<Backend | null>(null);
  const isApp = !!desktop?.fs;

  useEffect(() => {
    desktop?.install?.state().then(setInstallState).catch(() => {});
  }, [desktop]);

  async function chooseFolder() {
    setBusy(true); setErr(''); setDenied(false);
    try {
      const p = path.trim() || DEFAULT_DIR;
      await desktop.fs.mkdir(p, { recursive: true });
      const b = folderBackend(desktop.fs, p);
      // Kiểm tra ghi được thật
      await desktop.fs.writeFile(`${p.replace(/[\\/]+$/, '')}/.kiem-tra-ghi`, String(Date.now()), 'utf8');
      await desktop.fs.rm(`${p.replace(/[\\/]+$/, '')}/.kiem-tra-ghi`).catch(() => {});
      await desktop.fs.writeFile(CFG_FILE, JSON.stringify({ kind: 'folder', path: p }), 'utf8');
      writeLocalCfg({ kind: 'folder', path: p });
      const hasData = await desktop.fs.exists(`${p.replace(/[\\/]+$/, '')}/jobs.json`);
      if (current && hasData && current.label !== p) return setExisting(b);
      onReady(b, current ? 'copy' : 'keep');
    } catch (e: Any) {
      setErr(errText(e));
      if (String(e?.message || '').startsWith('EPERM')) setDenied(true);
    } finally {
      setBusy(false);
    }
  }

  function chooseBrowser() {
    writeLocalCfg({ kind: 'browser' });
    onReady(browserBackend(), current ? 'copy' : 'keep');
  }

  async function install() {
    setErr('');
    try {
      const r = await desktop.install.request();
      if (r === 'installed') setErr('Đã cài. Mở ứng dụng "Ứng dụng Tuyển dụng" vừa cài rồi chọn thư mục lưu dữ liệu.');
      else if (r === 'failed' || r === 'unavailable') setErr('Chưa cài được ứng dụng. Thử lại từ menu của artifact trong Claude desktop.');
    } catch (e: Any) {
      setErr('Chưa cài được ứng dụng: ' + (e?.message || e));
    }
  }

  const card = 'glass-panel rounded-[22px] p-5 space-y-3';
  const btn = 'h-10 px-5 rounded-full text-sm font-semibold cursor-pointer disabled:opacity-60 inline-flex items-center gap-2';

  return (
    <div className="min-h-[100dvh] w-full fluent-ambient-bg text-[#1C1C1E] dark:text-white flex items-start sm:items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-xl space-y-4 py-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-[#007AFF] to-[#5856D6] text-white flex items-center justify-center shrink-0"><HardDrive className="w-6 h-6" /></div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{current ? 'Đổi nơi lưu dữ liệu' : 'Chọn nơi lưu dữ liệu'}</h1>
            <p className="text-sm text-[#8E8E93]">Ứng dụng Tuyển dụng lưu mọi dữ liệu trên máy của bạn, không gửi lên máy chủ.</p>
          </div>
        </div>

        {existing ? (
          <div className={card}>
            <p className="text-sm">Thư mục <b className="break-all">{existing.label}</b> đã có dữ liệu của ứng dụng. Bạn muốn:</p>
            <div className="flex flex-wrap gap-2">
              <button className={`${btn} btn-fluent-primary`} onClick={() => onReady(existing, 'keep')}>Dùng dữ liệu có sẵn trong thư mục</button>
              <button className={`${btn} btn-fluent-glass`} onClick={() => onReady(existing, 'copy')}>Chép dữ liệu hiện tại sang (ghi đè)</button>
            </div>
          </div>
        ) : isApp ? (
          <div className={card}>
            <div className="flex items-center gap-2 font-semibold"><FolderOpen className="w-4 h-4 text-[#007AFF]" />Thư mục lưu trên máy</div>
            <label className="block text-xs text-[#8E8E93]" htmlFor="store-path">Đường dẫn thư mục (ký hiệu ~ là thư mục người dùng)</label>
            <input
              id="store-path"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') chooseFolder(); }}
              className="w-full px-3.5 py-2.5 neumorphic-inset rounded-[12px] font-mono text-sm focus:outline-none"
              spellCheck={false}
            />
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button key={p.path} type="button" onClick={() => setPath(p.path)} className="text-xs px-3 py-1.5 rounded-full btn-fluent-glass cursor-pointer">{p.label}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button className={`${btn} btn-fluent-primary`} disabled={busy} onClick={chooseFolder}>{busy ? 'Đang kiểm tra…' : 'Lưu dữ liệu tại đây'}</button>
              {denied && (
                <button className={`${btn} btn-fluent-glass`} onClick={() => desktop.permissions.manage().catch(() => {})}>Mở quyền của ứng dụng</button>
              )}
            </div>
            <p className="text-xs text-[#8E8E93]">Lần đầu, Claude sẽ hỏi bạn cho phép ứng dụng đọc, ghi tệp trên máy. Mỗi loại dữ liệu là một tệp JSON trong thư mục này, có thể sao lưu bằng cách chép cả thư mục.</p>
          </div>
        ) : (
          <>
            <div className={card}>
              <div className="flex items-center gap-2 font-semibold"><MonitorDown className="w-4 h-4 text-[#007AFF]" />Cài thành ứng dụng máy tính (khuyên dùng)</div>
              <p className="text-sm text-[#3C3C43] dark:text-[#EBEBF5]">Dữ liệu được lưu vào một thư mục bạn chọn trên máy. Cần ứng dụng Claude desktop.</p>
              {installState === 'available' ? (
                <button className={`${btn} btn-fluent-primary`} onClick={install}>Cài đặt ứng dụng</button>
              ) : installState === 'installed' ? (
                <p className="text-sm font-semibold">Máy này đã cài ứng dụng. Hãy mở ứng dụng "Ứng dụng Tuyển dụng" để dùng với thư mục trên máy.</p>
              ) : (
                <p className="text-sm text-[#8E8E93]">Mở trang này trong Claude desktop, rồi chọn "Cài đặt thành ứng dụng" (Install as app) trong menu của artifact.</p>
              )}
            </div>
            <div className={card}>
              <div className="flex items-center gap-2 font-semibold"><Globe className="w-4 h-4 text-[#34C759]" />Dùng ngay trong trình duyệt</div>
              <p className="text-sm text-[#3C3C43] dark:text-[#EBEBF5]">Dữ liệu nằm trong bộ nhớ của trình duyệt này. Xóa dữ liệu duyệt web sẽ mất dữ liệu, nên thường xuyên xuất bản sao lưu.</p>
              <button className={`${btn} btn-fluent-glass`} onClick={chooseBrowser}>Dùng trong trình duyệt</button>
            </div>
          </>
        )}

        {err && (
          <div className="flex gap-2 items-start p-3 rounded-[14px] bg-[#FF9500]/12 text-sm"><AlertCircle className="w-4 h-4 text-[#FF9500] shrink-0 mt-0.5" /><span>{err}</span></div>
        )}
        {onCancel && (
          <button className="text-sm text-[#007AFF] inline-flex items-center gap-1 cursor-pointer" onClick={onCancel}><ArrowLeft className="w-4 h-4" />Quay lại ứng dụng</button>
        )}
      </div>
    </div>
  );
}
