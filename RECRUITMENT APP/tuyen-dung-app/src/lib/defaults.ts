// Cấu hình mặc định của Ứng dụng Tuyển dụng: không có dữ liệu mẫu, không gắn với doanh nghiệp nào.
import { AdminSettings, ConnectedChannel, JobPosition } from '../types';
import { initialAdminSettings } from '../data/initialData';

type Any = any;

export const DEFAULT_ADMIN: AdminSettings = {
  ...initialAdminSettings,
  companyName: '',
  departments: [],
  customIdRules: [],
  orgChartNodes: [],
  idRule: { candidatePrefix: 'UV-', candidateStartNumber: 1001, jobPrefix: 'JD-', jobStartNumber: 1 },
  minBenchmarkQualifiedScore: 3.8,
  benchmarkProfiles: initialAdminSettings.benchmarkProfiles,
  activeBenchmarkProfileId: 'BENCH-01',
  adminUsers: [],
  contacts: [],
};

// Hồ sơ người dùng duy nhất của ứng dụng
export interface UserProfileCfg { fullName: string; jobTitle: string; organization: string; email: string; phone: string; website: string; workingHours: string }
export const DEFAULT_PROFILE: UserProfileCfg = { fullName: '', jobTitle: '', organization: '', email: '', phone: '', website: '', workingHours: '' };

// ---- Bộ chuyển đổi dữ liệu đã có trong cơ sở dữ liệu (bản artifact trước) sang cấu trúc của ứng dụng ----
export function toJob(d: Any): JobPosition {
  return {
    ...d,
    title: d.title || '',
    department: d.department || '',
    level: d.level || 'Middle',
    salaryRange: d.salaryRange || 'Thỏa thuận',
    location: d.location || '',
    summary: d.summary ?? d.description ?? '',
    responsibilities: d.responsibilities || [],
    requirements: d.requirements || [],
    niceToHave: d.niceToHave || [],
    benefits: d.benefits || [],
    benchmarkCriteria: d.benchmarkCriteria || { technicalSkills: [], minExperienceYears: 0, educationLevel: '', culturalFitTraits: [] },
    status: d.status || 'Draft',
    createdAt: d.createdAt || '',
    totalApplicants: d.totalApplicants || 0,
  };
}

const platformOf = (n: string): Any => {
  const s = n.toLowerCase();
  if (s.includes('topcv')) return 'topcv';
  if (s.includes('vietnamworks')) return 'vietnamworks';
  if (s.includes('linkedin')) return 'linkedin';
  if (s.includes('facebook') || s.includes('fanpage')) return 'facebook';
  return 'internal';
};

export function toChannel(d: Any): ConnectedChannel {
  return {
    ...d,
    name: d.name || '',
    webUrl: d.webUrl || d.channelUrl || '',
    accountId: d.accountId || '',
    passwordMasked: '',
    status: d.status === 'Disconnected' ? 'Error' : d.status || 'Connected',
    lastPublishedAt: d.lastPublishedAt || d.lastSyncedAt || '',
    totalJobsPosted: d.totalJobsPosted ?? d.publishedJobsCount ?? 0,
    autoSync: false,
    platformType: d.platformType || platformOf(d.name || ''),
  };
}
// Không lưu mật khẩu kênh vào cơ sở dữ liệu dùng chung
export const fromChannel = (c: ConnectedChannel) => ({ ...c, passwordMasked: '' });

// Không lưu toàn văn CV (bảo vệ dữ liệu cá nhân ứng viên)
export const fromCandidate = (c: Any) => {
  const { rawCvText, ...rest } = c;
  return rest;
};

// Cấp mã JD theo quy tắc trong Cài đặt: tiền tố + số lớn nhất hiện có + 1
export function nextJobId(jobs: Any[], rule: Any) {
  const prefix = rule?.jobPrefix || 'JD-';
  const start = Number(rule?.jobStartNumber) || 1;
  const max = jobs.reduce((m, j) => (String(j.id).startsWith(prefix) ? Math.max(m, Number(String(j.id).slice(prefix.length)) || 0) : m), start - 1);
  return `${prefix}${max + 1}`;
}

// Cấp mã ứng viên duy nhất: số lớn nhất hiện có + 1 (không trùng khi đã xóa hồ sơ)
export function nextCandidateId(cands: Any[], rule: Any) {
  const prefix = rule?.candidatePrefix || 'UV-';
  const start = Number(rule?.candidateStartNumber) || 1001;
  const max = cands.reduce((m, c) => (c.id.startsWith(prefix) ? Math.max(m, Number(c.id.slice(prefix.length)) || 0) : m), start - 1);
  return `${prefix}${max + 1}`;
}

