// Năng lực của artifact claude.ai: sample (AI), downloads (lưu tệp), mcp (Google Drive). Dữ liệu lưu cục bộ, xem storage.ts.
// Mỗi năng lực có thể vắng mặt (null) – giao diện phải chạy được khi không có.

type Any = any;
const cl: Any = (window as Any).claude;

const use = (name: string): Promise<Any> =>
  cl?.use ? cl.use(name).catch(() => null) : Promise.resolve(null);

export const caps = {
  sample: use('sample'),
  downloads: use('downloads'),
  mcp: use('mcp'),
};

// Thông báo nhỏ thay cho alert() (alert bị chặn trong artifact)
export function toast(msg: string) {
  let el = document.getElementById('app-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'app-toast';
    el.setAttribute(
      'style',
      'position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9999;max-width:380px;background:#1C1C1E;color:#fff;padding:12px 16px;border-radius:14px;font:14px/1.45 -apple-system,"Plus Jakarta Sans",sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.25)'
    );
    document.body.appendChild(el);
  }
  el.textContent = String(msg);
  el.style.display = 'block';
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout((toast as Any).t);
  (toast as Any).t = setTimeout(() => (el!.style.display = 'none'), 4200);
}

// Lưu tệp qua năng lực downloads (thẻ <a download> bị chặn trong artifact)
export async function saveFile(filename: string, data: Blob | string) {
  const d = await caps.downloads;
  if (!d) {
    toast('Trình xem này không cho phép tải tệp.');
    return;
  }
  try {
    await d.save({ filename, data });
    toast(`Đã xuất tệp ${filename}`);
  } catch (e: Any) {
    if (e?.code !== 'declined') toast('Không tải được tệp.');
  }
}

// Hộp xác nhận trong trang (confirm() của trình duyệt bị chặn trong artifact). Trả về true khi người dùng bấm "Đồng ý".
export function askConfirm(message: string, okLabel = 'Xóa'): Promise<boolean> {
  return new Promise((resolve) => {
    const bg = document.createElement('div');
    bg.setAttribute('role', 'dialog');
    bg.className = 'anim-dialog';
    bg.setAttribute('aria-modal', 'true');
    bg.setAttribute('style', 'position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px');
    const box = document.createElement('div');
    box.setAttribute('style', 'max-width:420px;width:100%;background:#fff;color:#1C1C1E;border-radius:18px;padding:20px;font:14px/1.5 -apple-system,"Plus Jakarta Sans",sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.2)');
    const p = document.createElement('p');
    p.textContent = message;
    p.setAttribute('style', 'margin:0 0 16px');
    const row = document.createElement('div');
    row.setAttribute('style', 'display:flex;gap:8px;justify-content:flex-end');
    const mk = (label: string, primary: boolean, val: boolean) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.setAttribute('style', `padding:8px 16px;border-radius:999px;border:0;font-weight:600;cursor:pointer;${primary ? 'background:#FF3B30;color:#fff' : 'background:#F2F2F7;color:#1C1C1E'}`);
      b.onclick = () => { done(val); };
      return b;
    };
    const cancel = mk('Hủy', false, false);
    row.append(cancel, mk(okLabel, true, true));
    box.append(p, row);
    bg.append(box);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } };
    function done(v: boolean) { window.removeEventListener('keydown', onKey, true); bg.remove(); resolve(v); }
    bg.onclick = (e) => { if (e.target === bg) done(false); };
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(bg);
    cancel.focus();
  });
}
