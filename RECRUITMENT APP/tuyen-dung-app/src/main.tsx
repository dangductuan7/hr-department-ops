import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { StorageSetup } from './components/StorageSetup';
import { Backend, CFG_FILE, browserBackend, dailyBackup, desktopP, folderBackend, readLocalCfg } from './lib/storage';
import { currentBackend, flush, initStore, snapshot } from './lib/store';
import './index.css';
import { installApiShim } from './lib/api';
import { saveFile, toast } from './lib/runtime';

// 1. Các lệnh /api/... chạy bằng AI Claude của artifact
installApiShim();

// 2. alert/confirm bị chặn trong artifact: alert → thông báo nổi; confirm → đồng ý và báo lại
window.alert = (m?: any) => toast(String(m ?? ''));
window.confirm = (m?: any) => {
  toast('Đã thực hiện: ' + String(m ?? '').replace(/^Bạn có chắc( chắn)? (muốn )?/i, ''));
  return true;
};

// 2b. Sao chép: nếu trình xem chặn quyền bộ nhớ tạm thì dùng cách dự phòng, không để lỗi văng ra
if (navigator.clipboard) {
  const orig = navigator.clipboard.writeText?.bind(navigator.clipboard);
  const fallback = (t: string) => {
    const ta = document.createElement('textarea');
    ta.value = t; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    if (!ok) toast('Trình xem không cho phép sao chép tự động. Hãy chọn nội dung và nhấn Ctrl+C.');
  };
  try {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      configurable: true,
      value: (t: string) => (orig ? orig(t) : Promise.reject()).catch(() => fallback(String(t))),
    });
  } catch {}
}

// 3. Tải tệp (PNG banner, Excel, TXT) qua năng lực downloads thay cho thẻ <a download>
document.addEventListener(
  'click',
  (e) => {
    const a = (e.target as HTMLElement)?.closest?.('a[download]') as HTMLAnchorElement | null;
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (!/^(blob:|data:)/.test(href)) return;
    e.preventDefault();
    e.stopPropagation();
    fetch(href)
      .then((r) => r.blob())
      .then((b) => saveFile(a.getAttribute('download') || 'tep-tai-ve', b))
      .catch(() => toast('Không tải được tệp.'));
  },
  true
);

// Thẻ <a> tạo bằng mã rồi gọi .click() (không nằm trong trang) không phát sự kiện lên document
const origClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
  const href = this.getAttribute('href') || '';
  if (this.hasAttribute('download') && /^(blob:|data:)/.test(href)) {
    fetch(href)
      .then((r) => r.blob())
      .then((b) => saveFile(this.getAttribute('download') || 'tep-tai-ve', b))
      .catch(() => toast('Không tải được tệp.'));
    return;
  }
  return origClick.call(this);
};

// 4. Biểu tượng riêng của ứng dụng máy tính
function drawIcon() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, '#0A84FF'); gr.addColorStop(1, '#5856D6');
  g.fillStyle = gr; g.beginPath(); (g as any).roundRect(8, 8, 240, 240, 56); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(128, 98, 38, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(128, 196, 70, 44, 0, Math.PI, 0); g.fill();
  return c.toDataURL('image/png');
}

// 5. Khởi động: xác định nơi lưu dữ liệu, chưa có thì hỏi người dùng
function Root() {
  const [phase, setPhase] = useState<'loading' | 'setup' | 'app'>('loading');
  const [desktop, setDesktop] = useState<any>(null);
  const [savedPath, setSavedPath] = useState<string | undefined>();
  const [changing, setChanging] = useState(false);
  const [gen, setGen] = useState(0);

  useEffect(() => {
    (async () => {
      const d = await desktopP;
      setDesktop(d);
      const cfg = readLocalCfg();
      try {
        if (d?.fs) {
          d.app?.dock?.setIcon(drawIcon()).catch(() => {});
          setSavedPath(cfg?.path);
          // Chỉ đọc tệp khi quyền đã có sẵn: không bật hộp thoại xin quyền lúc vừa mở
          const st = await d.permissions.state('full-access').catch(() => 'unavailable');
          if (st === 'granted') {
            const f = await d.fs.readFile(CFG_FILE, 'utf8').then(JSON.parse).catch(() => cfg);
            if (f?.path && (await d.fs.exists(f.path))) {
              await initStore(folderBackend(d.fs, f.path));
              dailyBackup(d, f.path).catch(() => {});
              return setPhase('app');
            }
            setSavedPath(f?.path);
          }
        } else if (cfg?.kind === 'browser') {
          await initStore(browserBackend());
          return setPhase('app');
        }
      } catch {}
      setPhase('setup');
    })();
  }, []);

  async function ready(b: Backend, mode: 'keep' | 'copy') {
    if (changing && mode === 'copy' && currentBackend()) {
      await flush();
      const snap = snapshot();
      for (const [t, v] of Object.entries(snap)) if (v !== undefined) await b.write(t, v);
    }
    await initStore(b);
    if (b.kind === 'folder' && desktop?.fs) dailyBackup(desktop, b.label).catch(() => {});
    setChanging(false);
    setGen((g) => g + 1);
    setPhase('app');
  }

  if (phase === 'loading') return <div className="min-h-[100dvh] fluent-ambient-bg flex items-center justify-center text-sm text-[#8E8E93]">Đang mở dữ liệu…</div>;
  if (phase === 'setup' || changing)
    return (
      <StorageSetup
        desktop={desktop}
        savedPath={changing ? currentBackend()?.label : savedPath}
        current={changing ? currentBackend() : null}
        onReady={ready}
        onCancel={changing ? () => setChanging(false) : undefined}
      />
    );
  return <App key={gen} storageLabel={currentBackend()?.label || ''} storageKind={currentBackend()?.kind || 'browser'} onChangeStorage={() => setChanging(true)} />;
}

createRoot(document.getElementById('root')!).render(<Root />);
