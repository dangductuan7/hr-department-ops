import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Sidebar, TabType } from './components/Sidebar';
import { TopNav } from './components/TopNav';
import { DashboardView } from './views/DashboardView';
import { JDStudioView } from './views/JDStudioView';
import { BannerStudioView, BrandKit } from './views/BannerStudioView';
import { ChannelsView } from './views/ChannelsView';
import { MailboxView } from './views/MailboxView';
import { CandidatesView } from './views/CandidatesView';
import { AnalyticsView } from './views/AnalyticsView';
import { AdminView } from './views/AdminView';
import { DriveImportPanel, DriveConfig } from './components/DriveImportPanel';
import { initialMailboxSettings } from './data/initialData';
import { useCollection, useDoc } from './lib/store';
import { toast } from './lib/runtime';
import { setAdminSettingsRef } from './lib/api';
import { DEFAULT_ADMIN, DEFAULT_PROFILE, UserProfileCfg, toJob, toChannel, fromChannel, fromCandidate, nextCandidateId, nextJobId } from './lib/defaults';
import { initialPermissions } from './data/initialData';
import {
  AdminSettings,
  AppUser,
  Candidate,
  CandidateStage,
  ConnectedChannel,
  InboundEmail,
  JobPosition,
  MailboxSettings,
  PublishLog,
  QuickReplyHistory,
  SystemAuditLog,
} from './types';

type Any = any;
const nowStr = () => {
  const d = new Date();
  return `${d.toISOString().split('T')[0]} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
};
const blankProfile = (name: string): Any => ({ fullName: name, phone: '', identityNumber: '', dateOfBirth: '', gender: 'Khác', address: '', jobTitle: '' });

export default function App({ storageLabel, storageKind, onChangeStorage }: { storageLabel: string; storageKind: 'folder' | 'browser' | 'cloud'; onChangeStorage: () => void }) {
  const [activeTab, setActiveTab] = useState<TabType>('dashboard');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // Giao diện mặc định: Sáng (người dùng vẫn bật Tối bằng nút mặt trăng)
  const [isDarkMode, setIsDarkMode] = useState(false);
  // Màn hình hẹp (< 1024px): thanh bên thành ngăn kéo trượt
  const mq = typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)') : null;
  const [isNarrow, setIsNarrow] = useState(() => !!mq?.matches);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    if (!mq) return;
    const f = () => { setIsNarrow(mq.matches); if (!mq.matches) setMobileNavOpen(false); };
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  const navigate = (t: TabType) => { setActiveTab(t); setMobileNavOpen(false); };

  // Phím ESC: luôn trở về Trang chủ (Tổng quan)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      setMobileNavOpen(false);
      setSelectedCandidateDetail(null);
      setActiveTab('dashboard');
      (document.activeElement as HTMLElement | null)?.blur?.();
      document.querySelector('main')?.scrollTo({ top: 0 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- Dữ liệu dùng chung, lưu trong cơ sở dữ liệu artifact ----
  const [jobsRaw, setJobs] = useCollection<JobPosition>('jobs', { toModel: toJob, order: (a, b) => (a.status === 'Open' ? 0 : 1) - (b.status === 'Open' ? 0 : 1) });
  const [candidates, setCandidates, candsLoaded] = useCollection<Candidate>('cands', { fromModel: fromCandidate, order: (a, b) => String(b.id).localeCompare(String(a.id)) });
  const [channels, setChannels] = useCollection<ConnectedChannel>('chans', { toModel: toChannel, fromModel: fromChannel as Any });
  const [inboundEmails, setInboundEmails] = useCollection<InboundEmail>('emails', { order: (a, b) => String(b.dateReceived).localeCompare(String(a.dateReceived)) });
  const [publishLogs, setPublishLogs] = useCollection<PublishLog>('publogs', { order: (a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)) });
  const [adminSettings, setAdminSettings] = useDoc<AdminSettings>('settings/admin', DEFAULT_ADMIN, (s, init) => ({ ...init, ...s }));
  const [profile, setProfile] = useDoc<UserProfileCfg>('settings/profile', DEFAULT_PROFILE);
  const [mailboxSettings, setMailboxSettings] = useDoc<MailboxSettings>(
    'settings/mailbox',
    { ...initialMailboxSettings, emailAddress: '', mailServer: '', accountId: '', passwordMasked: '', isConnected: false, lastCheckedAt: '', totalReceived: 0 }
  );
  const [driveCfg, setDriveCfg] = useDoc<DriveConfig>('settings/drive', { folders: [] });
  const [brandKit, setBrandKit] = useDoc<BrandKit>('settings/brand', {}, (s) => s || {});
  const [jdImportCfg, setJdImportCfg] = useDoc<DriveConfig>('settings/jd_import', { folders: [] });

  useEffect(() => { setAdminSettingsRef({ ...adminSettings, profile }); }, [adminSettings, profile]);

  // Số ứng viên theo JD tính từ danh sách thật, không cộng dồn thủ công
  const jobs = useMemo(
    () => jobsRaw.map((j) => ({ ...j, totalApplicants: candidates.filter((c) => c.jobId === j.id).length })),
    [jobsRaw, candidates]
  );
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const selectedJob = (jobs.find((j) => j.id === selectedJobId) || jobs[0] || toJob({ id: '', title: 'Chưa có JD' })) as JobPosition;
  const setSelectedJob = (j: JobPosition) => setSelectedJobId(j?.id || '');

  // ---- Một tài khoản duy nhất: người dùng của máy này ----
  const currentUser: AppUser = useMemo(() => {
    const name = profile.fullName || 'Người dùng';
    return {
      id: 'owner', email: profile.email, fullName: name, role: 'master_admin', profileCompleted: true,
      profile: { ...blankProfile(name), phone: profile.phone, jobTitle: profile.jobTitle, companyName: profile.organization, companyWebsite: profile.website } as Any,
      status: 'Active', createdAt: '', avatarColor: 'bg-[#007AFF]',
    };
  }, [profile]);

  const [selectedCandidateDetail, setSelectedCandidateDetail] = useState<Candidate | null>(null);
  const [filterCandidateStage, setFilterCandidateStage] = useState<CandidateStage | 'all'>('all');
  const [filterCandidateJobId, setFilterCandidateJobId] = useState<string | 'all'>('all');
  const [isScanning, setIsScanning] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  const unprocessedEmailsCount = inboundEmails.filter((m) => m.status === 'Chưa bóc tách').length;

  // JD: cấp mã theo quy tắc, tránh trùng khi nhập hàng loạt
  const jobsRef = useRef<JobPosition[]>([]);
  jobsRef.current = jobsRaw;
  const handleAddJob = (newJob: JobPosition) => {
    const exists = jobsRef.current.some((j) => j.id === newJob.id);
    const j = exists || !newJob.id ? { ...newJob, id: nextJobId(jobsRef.current, adminSettings.idRule) } : newJob;
    jobsRef.current = [j, ...jobsRef.current];
    setJobs((prev) => [j, ...prev]);
    setSelectedJob(j);
  };
  // Tạo JD từ kết quả bóc tách (nhập hàng loạt): chỉ dùng thông tin có trong JD gốc
  const makeJob = (d: Any, base: Any): JobPosition => ({
    id: nextJobId(jobsRef.current, adminSettings.idRule),
    title: d.title || String(base.fileName || 'JD').replace(/\.[a-z]+$/i, ''),
    department: d.department || '',
    level: d.level || 'Middle',
    salaryRange: d.salaryRange || 'Thỏa thuận',
    location: d.location || '',
    summary: d.summary || '',
    responsibilities: d.responsibilities || [],
    requirements: d.requirements || [],
    niceToHave: d.niceToHave || [],
    benefits: d.benefits || [],
    benchmarkCriteria: d.benchmarkCriteria || { technicalSkills: [], minExperienceYears: 0, educationLevel: '', culturalFitTraits: [] },
    status: 'Open',
    createdAt: new Date().toISOString().split('T')[0],
    totalApplicants: 0,
    sourceKey: base.sourceKey,
  } as Any);
  const handleReplaceCandidate = (id: string, c: Candidate) => setCandidates((prev) => prev.map((x) => (x.id === id ? c : x)));

  // Ứng viên: luôn cấp mã theo quy tắc trong Admin, tránh trùng
  const candsRef = useRef<Candidate[]>([]);
  candsRef.current = candidates;
  const handleAddCandidate = (newCand: Candidate) => {
    const exists = candsRef.current.some((c) => c.id === newCand.id);
    const c = exists || !newCand.id ? { ...newCand, id: nextCandidateId(candsRef.current, adminSettings.idRule) } : newCand;
    candsRef.current = [c, ...candsRef.current];
    setCandidates((prev) => [c, ...prev]);
  };

  // Tạo hồ sơ ứng viên từ kết quả phân tích (dùng cho email, Google Drive)
  const makeCandidate = (a: Any, job: JobPosition, base: Any): Candidate => ({
    ...(base.extra || {}),
    id: nextCandidateId(candsRef.current, adminSettings.idRule),
    jobId: job.id,
    jobTitle: job.title,
    fullName: a.candidateName || base.fullName || 'Chưa rõ tên',
    email: a.candidateEmail || base.email || '',
    phone: a.candidatePhone || '',
    appliedDate: new Date().toISOString().split('T')[0],
    source: base.source,
    resumeFileName: base.resumeFileName || '',
    benchmarkScore: Number(a.benchmarkScore) || 0,
    matrixMatch: a.matrixMatch,
    dimensionScores: a.dimensionScores,
    benchmarkProfileTitle: a.benchmarkProfileTitle,
    matchedSkills: a.matchedSkills || [],
    missingSkills: a.missingSkills || [],
    strengths: a.strengths || [],
    gapsOrRisks: a.gapsOrRisks || [],
    interviewQuestions: a.interviewQuestions || [],
    stage: 'Mới nhận',
    recommendation: a.recommendation || 'Consider',
    summary: a.summary || '',
    resumeTextSnippet: a.resumeTextSnippet || '',
    notes: base.notes || '',
  } as Any);

  const handleUpdateCandidateStage = (candId: string, newStage: CandidateStage) => {
    setCandidates((prev) => prev.map((c) => (c.id === candId ? { ...c, stage: newStage } : c)));
    if (selectedCandidateDetail && selectedCandidateDetail.id === candId)
      setSelectedCandidateDetail((prev) => (prev ? { ...prev, stage: newStage } : null));
  };
  const handleUpdateCandidateNotes = (candId: string, notes: string) =>
    setCandidates((prev) => prev.map((c) => (c.id === candId ? { ...c, notes } : c)));
  const handleUpdateCandidateName = (candId: string, newName: string) => {
    setCandidates((prev) => prev.map((c) => (c.id === candId ? { ...c, fullName: newName } : c)));
    if (selectedCandidateDetail && selectedCandidateDetail.id === candId)
      setSelectedCandidateDetail((prev) => (prev ? { ...prev, fullName: newName } : null));
  };

  // Bóc tách một email ứng tuyển (chỉ tạo hồ sơ khi AI phân tích thành công)
  const handleProcessSingleEmail = async (email: InboundEmail): Promise<string> => {
    const targetJob = jobs.find((j) => j.id === email.targetJobId) || jobs[0];
    if (!targetJob) {
      toast('Cần ít nhất một JD để đối chiếu.');
      return '';
    }
    const response = await fetch('/api/cv/analyze-benchmark', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cvText: email.rawCvContent, jobPosition: targetJob, candidateNameHint: email.senderName, candidateEmailHint: email.senderEmail }),
    });
    const analysis = await response.json();
    if (!response.ok) {
      toast(analysis.error || 'Không phân tích được CV.');
      return '';
    }
    const newCand = makeCandidate(analysis, targetJob, {
      source: 'Email Tự Động Quét', resumeFileName: email.attachmentName, fullName: email.senderName, email: email.senderEmail,
      notes: `Bóc tách từ email "${email.subject}" lúc ${new Date().toLocaleTimeString('vi-VN')}`,
    });
    handleAddCandidate(newCand);
    setInboundEmails((prev) => prev.map((m) => (m.id === email.id ? { ...m, status: 'Đã nạp ứng viên', extractedCandidateId: newCand.id } : m)));
    return newCand.id;
  };

  const handleBatchScanEmails = async (): Promise<number> => {
    setIsScanning(true);
    let count = 0;
    try {
      for (const email of inboundEmails.filter((m) => m.status === 'Chưa bóc tách')) {
        if (await handleProcessSingleEmail(email)) count++;
      }
      setMailboxSettings((prev) => ({ ...prev, lastCheckedAt: nowStr(), totalReceived: prev.totalReceived + count }));
      if (!inboundEmails.length) toast('Hòm thư chưa có email ứng tuyển. Có thể nhập CV ở trang Ứng viên (tải tệp hoặc Google Drive).');
    } finally {
      setIsScanning(false);
    }
    return count;
  };

  // "Xuất bản" = ghi nhận đã đăng – ứng dụng không tự đăng lên trang việc làm
  const handlePublishJobToChannels = (jobId: string, channelIds: string[], customMessage?: string) => {
    const job = jobs.find((j) => j.id === jobId) || selectedJob;
    const names = channels.filter((c) => channelIds.includes(c.id)).map((c) => c.name);
    const ts = nowStr();
    setPublishLogs((prev) => [
      { id: `PUB-${Date.now()}`, jobId: job.id, jobTitle: job.title, channelNames: names, publishedAt: ts, status: 'Thành công',
        socialContentSnippet: (customMessage || `Tuyển dụng: ${job.title}`).slice(0, 400) + ' · (ghi nhận sau duyệt, đăng tay)' },
      ...prev,
    ]);
    setChannels((prev) => prev.map((c) => (channelIds.includes(c.id) ? { ...c, lastPublishedAt: ts, totalJobsPosted: (c.totalJobsPosted || 0) + 1 } : c)));
    toast(`Đã ghi nhận đăng tin trên ${names.length} kênh. Hệ thống không tự đăng lên trang việc làm.`);
  };

  const handleSendQuickReply = (emailId: string, reply: QuickReplyHistory, targetCandidateStage?: CandidateStage) => {
    setInboundEmails((prev) => prev.map((m) => (m.id === emailId ? { ...m, lastReply: reply } : m)));
    if (targetCandidateStage) {
      const email = inboundEmails.find((m) => m.id === emailId);
      const cid = email?.extractedCandidateId || candidates.find((c) => c.email && email?.senderEmail && c.email.toLowerCase() === email.senderEmail.toLowerCase())?.id;
      if (cid) handleUpdateCandidateStage(cid, targetCandidateStage);
    }
  };

  const handleAddAuditLog = (_entry: Omit<SystemAuditLog, 'id' | 'timestamp'>) => {};

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden fluent-ambient-bg text-[#1C1C1E] dark:text-[#F2F2F7] transition-colors">
      {/* Sidebar Navigation with Collapse Toggle & Admin tab */}
      {isNarrow && mobileNavOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]" onClick={() => setMobileNavOpen(false)} />
      )}
      <div
        className={isNarrow ? 'fixed inset-y-0 left-0 z-50 flex max-w-[86vw] transition-transform duration-300' : 'flex'}
        style={isNarrow ? { transform: mobileNavOpen ? 'translateX(0)' : 'translateX(-105%)' } : undefined}
      >
      <Sidebar
        activeTab={activeTab}
        setActiveTab={navigate}
        unprocessedEmailsCount={unprocessedEmailsCount}
        totalCandidatesCount={candidates.length}
        openJobsCount={jobs.length}
        channelsCount={channels.length}
        mailboxSettings={mailboxSettings}
        onQuickScan={handleBatchScanEmails}
        isScanning={isScanning}
        isCollapsed={isNarrow ? false : isSidebarCollapsed}
        onToggleCollapse={() => (isNarrow ? setMobileNavOpen(false) : setIsSidebarCollapsed(!isSidebarCollapsed))}
        currentUser={currentUser}
        onOpenProfileModal={() => navigate('admin')}
      />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Bar with Taskbar Toggle, Global Search with Filters, and Dark Mode */}
        <TopNav
          activeTab={activeTab}
          onOpenCreateJD={() => setActiveTab('jd-studio')}
          onOpenUploadCV={() => setActiveTab('candidates')}
          onQuickScan={handleBatchScanEmails}
          isScanning={isScanning}
          isSidebarCollapsed={isSidebarCollapsed}
          onToggleSidebar={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
          onNavigate={navigate}
          onOpenMobileNav={isNarrow ? () => setMobileNavOpen(true) : undefined}
          candidates={candidates}
          jobs={jobs}
          inboundEmails={inboundEmails}
          onSelectCandidate={(cand) => {
            setSelectedCandidateDetail(cand);
            setActiveTab('candidates');
          }}
          onSelectJob={(job) => {
            setSelectedJob(job);
            setActiveTab('jd-studio');
          }}
          currentUser={currentUser}
          onOpenProfileModal={() => navigate('admin')}
        />

        {/* Viewport Content */}
        <main className="flex-1 overflow-y-auto">
          <div key={activeTab} className="anim-page">
          {activeTab === 'dashboard' && (
            <DashboardView
              jobs={jobs}
              candidates={candidates}
              unprocessedEmailsCount={unprocessedEmailsCount}
              publishLogs={publishLogs}
              onNavigate={setActiveTab}
              onSelectJobForBanner={(job) => setSelectedJob(job)}
              onSelectCandidateDetails={(cand) => setSelectedCandidateDetail(cand)}
              onFilterCandidatesByStage={(stage) => {
                setFilterCandidateStage(stage);
                setFilterCandidateJobId('all');
              }}
            />
          )}

          {activeTab === 'jd-studio' && (
            <JDStudioView
              importSlot={
                <DriveImportPanel mode="jd" config={jdImportCfg} onUpdateConfig={setJdImportCfg} jobs={jobs} onAddJob={handleAddJob} makeJob={makeJob} />
              }
              jobs={jobs}
              onAddJob={handleAddJob}
              onSelectJobForBanner={(job) => setSelectedJob(job)}
              onNavigate={setActiveTab}
              onFilterCandidatesByJob={(jobId) => {
                setFilterCandidateJobId(jobId);
                setFilterCandidateStage('all');
              }}
            />
          )}

          {activeTab === 'banner-studio' && (
            <BannerStudioView
              brand={brandKit}
              onUpdateBrand={setBrandKit}
              jobs={jobs}
              selectedJob={selectedJob}
              onSelectJob={setSelectedJob}
              channels={channels}
              onPublishToChannels={(job, socialText) => {
                handlePublishJobToChannels(
                  job.id,
                  channels.map((c) => c.id),
                  socialText
                );
              }}
            />
          )}

          {activeTab === 'channels' && (
            <ChannelsView
              channels={channels}
              onUpdateChannels={setChannels}
              jobs={jobs}
              publishLogs={publishLogs}
              onPublishJobToChannels={handlePublishJobToChannels}
            />
          )}

          {activeTab === 'mailbox' && (
            <MailboxView
              mailboxSettings={mailboxSettings}
              onUpdateSettings={setMailboxSettings}
              inboundEmails={inboundEmails}
              jobs={jobs}
              candidates={candidates}
              onScanAndProcessEmail={handleProcessSingleEmail}
              onBatchScanEmails={handleBatchScanEmails}
              onNavigate={setActiveTab}
              isScanning={isScanning}
              onSendQuickReply={handleSendQuickReply}
            />
          )}

          {activeTab === 'candidates' && (
            <CandidatesView
              driveImportSlot={
                <DriveImportPanel
                  mode="cv"
                  onReplaceCandidate={handleReplaceCandidate}
                  config={driveCfg}
                  onUpdateConfig={setDriveCfg}
                  jobs={jobs}
                  candidates={candidates}
                  onAddCandidate={handleAddCandidate}
                  makeCandidate={makeCandidate}
                />
              }
              candidates={candidates}
              jobs={jobs}
              onAddCandidate={handleAddCandidate}
              onUpdateCandidateStage={handleUpdateCandidateStage}
              onUpdateCandidateNotes={handleUpdateCandidateNotes}
              onUpdateCandidateName={handleUpdateCandidateName}
              selectedCandidateDetail={selectedCandidateDetail}
              onSelectCandidateDetail={setSelectedCandidateDetail}
              initialFilterStage={filterCandidateStage}
              initialFilterJobId={filterCandidateJobId}
              currentUser={currentUser}
              contacts={adminSettings.contacts || []}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              jobs={jobs}
              candidates={candidates}
              minScore={adminSettings.minBenchmarkQualifiedScore || 3.8}
            />
          )}

          {activeTab === 'admin' && (
            <AdminView
              currentUser={currentUser}
              allUsers={[currentUser]}
              onUpdateUsers={() => {}}
              rolePermissions={initialPermissions}
              onUpdatePermissions={() => {}}
              auditLogs={[]}
              onAddAuditLog={handleAddAuditLog}
              candidates={candidates}
              jobs={jobs}
              channels={channels}
              onUpdateChannels={setChannels}
              adminSettings={adminSettings}
              onUpdateAdminSettings={setAdminSettings}
              isDarkMode={isDarkMode}
              onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
              onOpenProfileModal={() => {}}
              profile={profile}
              onUpdateProfile={setProfile}
              storageLabel={storageLabel}
              storageKind={storageKind}
              onChangeStorage={onChangeStorage}
            />
          )}
          </div>
        </main>
      </div>

    </div>
  );
}
