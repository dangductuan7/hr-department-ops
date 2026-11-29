import React, { useRef, useState } from 'react';
import { FolderInput, FolderOpen, Square, CloudDownload } from 'lucide-react';
import { caps } from '../lib/runtime';
import { analyzeCv, extractCandidateBasics, parseJd } from '../lib/api';
import { extractText } from '../lib/extract';
import { rememberCv } from '../lib/cvFiles';
import { Candidate, JobPosition } from '../types';

// Khung nhập hàng loạt dùng chung cho CV (trang Ứng viên) và JD (Thư viện JD).
// Nguồn: thư mục trên máy tính (hộp chọn thư mục của trình duyệt) hoặc thư mục Google Drive.
// Tệp trên máy chỉ được đọc trong trình duyệt, không tải lên Google Drive hay máy chủ; chỉ lưu kết quả xử lý.

type Any = any;
const GD = 'Google Drive';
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
  no_ai: 'AI chưa được cấp quyền cho trang này nên chưa xử lý được tệp.',
};

export interface DriveFolder { id: string; name: string; jobId: string }
export interface DriveConfig { rootId?: string; rootName?: string; folders: DriveFolder[]; lastSyncAt?: string; source?: 'local' | 'drive'; localDir?: string; localPath?: string }

const L = 'local:';
const FILE_EXT = /\.(pdf|docx|txt)$/i;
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

// Chọn JD cho CV thuộc thư mục chưa gán JD; không có vị trí phù hợp thì trả về null
async function pickJob(text: string, jobs: JobPosition[]): Promise<JobPosition | null> {
  const sample = await caps.sample;
  if (!sample || !jobs.length) return null;
  try {
    const r = await sample.json(
      `Chọn MỘT vị trí phù hợp với CV dưới đây trong danh sách vị trí đang tuyển, chỉ dựa vào kinh nghiệm, chuyên môn trong CV. Nếu CV không phù hợp rõ ràng với vị trí nào thì trả về jobId rỗng. Trả về DUY NHẤT JSON {"jobId": string}.
Danh sách: ${JSON.stringify(jobs.map((j) => ({ jobId: j.id, title: j.title, department: j.department })))}
CV: """${text.slice(0, 6000)}"""`,
      { modelTier: 'quick' }
    );
    return jobs.find((j) => j.id === r?.jobId) || null;
  } catch {
    return null;
  }
}

type Props =
  | {
      mode: 'cv';
      config: DriveConfig;
      onUpdateConfig: (c: DriveConfig) => void;
      jobs: JobPosition[];
      candidates: Candidate[];
      onAddCandidate: (c: Candidate) => void;
      onReplaceCandidate: (id: string, c: Candidate) => void;
      makeCandidate: (analysis: Any, job: JobPosition, base: Any) => Candidate;
    }
  | {
      mode: 'jd';
      config: DriveConfig;
      onUpdateConfig: (c: DriveConfig) => void;
      jobs: JobPosition[];
      onAddJob: (j: JobPosition) => void;
      makeJob: (parsed: Any, base: Any) => JobPosition;
    };

export function DriveImportPanel(props: Props) {
  const { mode, config, onUpdateConfig, jobs } = props;
  const isCv = mode === 'cv';
  const noun = isCv ? 'CV' : 'JD';
  const [msg, setMsg] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const stop = useRef(false);
  const source: 'local' | 'drive' = config.source === 'drive' ? 'drive' : 'local';
  const srcName = source === 'local' ? 'thư mục trên máy tính' : 'Google Drive';
  const fromSource = (k?: string) => !!k && String(k).startsWith(L) === (source === 'local');
  const imported = isCv
    ? (props as Any).candidates.filter((c: Any) => fromSource(c.driveFileId)).length
    : jobs.filter((j) => fromSource(j.sourceKey)).length;
  const pending = isCv ? (props as Any).candidates.filter((c: Any) => c.unscored).length : 0;
  const [picked, setPicked] = useState<File[]>([]);
  const [pickedName, setPickedName] = useState('');
  const pickRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [localPath, setLocalPath] = useState(config.localPath || '');
  const lastSeg = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '';
  // Trình duyệt không cho trang web tự mở một đường dẫn trên máy: lưu đường dẫn, chép vào bộ nhớ tạm,
  // rồi mở hộp chọn thư mục để người dùng dán (Ctrl+V) vào thanh địa chỉ của hộp chọn.
  const openPicker = () => {
    const p = localPath.trim();
    if (p) {
      if (p !== config.localPath) onUpdateConfig({ ...config, source: 'local', localPath: p });
      try { navigator.clipboard?.writeText(p); } catch {}
      setMsg(`Đã chép đường dẫn "${p}". Trong hộp chọn thư mục, dán (Ctrl+V) vào thanh địa chỉ rồi chọn thư mục.`);
    }
    pickRef.current?.click();
  };

  const onPick = (list: FileList | null) => {
    const all = Array.from(list || []) as (File & { webkitRelativePath?: string })[];
    const ok = all.filter((f) => FILE_EXT.test(f.name) && !f.name.startsWith('~$') && !(f.webkitRelativePath || '').split('/').slice(0, -1).some((d) => ARCHIVE.test(d)));
    const name = (all[0]?.webkitRelativePath || '').split('/')[0] || 'Thư mục đã chọn';
    setPicked(ok);
    setPickedName(name);
    onUpdateConfig({ ...config, source: 'local', localDir: name });
    const want = lastSeg(localPath.trim());
    const mismatch = want && norm(want) !== norm(name) ? ` Lưu ý: thư mục vừa chọn ("${name}") khác với đường dẫn đã lưu ("${want}").` : '';
    setMsg((ok.length ? `Đã chọn thư mục "${name}": ${ok.length} tệp ${noun} (PDF, DOCX, TXT). Bấm "Nhập ${noun}" để nạp.` : `Thư mục "${name}" không có tệp PDF, DOCX hoặc TXT.`) + mismatch);
  };
  const saveRoot = () => {
    const id = folderIdOf(link);
    if (!id) return setMsg('Đường dẫn chưa đúng. Dán đường dẫn thư mục Google Drive dạng https://drive.google.com/drive/folders/…');
    onUpdateConfig({ ...config, source: 'drive', rootId: id, folders: id === config.rootId ? config.folders : [] });
    setLink('');
    setMsg(`Đã lưu thư mục ${noun} trên Google Drive. Bấm "Nhập ${noun}" để nhập.`);
  };

  const jobByName = (name: string) => (isCv ? jobs.find((j) => norm(name).includes(norm(j.title)) || norm(j.title).includes(norm(name))) : undefined);

  async function collectLocal(): Promise<ImportItem[]> {
    const out: ImportItem[] = [];
    for (const f of picked as (File & { webkitRelativePath?: string })[]) {
      const dirs = (f.webkitRelativePath || f.name).split('/').slice(0, -1);
      let jobId = '';
      for (let i = dirs.length - 1; i >= 1 && !jobId; i--) jobId = jobByName(dirs[i])?.id || '';
      const key = await fileKey(f);
      if (isCv) rememberCv(f, key);
      out.push({ key, title: f.name, folderId: '', folderName: dirs[dirs.length - 1] || pickedName, jobId, read: () => extractText(f) });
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

  async function collectDrive(mcp: Any) {
    const root = config.rootId || '';
    const files: { file: Any; folder: DriveFolder }[] = [];
    const known = new Map((config.folders || []).map((f) => [f.id, f]));
    const seen: DriveFolder[] = [];
    const walk = async (id: string, name: string, inherited: string, depth: number) => {
      const items = await list(mcp, `parentId = '${id}'`);
      const k = known.get(id);
      const folder: DriveFolder = { id, name, jobId: k?.jobId ?? (jobByName(name)?.id || inherited) };
      if (id !== root) seen.push(folder);
      for (const it of items) {
        if (it.mimeType === FOLDER) {
          if (ARCHIVE.test(it.title) || depth > 3) continue;
          await walk(it.id, it.title, folder.jobId, depth + 1);
        } else files.push({ file: it, folder });
      }
    };
    await walk(root, config.rootName || `Thư mục ${noun}`, '', 0);
    const items: ImportItem[] = files.map(({ file, folder }) => ({
      key: file.id, title: file.title, folderId: folder.id, folderName: folder.name, jobId: folder.jobId, url: file.viewUrl || '',
      read: async () => String((await mcp.callTool(GD, 'read_file_content', { fileId: file.id })).payload?.fileContent || ''),
    }));
    return { items, seen };
  }

  // Xử lý một CV: có JD phù hợp thì chấm; chưa có thì vẫn thêm vào danh sách, ghi "Chưa đánh giá"
  async function processCv(x: ImportItem, text: string, existing?: Candidate): Promise<'scored' | 'pending' | 'skip'> {
    const p = props as Extract<Props, { mode: 'cv' }>;
    const job = jobs.find((j) => j.id === x.jobId) || (await pickJob(text, jobs));
    const base = {
      source: source === 'local' ? 'Thư mục trên máy tính' : 'Google Drive', resumeFileName: x.title,
      extra: { driveFileId: x.key, driveFolderId: x.folderId, driveUrl: x.url || '' },
    };
    const when = new Date().toLocaleString('vi-VN');
    if (job) {
      const a = await analyzeCv(text, job, { candidateNameHint: String(x.title).replace(/\.[a-z]+$/i, '') });
      const c = p.makeCandidate(a, job, { ...base, notes: `Nhập từ ${srcName} (thư mục ${x.folderName}${x.jobId ? '' : ', JD do AI chọn'}) lúc ${when}` });
      if (existing) p.onReplaceCandidate(existing.id, { ...c, id: existing.id, stage: existing.stage, appliedDate: existing.appliedDate, notes: [existing.notes, `Đã chấm theo JD "${job.title}" lúc ${when}`].filter(Boolean).join('\n') } as Any);
      else p.onAddCandidate(c);
      return 'scored';
    }
    if (existing) return 'skip';
    const info: Any = await extractCandidateBasics(text).catch(() => ({}));
    const c = p.makeCandidate(
      { candidateName: info.candidateName, candidateEmail: info.candidateEmail, candidatePhone: info.candidatePhone, summary: info.summary || '', resumeTextSnippet: info.resumeTextSnippet || '', matchedSkills: info.matchedSkills || [], benchmarkScore: 0 },
      { id: '', title: 'Chưa gán JD' } as Any,
      { ...base, fullName: String(x.title).replace(/\.[a-z]+$/i, ''), notes: `Chưa đánh giá: chưa có JD phù hợp khi nhập từ ${srcName} (thư mục ${x.folderName}) lúc ${when}. Bấm "Nhập CV" lại sau khi thêm JD để chấm.` }
    );
    p.onAddCandidate({ ...c, unscored: true, recommendation: 'Chưa đánh giá', matrixMatch: { skillsScore: 0, experienceScore: 0, educationScore: 0, cultureScore: 0 } } as Any);
    return 'pending';
  }

  async function processJd(x: ImportItem, text: string): Promise<'added'> {
    const p = props as Extract<Props, { mode: 'jd' }>;
    const parsed = await parseJd(text, x.title);
    p.onAddJob(p.makeJob(parsed, { sourceKey: x.key, fileName: x.title }));
    return 'added';
  }

  async function run() {
    let mcp: Any = null;
    if (source === 'local') {
      if (!picked.length) return setMsg(`Chọn thư mục chứa ${noun} trên máy tính.`);
    } else {
      mcp = await caps.mcp;
      if (!mcp) return setMsg('Trình xem này chưa hỗ trợ kết nối Google Drive. Hãy mở artifact trên claude.ai.');
      if (!config.rootId) return setMsg(`Dán đường dẫn thư mục ${noun} trên Google Drive rồi bấm "Lưu thư mục".`);
    }
    setRunning(true); stop.current = false; setProgress(null);
    let done = 0, pend = 0, fail = 0, skip = 0;
    const failed: string[] = [];
    const merged = [...(config.folders || [])];
    try {
      setMsg(`Đang quét thư mục ${noun} (${srcName})…`);
      let items: ImportItem[];
      if (source === 'local') items = await collectLocal();
      else {
        const r = await collectDrive(mcp);
        items = r.items;
        r.seen.forEach((f) => { if (!merged.some((x) => x.id === f.id)) merged.push(f); });
      }
      // CV đã nhập: bỏ qua; CV "chưa đánh giá" thì thử chấm lại nếu nay đã có JD phù hợp
      const cands: Candidate[] = isCv ? (props as Any).candidates : [];
      const byKey = new Map<string, Candidate>();
      cands.forEach((c: Any) => [c.driveFileId, ...(c.altDriveFileIds || [])].filter(Boolean).forEach((k: string) => byKey.set(k, c)));
      const doneKeys = isCv ? null : new Set(jobs.map((j) => j.sourceKey).filter(Boolean));
      const todo = items.filter((x) => (isCv ? !byKey.has(x.key) || (byKey.get(x.key) as Any).unscored : !doneKeys!.has(x.key)));
      if (isCv && !jobs.length && todo.every((x) => byKey.has(x.key))) {
        setRunning(false);
        return setMsg(`Chưa có JD để chấm ${pending} CV đang chờ. Thêm JD trong Thư viện JD rồi bấm "Nhập CV" lại.`);
      }
      if (!todo.length) {
        onUpdateConfig({ ...config, folders: merged, lastSyncAt: new Date().toISOString() });
        setRunning(false);
        return setMsg(`Không có ${noun} mới. Hệ thống đang có ${imported} ${noun} từ ${srcName}.`);
      }
      setProgress({ done: 0, total: todo.length });
      for (const x of todo) {
        if (stop.current) break;
        setMsg(`Đang xử lý ${x.title}`);
        try {
          const text = String((await x.read()) || '');
          if (text.trim().length < 80) { skip++; continue; }
          const r = isCv ? await processCv(x, text, byKey.get(x.key)) : await processJd(x, text);
          if (r === 'pending') pend++;
          else if (r === 'skip') skip++;
          else done++;
        } catch (e: Any) {
          if (AUTH_CODES.includes(e?.code) || e?.code === 'no_ai') throw e;
          console.warn(`Nhập ${noun} lỗi`, x.title, e);
          failed.push(x.title);
          fail++;
        } finally {
          setProgress({ done: done + pend + fail + skip, total: todo.length });
        }
      }
      onUpdateConfig({ ...config, folders: merged, lastSyncAt: new Date().toISOString() });
      const parts = [
        isCv ? `${done} CV đã chấm` : `${done} JD mới vào thư viện`,
        pend ? `${pend} CV chưa đánh giá (chưa có JD phù hợp)` : '',
        fail ? `${fail} tệp lỗi (${failed.slice(0, 3).join(', ')}${failed.length > 3 ? '…' : ''})` : '',
        skip ? `${skip} tệp bỏ qua (không trích được chữ hoặc vẫn chưa có JD phù hợp)` : '',
      ].filter(Boolean);
      setMsg(`${stop.current ? 'Đã dừng. ' : ''}Kết quả: ${parts.join(', ')}.`);
    } catch (e: Any) {
      setMsg(MSG[e?.code] || (source === 'drive' ? 'Lỗi Google Drive: ' : `Lỗi khi nhập ${noun}: `) + (e?.code || e?.message || 'không rõ'));
    }
    setRunning(false);
  }

  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const ready = source === 'local' ? picked.length > 0 : !!config.rootId;

  return (
    <div className="glass-panel rounded-[22px] p-4 sm:p-5">
      <input
        ref={pickRef}
        type="file"
        multiple
        className="hidden"
        aria-label={`Chọn thư mục ${noun} trên máy tính`}
        {...({ webkitdirectory: '', directory: '' } as Any)}
        onChange={(e) => { onPick(e.target.files); e.target.value = ''; }}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:text-[#0A84FF] flex items-center justify-center shrink-0"><FolderInput className="w-5 h-5" /></div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[#1C1C1E] dark:text-white">Nhập {noun} từ {srcName}</h3>
            <p className="text-xs text-[#8E8E93] dark:text-[#98989D]">
              {source === 'local'
                ? (pickedName ? `Thư mục "${pickedName}" · ${picked.length} tệp ${noun}` : 'Chưa chọn thư mục')
                : config.rootId ? 'Đã lưu thư mục Google Drive' : 'Chưa chọn thư mục'}
              {` · ${imported} ${noun} đã nhập`}
              {pending ? ` · ${pending} CV chưa đánh giá` : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          {running && (
            <button onClick={() => { stop.current = true; setMsg(`Đang dừng sau ${noun} hiện tại…`); }} className="h-9 px-3 rounded-full btn-fluent-glass text-xs font-semibold flex items-center gap-1.5 cursor-pointer"><Square className="w-3.5 h-3.5" />Dừng</button>
          )}
          <button disabled={running || !ready} onClick={run} className="h-9 px-4 rounded-full btn-fluent-primary text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap">
            <CloudDownload className="w-4 h-4" />{running ? 'Đang nhập…' : `Nhập ${noun}`}
          </button>
        </div>
      </div>
      {!running && (
        <div className="mt-3 flex flex-wrap gap-2 text-xs" role="group" aria-label={`Nguồn ${noun}`}>
          {(['local', 'drive'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={source === k} onClick={() => { onUpdateConfig({ ...config, source: k }); setMsg(''); }}
              className={`px-3 py-1.5 rounded-full font-semibold cursor-pointer ${source === k ? 'btn-fluent-primary' : 'btn-fluent-glass'}`}>
              {k === 'local' ? 'Thư mục trên máy tính' : 'Google Drive'}
            </button>
          ))}
        </div>
      )}
      {!running && (
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          {source === 'local' ? (
            <>
              <input
                value={localPath}
                onChange={(e) => setLocalPath(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') openPicker(); }}
                placeholder={`Dán đường dẫn thư mục ${noun} trên máy, ví dụ D:\\Tuyen dung\\${noun}`}
                aria-label={`Đường dẫn thư mục ${noun} trên máy tính`}
                spellCheck={false}
                className="flex-1 min-w-0 px-3.5 py-2 neumorphic-inset rounded-[12px] text-xs font-mono focus:outline-none placeholder:text-[#8E8E93] placeholder:font-sans"
              />
              <button type="button" onClick={openPicker} className="h-9 px-4 rounded-full btn-fluent-glass text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap">
                <FolderOpen className="w-4 h-4" />{pickedName ? 'Chọn thư mục khác' : `Chọn thư mục ${noun}`}
              </button>
            </>
          ) : (
            <>
              <input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') saveRoot(); }}
                placeholder={config.rootId ? 'Dán đường dẫn khác để đổi thư mục Google Drive' : `Dán đường dẫn thư mục Google Drive chứa ${noun}`}
                aria-label={`Đường dẫn thư mục chứa ${noun}`}
                className="flex-1 min-w-0 px-3.5 py-2 neumorphic-inset rounded-[12px] text-xs focus:outline-none placeholder:text-[#8E8E93]"
              />
              <button type="button" onClick={saveRoot} className="h-9 px-4 rounded-full btn-fluent-glass text-xs font-semibold cursor-pointer shrink-0">Lưu thư mục</button>
            </>
          )}
        </div>
      )}
      {source === 'local' && !running && (
        <p className="mt-2 text-[11px] text-[#8E8E93] leading-relaxed">
          Vì lý do bảo mật, trình duyệt không cho trang web tự mở đường dẫn trên máy: đường dẫn được ghi nhớ và tự chép vào bộ nhớ tạm, bạn chỉ cần dán (Ctrl+V) vào thanh địa chỉ của hộp chọn thư mục. Tệp chỉ được đọc trong trình duyệt của bạn, không tải lên Google Drive hay máy chủ. Nội dung tệp được gửi cho AI Claude để {isCv ? 'chấm điểm' : 'bóc tách'} và không được lưu lại; ứng dụng chỉ lưu kết quả{isCv ? ' (họ tên, liên hệ, điểm, nhận xét, câu hỏi phỏng vấn)' : ' (các trường của JD)'}. Mỗi lần mở ứng dụng cần chọn lại thư mục; tệp đã nhập sẽ không bị nhập trùng.
          {isCv ? ' CV chưa có JD phù hợp vẫn được thêm vào danh sách với ghi chú "Chưa đánh giá" và sẽ được chấm khi bấm "Nhập CV" lại sau khi có JD.' : ''}
        </p>
      )}
      {progress && running && (
        <div className="mt-3">
          <div className="h-1.5 rounded-full bg-black/[0.06] dark:bg-white/10 overflow-hidden"><div className="h-full bg-[#007AFF] transition-all" style={{ width: `${pct}%` }} /></div>
          <p className="mt-1 text-[11px] font-mono text-[#8E8E93]">{progress.done}/{progress.total} {noun}</p>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-[#3C3C43] dark:text-[#EBEBF5] break-words">{msg}</p>}
    </div>
  );
}
