import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { browserBackend, cloudBackend } from './lib/storage';
import { currentBackend, initStore } from './lib/store';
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

// 4. Khởi động: dữ liệu lưu trong cơ sở dữ liệu của artifact trên claude.ai;
//    trình xem không có cơ sở dữ liệu (chưa đăng nhập, xem ngoài claude.ai) thì dùng bộ nhớ trình duyệt.
function Root() {
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const cl: any = (window as any).claude;
        const db = cl?.use ? await cl.use('db').catch(() => null) : null;
        await initStore(db ? cloudBackend(db) : browserBackend());
        setReady(true);
      } catch (e: any) {
        setErr(e?.message || String(e));
      }
    })();
  }, []);
  if (err) return <div className="min-h-[100dvh] fluent-ambient-bg flex items-center justify-center p-6 text-sm text-center">Không mở được dữ liệu: {err}. Tải lại trang để thử lại.</div>;
  if (!ready) return <div className="min-h-[100dvh] fluent-ambient-bg flex items-center justify-center text-sm text-[#8E8E93]">Đang mở dữ liệu…</div>;
  const b = currentBackend();
  return <App storageLabel={b?.label || ''} storageKind={b?.kind || 'browser'} onChangeStorage={() => {}} />;
}

createRoot(document.getElementById('root')!).render(<Root />);
