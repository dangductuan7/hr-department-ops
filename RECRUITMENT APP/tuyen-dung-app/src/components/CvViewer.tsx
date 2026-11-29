import React, { useEffect, useRef, useState } from 'react';
import { X, FileText, ExternalLink, Upload } from 'lucide-react';
import { Candidate } from '../types';
import { findCv, rememberCv } from '../lib/cvFiles';
import { caps } from '../lib/runtime';
import { extractText } from '../lib/extract';

type Any = any;

// Xem CV gốc của ứng viên. Ứng dụng không lưu tệp CV: tệp được lấy từ phiên làm việc hiện tại,
// từ Google Drive (CV nhập từ Drive) hoặc do người dùng chọn lại trên máy. Không lưu, không tải lên.
export function CvViewer({ candidate, onClose }: { candidate: Candidate; onClose: () => void }) {
  const c: Any = candidate;
  const [file, setFile] = useState<File | null>(() => findCv(c.driveFileId, c.resumeFileName));
  const [text, setText] = useState('');
  const [status, setStatus] = useState('');
  const [warn, setWarn] = useState('');
  const [busy, setBusy] = useState(false);
  const pagesRef = useRef<HTMLDivElement>(null);
  const pickRef = useRef<HTMLInputElement>(null);
  const fromDrive = c.driveFileId && !String(c.driveFileId).startsWith('local:');
  const driveUrl = /^https:\/\//.test(c.driveUrl || '') ? c.driveUrl : '';

  // Hiển thị tệp trên máy: PDF vẽ từng trang, DOCX/TXT hiển thị chữ
  useEffect(() => {
    if (!file) return;
    let dead = false;
    (async () => {
      setBusy(true); setStatus(''); setText('');
      try {
        if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
          const pdfjs: Any = await import('pdfjs-dist');
          const worker: Any = await import('pdfjs-dist/build/pdf.worker.min.js?url');
          pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
          const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
          const box = pagesRef.current;
          if (!box || dead) return;
          box.textContent = '';
          const n = Math.min(doc.numPages, 15);
          for (let i = 1; i <= n && !dead; i++) {
            const page = await doc.getPage(i);
            const vp = page.getViewport({ scale: 1.4 });
            const cv = document.createElement('canvas');
            cv.width = vp.width; cv.height = vp.height;
            cv.setAttribute('aria-label', `Trang ${i}`);
            cv.className = 'w-full h-auto bg-white rounded-[10px] shadow-sm';
            box.appendChild(cv);
            await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          }
          if (doc.numPages > n) setStatus(`Hiển thị ${n}/${doc.numPages} trang đầu.`);
        } else {
          setText(await extractText(file));
        }
      } catch (e: Any) {
        setStatus('Không hiển thị được tệp: ' + (e?.message || e));
      } finally {
        setBusy(false);
      }
    })();
    return () => { dead = true; };
  }, [file]);

  // CV nhập từ Google Drive: đọc nội dung qua kết nối Drive khi chưa có tệp trên máy
  useEffect(() => {
    if (file || !fromDrive) return;
    (async () => {
      setBusy(true);
      try {
        const mcp = await caps.mcp;
        if (!mcp) throw new Error('trình xem này chưa hỗ trợ Google Drive');
        const r = await mcp.callTool('Google Drive', 'read_file_content', { fileId: c.driveFileId });
        setText(String(r.payload?.fileContent || ''));
      } catch (e: Any) {
        setStatus('Không đọc được CV từ Google Drive: ' + (e?.code || e?.message || e));
      } finally {
        setBusy(false);
      }
    })();
  }, []);

  const onPick = (f?: File) => {
    if (!f) return;
    setWarn(c.resumeFileName && f.name !== c.resumeFileName ? `Lưu ý: tệp vừa chọn ("${f.name}") khác tên tệp đã nhập ("${c.resumeFileName}").` : '');
    rememberCv(f, String(c.driveFileId || '').startsWith('local:') ? c.driveFileId : undefined);
    setFile(f);
  };

  const showPick = !file && !fromDrive;

  return (
    <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Xem CV chi tiết" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-4xl max-h-full flex flex-col bg-white dark:bg-[#1C1C1E] rounded-[22px] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="min-w-0 flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#007AFF] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#1C1C1E] dark:text-white truncate">CV: {candidate.fullName}</h3>
              <p className="text-[11px] text-[#8E8E93] truncate">{file?.name || c.resumeFileName || 'Chưa có tên tệp'} · {candidate.source}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {driveUrl && (
              <a href={driveUrl} target="_blank" rel="noopener noreferrer" className="h-8 px-3 rounded-full btn-fluent-glass text-xs font-semibold inline-flex items-center gap-1.5">
                <ExternalLink className="w-3.5 h-3.5" />Mở trên Google Drive
              </a>
            )}
            <button type="button" onClick={() => pickRef.current?.click()} className="h-8 px-3 rounded-full btn-fluent-glass text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />{file ? 'Chọn tệp khác' : 'Chọn tệp CV trên máy'}
            </button>
            <input ref={pickRef} type="file" accept=".pdf,.docx,.txt" className="hidden" aria-label="Chọn tệp CV để xem" onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
            <button type="button" onClick={onClose} title="Đóng" aria-label="Đóng" className="w-8 h-8 rounded-full bg-[#767680]/15 hover:bg-[#767680]/25 flex items-center justify-center cursor-pointer"><X className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 bg-[#F2F2F7] dark:bg-black/30">
          {busy && <p className="text-xs text-[#8E8E93] mb-2">Đang mở CV…</p>}
          {warn && <p className="text-xs text-[#C93400] mb-2">{warn}</p>}
          {status && <p className="text-xs text-[#C93400] mb-2">{status}</p>}
          {showPick && (
            <div className="p-4 rounded-[14px] bg-white dark:bg-[#2C2C2E] text-sm text-[#3C3C43] dark:text-[#EBEBF5] space-y-2">
              <p>Ứng dụng không lưu tệp CV gốc nên chưa có tệp để hiển thị.</p>
              <p>Bấm <b>Chọn tệp CV trên máy</b> và chọn tệp <b>{c.resumeFileName || 'CV của ứng viên'}</b> để xem. Tệp chỉ mở trong trình duyệt, không tải lên đâu.</p>
            </div>
          )}
          <div ref={pagesRef} className="space-y-3" />
          {text && <pre className="whitespace-pre-wrap break-words text-[13px] leading-relaxed font-sans text-[#1C1C1E] dark:text-[#F2F2F7] bg-white dark:bg-[#2C2C2E] p-4 rounded-[14px]">{text}</pre>}
        </div>
      </div>
    </div>
  );
}
