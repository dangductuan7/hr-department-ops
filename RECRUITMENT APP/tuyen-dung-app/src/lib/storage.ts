// Nơi lưu dữ liệu của ứng dụng – chỉ trên máy người dùng, không gửi lên máy chủ.
// 2 chế độ:
//  - "folder": ứng dụng máy tính (cài từ Claude desktop) – mỗi bảng dữ liệu là một tệp JSON trong thư mục người dùng chọn.
//  - "browser": dùng trong trình duyệt – dữ liệu nằm trong IndexedDB của trình duyệt này.
type Any = any;

export interface Backend {
  kind: 'folder' | 'browser' | 'cloud';
  label: string;
  read(name: string): Promise<Any>;
  write(name: string, data: Any): Promise<void>;
}

const cl: Any = (window as Any).claude;
export const desktopP: Promise<Any> = cl?.use ? cl.use('desktop').catch(() => null) : Promise.resolve(null);

// ---- Cấu hình chọn nơi lưu (ghi nhớ trên máy) ----
const CFG_KEY = 'tuyen-dung-app:storage';
export const CFG_FILE = '~/.ung-dung-tuyen-dung.json';
export interface StorageCfg { kind: 'folder' | 'browser'; path?: string }

export function readLocalCfg(): StorageCfg | null {
  try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch { return null; }
}
export function writeLocalCfg(c: StorageCfg | null) {
  try { c ? localStorage.setItem(CFG_KEY, JSON.stringify(c)) : localStorage.removeItem(CFG_KEY); } catch {}
}

// ---- Thư mục trên máy (ứng dụng máy tính) ----
export function folderBackend(fs: Any, root: string): Backend {
  const file = (n: string) => `${root.replace(/[\\/]+$/, '')}/${n.replace(/[^A-Za-z0-9_-]/g, '_')}.json`;
  return {
    kind: 'folder',
    label: root,
    async read(n) {
      let raw: string;
      try { raw = await fs.readFile(file(n), 'utf8'); }
      catch (e: Any) { if (String(e?.message || '').startsWith('ENOENT')) return undefined; throw e; }
      try { return JSON.parse(raw); }
      catch {
        // Tệp hỏng (ví dụ máy tắt khi đang ghi): dùng bản .bak gần nhất
        return JSON.parse(await fs.readFile(file(n) + '.bak', 'utf8'));
      }
    },
    async write(n, data) {
      // Ghi tệp tạm rồi đổi tên để không hỏng dữ liệu khi máy tắt giữa chừng
      const f = file(n);
      await fs.writeFile(f + '.tmp', JSON.stringify(data, null, 1), 'utf8');
      if (await fs.exists(f)) await fs.copyFile(f, f + '.bak').catch(() => {});
      await fs.rename(f + '.tmp', f);
    },
  };
}

// ---- Cơ sở dữ liệu của artifact trên claude.ai ----
// Bảng dạng danh sách: mỗi phần tử là một document (giới hạn 256 KiB/document); bảng cài đặt: một document.
const safeId = (id: string) => String(id).replace(/[^A-Za-z0-9_\-.~:@+]/g, '_').slice(0, 200) || 'x';
export function cloudBackend(db: Any): Backend {
  const last: Record<string, Map<string, string>> = {};
  const isDoc = (n: string) => n.startsWith('settings_');
  const docPath = (n: string) => `settings/${n.slice('settings_'.length)}`;
  return {
    kind: 'cloud',
    label: 'Cơ sở dữ liệu của artifact trên claude.ai',
    async read(n) {
      if (isDoc(n)) {
        const s = await db.doc(docPath(n)).get();
        return s.exists ? s.data() : undefined;
      }
      const snap = await db.collection(n).limit(1000).get();
      // Thứ tự hiển thị do từng phân hệ tự sắp (theo mã, ngày)
      const items = snap.docs.map((d: Any) => { const v = { ...d.data() }; const id = v._id || d.id; delete v._id; return { ...v, id }; });
      last[n] = new Map(items.map((x: Any) => [String(x.id), JSON.stringify(x)]));
      return snap.empty ? undefined : items;
    },
    async write(n, data) {
      if (isDoc(n)) return db.doc(docPath(n)).set(JSON.parse(JSON.stringify(data ?? {})));
      const prev = last[n] || new Map();
      const next = new Map<string, string>();
      const list: Any[] = Array.isArray(data) ? data : [];
      for (const x of list) {
        const id = String(x.id);
        const j = JSON.stringify(x);
        next.set(id, j);
        if (prev.get(id) === j) continue;
        const body = JSON.parse(j);
        delete body.id;
        await db.doc(`${n}/${safeId(id)}`).set({ ...body, _id: id });
      }
      for (const id of prev.keys()) if (!next.has(id)) await db.doc(`${n}/${safeId(id)}`).delete();
      last[n] = next;
    },
  };
}

// ---- IndexedDB (trình duyệt) ----
function idb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open('ung-dung-tuyen-dung', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export function browserBackend(): Backend {
  const dbp = idb();
  const tx = async (mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest) => {
    const db = await dbp;
    return new Promise<Any>((res, rej) => {
      const q = fn(db.transaction('kv', mode).objectStore('kv'));
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
  };
  return {
    kind: 'browser',
    label: 'Bộ nhớ của trình duyệt này',
    read: (n) => tx('readonly', (s) => s.get(n)),
    write: (n, d) => tx('readwrite', (s) => s.put(JSON.parse(JSON.stringify(d)), n)),
  };
}

// Tất cả bảng dữ liệu của ứng dụng (dùng khi đổi nơi lưu, sao lưu)
export const TABLES = ['jobs', 'cands', 'chans', 'emails', 'publogs', 'settings_admin', 'settings_mailbox', 'settings_drive', 'settings_jd_import', 'settings_brand', 'settings_profile'];

// Sao lưu mỗi ngày một lần vào <thư mục>/sao-luu/YYYY-MM-DD, giữ 30 bản gần nhất (bản cũ chuyển vào Thùng rác)
export async function dailyBackup(desktop: Any, root: string) {
  const { fs, shell } = desktop;
  const base = root.replace(/[\\/]+$/, '') + '/sao-luu';
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dir = `${base}/${day}`;
  if (await fs.exists(dir)) return;
  await fs.mkdir(dir, { recursive: true });
  for (const t of TABLES) {
    const f = `${root.replace(/[\\/]+$/, '')}/${t}.json`;
    if (await fs.exists(f)) await fs.copyFile(f, `${dir}/${t}.json`);
  }
  const days = (await fs.readdir(base)).filter((e: Any) => e.isDirectory && /^\d{4}-\d{2}-\d{2}$/.test(e.name)).map((e: Any) => e.name).sort();
  for (const old of days.slice(0, Math.max(0, days.length - 30))) await shell?.trashItem(`${base}/${old}`).catch(() => {});
}
