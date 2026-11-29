import React, { useRef, useState } from 'react';
import { FolderInput, FolderOpen, Square, CloudDownload } from 'lucide-react';
import { caps } from '../lib/runtime';
import { analyzeCv } from '../lib/api';
import { extractText } from '../lib/extract';
import { Candidate, JobPosition } from '../types';

type Any = any;
const GD = 'Google Drive';
// Lấy mã thư mục từ đường dẫn Google Drive (…/folders/<mã>) hoặc mã dán trực tiếp
export const folderIdOf = (v: string) => {
  const t = String(v || '').trim();
  const m = t.match(/folders\/([A-Za-z0-9_-]{10,})/) || t.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
  return m ? m[1] : /^[A-Za-z0-9_-]{10,}$/.test(t) ? t : '';
};
const FOLDER = 'application/vnd.google-apps.folder';
const AUTH_CODES = ['server_not_connected', 'needs_reauth', 'not_in_manifest', 'approval_required', 'blocked_by_policy'];
const MSG: Record<string, string> = {
  server_not_connected: 'Chưa có kết nối Google Drive: thêm Google Drive trong claude.ai → Cài đặt → Kết nối.',
  needs_reauth: 'Kết nối Google Drive đã hết hạn: kết nối lại trong claude.ai → Cài đặt → Kết nối.',
  not_in_manifest: 'Anh/chị chưa cho phép trang đọc Google Drive.',
  approval_required: 'Cần anh/chị cho phép trang đọc Google Drive; bấm lại để cấp quyền.',
  blocked_by_policy: 'Tổ chức đang chặn công cụ Google Drive cho trang này.',
  server_unavailable: 'Google Drive tạm thời không phản hồi, thử lại sau ít phút.',
  no_ai: 'AI chưa được cấp quyền cho trang này nên chưa chấm được CV.',
};

export interface DriveFolder { id: string; name: string; jobId: string }
export interface DriveConfig { rootId?: string; rootName?: string; folders: DriveFolder[]; lastSyncAt?: string; source?: 'local' | 'drive'; localDir?: string }

// Nguồn "thư mục trên máy tính": người dùng chọn thư mục bằng hộp chọn của trình duyệt.
// Tệp CV chỉ được đọc trong trình duyệt, không tải lên Google Drive hay máy chủ; chỉ lưu kết quả chấm.
const L = 'local:';
const CV_EXT = /\.(pdf|docx|txt)$/i;
const ARCHIVE = /archive|luu tru|lưu trữ/i;
async function fileKey(f: File & { webkitRelativePath?: string }) {
  const raw = `${f.webkitRelativePath || f.name}|${f.size}|${f.lastModified}`;
  try {
    const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    return L + [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return L + raw;
  }
}
interface ImportItem { key: string; title: string; folderId: string; folderName: string; jobId: string; read: () => Promise<string>; url?: string }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

// Chọn JD cho CV thuộc thư mục chưa gán JD
async function pickJob(text: string, jobs: JobPosition[]): Promise<JobPosition | null> {
  const sample = await caps.sample;
  if (!sample || !jobs.length) return null;
  try {
    const r = await sample.json(
      `Chọn MỘT vị trí phù hợp nhất với CV dưới đây trong danh sách vị trí đang tuyển. Chỉ dựa vào kinh nghiệm, chuyên môn trong CV. Trả về DUY NHẤT JSON {"jobId": string}.
Danh sách: ${JSON.stringify(jobs.map((j) => ({ jobId: j.id, title: j.title, department: j.department })))}
CV: """${text.slice(0, 6000)}"""`,
      { modelTier: 'quick' }
    );
    return jobs.find((j) => j.id === r?.jobId) || null;
  } catch {
    return null;
  }
}

export function DriveImportPanel({
  config, onUpdateConfig, jobs, candidates, onAddCandidate, makeCandidate,
}: {
  config: DriveConfig;
  onUpdateConfig: (c: DriveConfig) => void;
  jobs: JobPosition[];
  candidates: Candidate[];
  onAddCandidate: (c: Candidate) => void;
  makeCandidate: (analysis: Any, job: JobPosition, base: Any) => Candidate;
}) {
  const [msg, setMsg] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const stop = useRef(false);
  const source: 'local' | 'drive' = config.source === 'drive' ? 'drive' : 'local';
  const srcName = source === 'local' ? 'thư mục trên máy tính' : 'Google Drive';
  const imported = candidates.filter((c: Any) => c.driveFileId && String(c.driveFileId).startsWith(L) === (source === 'local')).length;
  const [picked, setPicked] = useState<File[]>([]);
  const [pickedName, setPickedName] = useState('');
  const pickRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(source === 'drive' && !config.rootId);
  const [link, setLink] = useState('');
  const rootOf = () => (source === 'local' ? pickedName : config.rootId || '');
  const onPick = (list: FileList | null) => {
    const all = Array.from(list || []) as (File & { webkitRelativePath?: string })[];
    const cvs = all.filter((f) => CV_EXT.test(f.name) && !f.name.startsWith('~$') && !(f.webkitRelativePath || '').split('/').slice(0, -1).some((d) => ARCHIVE.test(d)));
    const name = (all[0]?.webkitRelativePath || '').split('/')[0] || 'Thư mục đã chọn';
    setPicked(cvs);
    setPickedName(name);
    onUpdateConfig({ ...config, source: 'local', localDir: name });
    setMsg(cvs.length ? `Đã chọn thư mục "${name}": ${cvs.length} tệp CV (PDF, DOCX, TXT). Bấm "Nhập CV" để nạp.` : `Thư mục "${name}" không có tệp PDF, DOCX hoặc TXT.`);
  };
  const saveRoot = () => {
    const id = folderIdOf(link);
    if (!id) return setMsg('Đường dẫn chưa đúng. Dán đường dẫn thư mục Google Drive dạng https://drive.google.com/drive/folders/…');
    onUpdateConfig({ ...config, source: 'drive', rootId: id, folders: id === config.rootId ? config.folders : [] });
    setEditing(false); setLink(''); setMsg('Đã lưu thư mục CV. Bấm "Nhập CV" để nhập.');
  };

  const jobByName = (name: string) => jobs.find((j) => norm(name).includes(norm(j.title)) || norm(j.title).includes(norm(name)));

  // Thư mục trên máy: thư mục con trùng tên JD thì gán JD đó, không thì để AI chọn
  async function collectLocal(): Promise<ImportItem[]> {
    const out: ImportItem[] = [];
    for (const f of picked as (File & { webkitRelativePath?: string })[]) {
      const dirs = (f.webkitRelativePath || f.name).split('/').slice(0, -1);
      let jobId = '';
      for (let i = dirs.length - 1; i >= 1 && !jobId; i--) jobId = jobByName(dirs[i])?.id || '';
      const folderName = dirs[dirs.length - 1] || pickedName;
      out.push({ key: await fileKey(f), title: f.name, folderId: '', folderName, jobId, read: () => extractText(f) });
    }
    return out;
  }

  async function list(mcp: Any, query: string) {
    const out: Any[] = [];
    let tok: string | undefined;
    for (let k = 0; k < 30; k++) {
      const r = await mcp.callTool(GD, 'search_files', { query, excludeContentSnippets: true, pageSize: 100, ...(tok ? { pageToken: tok } : {}) });
      const p = r.payload || {};
      out.push(...(p.files || []));
      tok = p.nextPageToken;
      if (!tok) break;
    }
    return out;
  }

  // Liệt kê toàn bộ CV trong thư mục gốc và mọi thư mục con (bỏ qua thư mục lưu trữ)
  async function collect(mcp: Any) {
    const root = rootOf();
    const files: { file: Any; folder: DriveFolder }[] = [];
    const known = new Map((config.folders || []).map((f) => [f.id, f]));
    const seen: DriveFolder[] = [];
    const walk = async (id: string, name: string, inherited: string, depth: number) => {
      const items = await list(mcp, `parentId = '${id}'`);
      const k = known.get(id);
      const byName = jobByName(name);
      const folder: DriveFolder = { id, name, jobId: k?.jobId ?? (byName?.id || inherited) };
      if (id !== root) seen.push(folder);
      for (const it of items) {
        if (it.mimeType === FOLDER) {
          if (/archive|luu tru|lưu trữ/i.test(it.title) || depth > 3) continue;
          await walk(it.id, it.title, folder.jobId, depth + 1);
        } else files.push({ file: it, folder });
      }
    };
    await walk(root, config.rootName || 'Thư mục CV', '', 0);
    const items: ImportItem[] = files.map(({ file, folder }) => ({
      key: file.id, title: file.title, folderId: folder.id, folderName: folder.name, jobId: folder.jobId, url: file.viewUrl || '',
      read: async () => String((await mcp.callTool(GD, 'read_file_content', { fileId: file.id })).payload?.fileContent || ''),
    }));
    return { items, seen };
  }

  async function run() {
    if (!jobs.length) return setMsg('Cần ít nhất một JD để chấm CV.');
    let mcp: Any = null;
    if (source === 'local') {
      if (!picked.length) { pickRef.current?.click(); return setMsg('Chọn thư mục chứa CV trên máy tính.'); }
    } else {
      mcp = await caps.mcp;
      if (!mcp) return setMsg('Trình xem này chưa hỗ trợ kết nối Google Drive. Hãy mở artifact trên claude.ai.');
      if (!config.rootId) { setEditing(true); return setMsg('Chưa chọn thư mục CV trên Google Drive.'); }
    }
    setRunning(true); stop.current = false; setProgress(null);
    let ok = 0, fail = 0, skip = 0;
    const failed: string[] = [];
    let merged = [...(config.folders || [])];
    try {
      setMsg(`Đang quét thư mục CV (${srcName})…`);
      let items: ImportItem[];
      if (source === 'local') items = await collectLocal();
      else {
        const r = await collect(mcp);
        items = r.items;
        r.seen.forEach((f) => { if (!merged.some((x) => x.id === f.id)) merged.push(f); });
      }
      const done = new Set(candidates.flatMap((c: Any) => [c.driveFileId, ...(c.altDriveFileIds || [])]).filter(Boolean));
      const todo = items.filter((x) => !done.has(x.key));
      if (!todo.length) {
        onUpdateConfig({ ...config, folders: merged, lastSyncAt: new Date().toISOString() });
        setRunning(false);
        return setMsg(`Không có CV mới. Hệ thống đang có ${imported} CV từ ${srcName}.`);
      }
      setProgress({ done: 0, total: todo.length });
      for (const x of todo) {
        if (stop.current) break;
        setMsg(`Đang chấm ${x.title}`);
        try {
          const text = String((await x.read()) || '');
          if (text.trim().length < 80) { skip++; continue; }
          const job = jobs.find((j) => j.id === x.jobId) || (await pickJob(text, jobs));
          if (!job) { failed.push(x.title); fail++; continue; }
          const a = await analyzeCv(text, job, { candidateNameHint: String(x.title).replace(/\.[a-z]+$/i, '') });
          onAddCandidate(makeCandidate(a, job, {
            source: source === 'local' ? 'Thư mục trên máy tính' : 'Google Drive', resumeFileName: x.title,
            notes: `Nhập từ ${srcName} (thư mục ${x.folderName}${x.jobId ? '' : ', JD do AI chọn'}) lúc ${new Date().toLocaleString('vi-VN')}`,
            extra: { driveFileId: x.key, driveFolderId: x.folderId, driveUrl: x.url || '' },
          }));
          ok++;
        } catch (e: Any) {
          if (AUTH_CODES.includes(e?.code) || e?.code === 'no_ai') throw e;
          console.warn('Nhập CV lỗi', x.title, e);
          failed.push(x.title);
          fail++;
        } finally {
          setProgress({ done: ok + fail + skip, total: todo.length });
        }
      }
      onUpdateConfig({ ...config, folders: merged, lastSyncAt: new Date().toISOString() });
      setMsg(`${stop.current ? 'Đã dừng. ' : ''}Đã cập nhật ${ok} CV mới vào hệ thống${fail ? `, ${fail} CV lỗi (${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''})` : ''}${skip ? `, ${skip} CV không trích được chữ (cần xem tay)` : ''}.`);
    } catch (e: Any) {
      setMsg(MSG[e?.code] || (source === 'drive' ? 'Lỗi Google Drive: ' : 'Lỗi khi nhập CV: ') + (e?.code || e?.message || 'không rõ'));
    }
    setRunning(false);
  }

  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="glass-panel rounded-[22px] p-4 sm:p-5">
      <input
        ref={pickRef}
        type="file"
        multiple
        className="hidden"
        aria-label="Chọn thư mục CV trên máy tính"
        {...({ webkitdirectory: '', directory: '' } as Any)}
        onChange={(e) => { onPick(e.target.files); e.target.value = ''; }}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0"><FolderInput className="w-5 h-5" /></div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Nhập CV từ {srcName}</h3>
            <p className="text-xs text-[#8E8E93] dark:text-[#98989D]">
              {source === 'local'
                ? (pickedName ? `Thư mục "${pickedName}" · ${picked.length} tệp CV` : 'Chưa chọn thư mục') + ` · ${imported} CV đã nhập`
                : config.rootId ? `${imported} CV đã nhập${config.lastSyncAt ? ` · cập nhật lần cuối ${new Date(config.lastSyncAt).toLocaleString('vi-VN')}` : ''}` : 'Chưa chọn thư mục CV'}
              {source === 'drive' && config.rootId && !running && (
                <button type="button" onClick={() => setEditing(!editing)} className="ml-2 text-[#007AFF] dark:text-[#0A84FF] font-semibold cursor-pointer">{editing ? 'Đóng' : 'Đổi thư mục'}</button>
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {running && (
            <button onClick={() => { stop.current = true; setMsg('Đang dừng sau CV hiện tại…'); }} className="h-9 px-3 rounded-full btn-fluent-glass text-xs font-semibold flex items-center gap-1.5 cursor-pointer"><Square className="w-3.5 h-3.5" />Dừng</button>
          )}
          {source === 'local' && !running && (
            <button type="button" onClick={() => pickRef.current?.click()} className="h-9 px-4 rounded-full btn-fluent-glass text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
              <FolderOpen className="w-4 h-4" />{pickedName ? 'Chọn thư mục khác' : 'Chọn thư mục CV'}
            </button>
          )}
          <button disabled={running || (source === 'local' && !picked.length)} onClick={run} className="h-9 px-4 rounded-full btn-fluent-primary text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap">
            <CloudDownload className="w-4 h-4" />{running ? 'Đang nhập…' : 'Nhập CV'}
          </button>
        </div>
      </div>
      {!running && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs" role="group" aria-label="Nguồn CV">
          {(['local', 'drive'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={source === k} onClick={() => { onUpdateConfig({ ...config, source: k }); setEditing(k === 'drive' && !config.rootId); setMsg(''); }}
              className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${source === k ? 'btn-fluent-primary' : 'btn-fluent-glass'}`}>
              {k === 'local' ? 'Thư mục trên máy tính' : 'Google Drive'}
            </button>
          ))}
        </div>
      )}
      {source === 'local' && (
        <p className="mt-2 text-[11px] text-[#8E8E93] leading-relaxed">
          Tệp CV chỉ được đọc trong trình duyệt của bạn, không tải lên Google Drive hay máy chủ. Nội dung CV được gửi cho AI Claude để chấm điểm và không được lưu lại; ứng dụng chỉ lưu kết quả chấm (họ tên, liên hệ, điểm, nhận xét, câu hỏi phỏng vấn). Mỗi lần mở ứng dụng cần chọn lại thư mục; CV đã nhập sẽ không bị nhập trùng.
        </p>
      )}
      {source === 'drive' && editing && !running && (
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') saveRoot(); }}
            placeholder="Dán đường dẫn thư mục Google Drive chứa CV"
            aria-label="Đường dẫn thư mục chứa CV"
            className="flex-1 min-w-0 px-3.5 py-2 neumorphic-inset rounded-[12px] text-xs focus:outline-none placeholder:text-[#8E8E93]"
          />
          <button type="button" onClick={saveRoot} className="h-9 px-4 rounded-full btn-fluent-glass text-xs font-semibold cursor-pointer shrink-0">Lưu thư mục</button>
        </div>
      )}
      {progress && running && (
        <div className="mt-3">
          <div className="h-1.5 rounded-full bg-black/[0.06] dark:bg-white/10 overflow-hidden"><div className="h-full bg-[#007AFF] transition-all" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-[11px] font-mono text-[#8E8E93]">{progress.done}/{progress.total} CV</p>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-[#3C3C43] dark:text-[#EBEBF5] break-words">{msg}</p>}
    </div>
  );
}
