// SEICO Recruitment app – lớp kết nối dữ liệu trên máy tính.
// Thay cơ sở dữ liệu trên máy chủ Claude bằng tệp JSON trong thư mục APP-DATA,
// và thay việc quét Google Drive bằng quét thư mục CV trên ổ D.
// Chỉ chạy trong cửa sổ ứng dụng đã cài từ Claude desktop (khả năng `desktop`).

const SEP = "\\";
const ROOT = "D:\\A - DATA\\00 - WORK\\O - SEICO-APP";
const DATA_DIR = ROOT + SEP + "APP-DATA";
const DB_DIR = DATA_DIR + SEP + "db";
const BACKUP_DIR = DATA_DIR + SEP + "backup";
const CV_ROOT_REL = "Recruitment\\DOCUMENT\\Curriculum Vitae";
const CV_ROOT = ROOT + SEP + CV_ROOT_REL;
const LOCAL_PREFIX = "local:";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const KEEP_BACKUPS = 30;
const SUPPORTED = { ".pdf": "application/pdf", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document" };

const lower = (s) => String(s).toLowerCase();
const norm = (p) => lower(String(p).replace(/\//g, SEP)).replace(/\\+$/, "");
const inside = (p, dir) => { const a = norm(p), b = norm(dir); return a === b || a.startsWith(b + SEP); };
function guard(p, dir) {
  if (String(p).split(/[\\/]/).includes("..") || !inside(p, dir)) throw Object.assign(new Error("Đường dẫn nằm ngoài phạm vi cho phép: " + p), { code: "out_of_scope" });
  return p;
}
const extOf = (name) => { const i = name.lastIndexOf("."); return i < 0 ? "" : lower(name.slice(i)); };
const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
const today = () => { const d = new Date(); const z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

// ---------- Màn chắn: hiện khi chưa mở đúng ứng dụng hoặc chưa cấp quyền ----------
let veil = null;
function showVeil(title, text, buttons = []) {
  if (!veil) {
    veil = document.createElement("div");
    veil.setAttribute("style", "position:fixed;inset:0;z-index:10000;background:rgba(242,242,247,.97);display:flex;align-items:center;justify-content:center;padding:24px;font:15px/1.55 -apple-system,'Plus Jakarta Sans',sans-serif;color:#1C1C1E");
    (document.body || document.documentElement).appendChild(veil);
  }
  veil.textContent = "";
  const box = document.createElement("div");
  box.setAttribute("style", "max-width:520px;background:#fff;border-radius:20px;padding:28px;box-shadow:0 12px 40px rgba(0,0,0,.12)");
  const h = document.createElement("h2"); h.textContent = title; h.setAttribute("style", "margin:0 0 10px;font-size:20px");
  const p = document.createElement("p"); p.textContent = text; p.setAttribute("style", "margin:0 0 18px;color:#3C3C43;white-space:pre-line");
  box.append(h, p);
  for (const b of buttons) {
    const el = document.createElement("button");
    el.textContent = b.label;
    el.setAttribute("style", "margin-right:8px;padding:10px 18px;border:0;border-radius:999px;background:#007AFF;color:#fff;font-weight:600;cursor:pointer");
    el.onclick = b.onClick;
    box.append(el);
  }
  veil.append(box);
}
function hideVeil() { if (veil) { veil.remove(); veil = null; } }

let noticeEl = null;
function notice(text) {
  if (!noticeEl) {
    noticeEl = document.createElement("div");
    noticeEl.setAttribute("style", "position:fixed;left:16px;bottom:16px;z-index:9998;max-width:460px;background:#1C1C1E;color:#fff;padding:12px 16px;border-radius:14px;font:13px/1.5 -apple-system,sans-serif;white-space:pre-line;cursor:pointer");
    noticeEl.title = "Bấm để đóng";
    noticeEl.onclick = () => { noticeEl.remove(); noticeEl = null; };
    document.body.appendChild(noticeEl);
  }
  noticeEl.textContent = text;
}

function drawIcon() {
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 256, 256); grad.addColorStop(0, "#018377"); grad.addColorStop(1, "#06423A");
  g.fillStyle = grad; g.beginPath(); g.roundRect(8, 8, 240, 240, 52); g.fill();
  g.fillStyle = "#fff"; g.font = "bold 92px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("TD", 128, 120);
  g.font = "600 30px sans-serif"; g.fillText("SEICO", 128, 196);
  return c.toDataURL("image/png");
}

// ---------- Lưu trữ cục bộ, cùng giao diện với cơ sở dữ liệu cũ ----------
function createLocalDb(fs, shell) {
  const cols = new Map();          // tên bộ sưu tập -> Map(id -> dữ liệu)
  const loading = new Map();
  const colListeners = new Map();  // tên -> Set(callback)
  const docListeners = new Map();  // "bst/id" -> Set(callback)
  const saveTimers = new Map();
  const notifyTimers = new Map();
  const fileOf = (col) => guard(DB_DIR + SEP + col.replace(/[^A-Za-z0-9_-]/g, "_") + ".json", DB_DIR);

  async function load(col) {
    if (cols.has(col)) return cols.get(col);
    if (!loading.has(col)) loading.set(col, (async () => {
      const f = fileOf(col);
      let map = new Map();
      if (await fs.exists(f)) {
        const raw = await fs.readFile(f, "utf8");
        try { map = new Map(Object.entries(JSON.parse(raw || "{}"))); }
        catch {
          const bak = f + ".bak";
          if (await fs.exists(bak)) {
            map = new Map(Object.entries(JSON.parse(await fs.readFile(bak, "utf8") || "{}")));
            notice(`Tệp ${col}.json bị lỗi định dạng, đã dùng bản sao gần nhất (${col}.json.bak).`);
          } else throw new Error(`Tệp dữ liệu ${col}.json bị lỗi định dạng và không có bản sao.`);
        }
      }
      cols.set(col, map);
      return map;
    })());
    return loading.get(col);
  }

  function scheduleSave(col) {
    clearTimeout(saveTimers.get(col));
    saveTimers.set(col, setTimeout(async () => {
      const f = fileOf(col), tmp = f + ".tmp";
      const body = JSON.stringify(Object.fromEntries(cols.get(col) || []), null, 2);
      try {
        await fs.writeFile(tmp, body, "utf8");
        if (await fs.exists(f)) await fs.copyFile(f, f + ".bak");
        await fs.rename(tmp, f);
      } catch (e) { notice(`Không lưu được ${col}.json: ${e.message}`); }
    }, 400));
  }

  function notify(col) {
    clearTimeout(notifyTimers.get(col));
    notifyTimers.set(col, setTimeout(() => {
      const map = cols.get(col) || new Map();
      const snap = { docs: [...map.entries()].map(([id, d]) => ({ id, data: () => clone(d) })) };
      for (const cb of colListeners.get(col) || []) try { cb(snap); } catch (e) { console.warn(e); }
      for (const [key, set] of docListeners) {
        if (!key.startsWith(col + "/")) continue;
        const id = key.slice(col.length + 1);
        const s = { exists: map.has(id), data: () => clone(map.get(id)) };
        for (const cb of set) try { cb(s); } catch (e) { console.warn(e); }
      }
    }, 0));
  }

  const split = (path) => { const i = path.indexOf("/"); return [path.slice(0, i), path.slice(i + 1)]; };
  const addListener = (store, key, cb) => { if (!store.has(key)) store.set(key, new Set()); store.get(key).add(cb); return () => store.get(key)?.delete(cb); };

  function collection(name, lim) {
    return {
      limit: (n) => collection(name, n),
      onSnapshot(cb, onErr) {
        const off = addListener(colListeners, name, lim ? (s) => cb({ docs: s.docs.slice(-lim) }) : cb);
        load(name).then(() => notify(name), (e) => { notice(e.message); onErr && onErr(e); });
        return off;
      },
    };
  }
  function doc(path) {
    const [col, id] = split(path);
    return {
      async set(data) { const m = await load(col); m.set(id, clone(data)); notify(col); scheduleSave(col); },
      async delete() { const m = await load(col); m.delete(id); notify(col); scheduleSave(col); },
      onSnapshot(cb, onErr) {
        const off = addListener(docListeners, path, cb);
        load(col).then(() => notify(col), (e) => { notice(e.message); onErr && onErr(e); });
        return off;
      },
    };
  }
  async function dailyBackup() {
    const dir = guard(BACKUP_DIR + SEP + today(), BACKUP_DIR);
    if (!(await fs.exists(dir))) {
      await fs.mkdir(dir, { recursive: true });
      for (const e of await fs.readdir(DB_DIR)) if (e.isFile && e.name.endsWith(".json")) await fs.copyFile(DB_DIR + SEP + e.name, dir + SEP + e.name);
    }
    const days = (await fs.readdir(BACKUP_DIR)).filter((e) => e.isDirectory && /^\d{4}-\d{2}-\d{2}$/.test(e.name)).map((e) => e.name).sort();
    for (const old of days.slice(0, Math.max(0, days.length - KEEP_BACKUPS))) await shell.trashItem(guard(BACKUP_DIR + SEP + old, BACKUP_DIR)).catch(() => {});
  }
  return { collection, doc, load, dailyBackup };
}

// ---------- Quét thư mục CV, cùng giao diện với công cụ Google Drive cũ ----------
function createLocalMcp(fs, shell, db, readFileText, getSample) {
  const toRel = (id) => (String(id).startsWith(LOCAL_PREFIX) ? String(id).slice(LOCAL_PREFIX.length) : CV_ROOT_REL);
  const absOf = (rel) => guard(ROOT + SEP + rel, CV_ROOT);
  let dedupeDone = false;

  async function walk(rel, depth, out) {
    for (const e of await fs.readdir(absOf(rel))) {
      const r = rel + SEP + e.name;
      if (e.isDirectory) { if (!/archive|luu tru|lưu trữ/i.test(e.name) && depth < 4) await walk(r, depth + 1, out); }
      else if (e.isFile && SUPPORTED[extOf(e.name)] && !e.name.startsWith("~$")) out.push(r);
    }
    return out;
  }
  async function sha256(bytes) {
    const h = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  // CV trùng: cùng nội dung đến từng byte. Giữ 1 tệp, chuyển các tệp còn lại vào Thùng rác.
  async function removeDuplicates() {
    const files = await walk(CV_ROOT_REL, 0, []);
    const bySize = new Map();
    for (const rel of files) { const st = await fs.stat(absOf(rel)); if (!bySize.has(st.size)) bySize.set(st.size, []); bySize.get(st.size).push(rel); }
    const cands = await db.load("cands");
    const imported = new Set([...cands.values()].map((c) => c.driveFileId).filter(Boolean));
    const trashed = [];
    for (const group of bySize.values()) {
      if (group.length < 2) continue;
      const byHash = new Map();
      for (const rel of group) { const h = await sha256(await fs.readFile(absOf(rel))); if (!byHash.has(h)) byHash.set(h, []); byHash.get(h).push(rel); }
      for (const same of byHash.values()) {
        if (same.length < 2) continue;
        same.sort((a, b) => (imported.has(LOCAL_PREFIX + b) - imported.has(LOCAL_PREFIX + a)) || a.length - b.length || a.localeCompare(b));
        for (const rel of same.slice(1)) {
          try { await shell.trashItem(absOf(rel)); trashed.push(`${rel.split(SEP).pop()} (trùng với ${same[0].split(SEP).pop()})`); }
          catch (e) { trashed.push(`${rel.split(SEP).pop()}: không chuyển được vào Thùng rác (${e.message})`); }
        }
      }
    }
    if (trashed.length) notice(`Đã chuyển ${trashed.length} CV trùng vào Thùng rác:\n• ` + trashed.join("\n• "));
  }
  async function isCv(text, name) {
    const s = await getSample();
    if (!s) return true;
    try {
      const r = await s.json(`Văn bản dưới đây (tệp "${name}") có phải là CV hoặc hồ sơ xin việc của một ứng viên không? Trả về DUY NHẤT JSON {"isCv": boolean}.\n"""${text.slice(0, 3000)}"""`, { modelTier: "quick" });
      return r?.isCv !== false;
    } catch { return true; }
  }

  async function callTool(server, tool, args = {}) {
    if (tool === "search_files") {
      const m = /parentId\s*=\s*'([^']*)'/.exec(args.query || "");
      const rel = toRel(m ? m[1] : "");
      if (rel === CV_ROOT_REL && !dedupeDone) { dedupeDone = true; await removeDuplicates(); setTimeout(() => (dedupeDone = false), 60000); }
      const files = [];
      for (const e of await fs.readdir(absOf(rel))) {
        const r = rel + SEP + e.name;
        if (e.isDirectory) files.push({ id: LOCAL_PREFIX + r, title: e.name, mimeType: FOLDER_MIME });
        else if (e.isFile && SUPPORTED[extOf(e.name)] && !e.name.startsWith("~$")) files.push({ id: LOCAL_PREFIX + r, title: e.name, mimeType: SUPPORTED[extOf(e.name)], viewUrl: "" });
      }
      return { payload: { files } };
    }
    if (tool === "read_file_content") {
      const rel = toRel(args.fileId);
      const name = rel.split(SEP).pop();
      const bytes = await fs.readFile(absOf(rel));
      const text = String(await readFileText(new File([bytes], name, { type: SUPPORTED[extOf(name)] || "" })) || "");
      if (text.trim().length >= 80 && !(await isCv(text, name))) return { payload: { fileContent: "" } };
      return { payload: { fileContent: text } };
    }
    throw Object.assign(new Error("Công cụ không hỗ trợ: " + tool), { code: "unsupported" });
  }
  return { callTool, openFile: async (id) => shell.openPath(absOf(toRel(id))) };
}

export { createLocalDb, createLocalMcp };

// ---------- Khởi động ----------
export function createLocalBridge({ readFileText }) {
  let resolveDb, resolveMcp;
  const db = new Promise((r) => (resolveDb = r));
  const mcp = new Promise((r) => (resolveMcp = r));
  const use = (n) => (window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
  const getSample = () => use("sample");

  async function start(desktop) {
    const { fs, shell } = desktop;
    if (!(await fs.exists(ROOT))) {
      return showVeil("Không tìm thấy thư mục dữ liệu", `Ứng dụng cần thư mục:\n${ROOT}\n\nHãy kiểm tra ổ D hoặc Google Drive cho máy tính đã đồng bộ xong chưa, rồi mở lại ứng dụng.`, [{ label: "Thử lại", onClick: () => location.reload() }]);
    }
    await fs.mkdir(DB_DIR, { recursive: true });
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    const local = createLocalDb(fs, shell);
    await local.dailyBackup().catch((e) => notice("Không tạo được bản sao lưu hôm nay: " + e.message));
    hideVeil();
    resolveDb(local);
    resolveMcp(createLocalMcp(fs, shell, local, readFileText, getSample));
  }

  // Chế độ xem thường trên claude.ai (không cài ứng dụng): dùng cơ sở dữ liệu của artifact và Google Drive
  async function startCloud() {
    const [cdb, cmcp] = await Promise.all([use("db"), use("mcp")]);
    hideVeil();
    resolveDb(cdb);
    resolveMcp(cmcp);
  }

  async function gate() {
    const desktop = await use("desktop");
    if (!desktop?.fs) return startCloud();
    desktop.app?.dock?.setIcon(drawIcon()).catch(() => {});
    const state = await desktop.permissions.state("full-access").catch(() => "unavailable");
    if (state === "granted") return start(desktop).catch((e) => showVeil("Lỗi khởi động", e.message, [{ label: "Thử lại", onClick: () => location.reload() }]));
    const ask = async () => {
      try {
        const r = await desktop.permissions.request(["full-access"]);
        if (r["full-access"] === "granted") return start(desktop);
        if (r["full-access"] === "denied") return showVeil("Chưa được cấp quyền", "Anh/chị đã từ chối quyền truy cập. Bấm nút dưới để mở lại phần cấp quyền.", [{ label: "Mở phần cấp quyền", onClick: () => desktop.permissions.manage().then(() => location.reload()).catch(() => {}) }]);
        showVeil("Chưa xác định được quyền", "Ứng dụng Claude đang đăng nhập hoặc đang chọn tổ chức khác. Chờ ít giây rồi thử lại.", [{ label: "Thử lại", onClick: () => location.reload() }]);
      } catch (e) { showVeil("Không cấp được quyền", e.message, [{ label: "Thử lại", onClick: () => location.reload() }]); }
    };
    if (state === "denied") return showVeil("Chưa được cấp quyền", "Ứng dụng cần quyền truy cập để đọc CV và lưu dữ liệu trong thư mục O - SEICO-APP.", [{ label: "Mở phần cấp quyền", onClick: () => desktop.permissions.manage().then(() => location.reload()).catch(() => {}) }]);
    if (state === "unavailable") return showVeil("Chưa xác định được quyền", "Ứng dụng Claude đang đăng nhập hoặc đang chọn tổ chức khác. Chờ ít giây rồi thử lại.", [{ label: "Thử lại", onClick: () => location.reload() }]);
    showVeil("Cấp quyền truy cập thư mục", `Ứng dụng sẽ:\n• Đọc CV trong ${CV_ROOT_REL}\n• Lưu dữ liệu ứng viên vào APP-DATA\n• Chuyển CV trùng vào Thùng rác\n\nỨng dụng không chạy lệnh và không đụng tới thư mục khác ngoài O - SEICO-APP.`, [{ label: "Cấp quyền", onClick: ask }]);
  }

  const boot = () => gate().catch((e) => showVeil("Lỗi khởi động", e.message, [{ label: "Thử lại", onClick: () => location.reload() }]));
  if (document.body) boot(); else document.addEventListener("DOMContentLoaded", boot);
  return { db, mcp };
}
