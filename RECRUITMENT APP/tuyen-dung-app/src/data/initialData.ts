// Cấu hình khởi tạo dùng chung – không có dữ liệu mẫu, không có thông tin cá nhân.
import { AdminSettings, MailboxSettings, RoleDefinition, RolePermissions } from '../types';

export const initialMailboxSettings: MailboxSettings = {
  emailAddress: '',
  mailServer: '',
  accountId: '',
  passwordMasked: '',
  isConnected: false,
  autoCheckIntervalMinutes: 15,
  lastCheckedAt: '',
  totalReceived: 0,
};

// Bộ tiêu chí chấm CV (benchmark) mặc định – người dùng sửa trong Cài đặt
const BENCHMARK_PROFILES: AdminSettings['benchmarkProfiles'] = [
    {
      id: 'BENCH-01',
      title: 'Chuẩn Tuyển Dụng Toàn Diện (Mặc định 5D)',
      dimensionCount: 5,
      isDefault: true,
      notes: 'Áp dụng cho đa số các vị trí chuyên môn tiêu chuẩn trong công ty',
      dimensions: [
        { id: 'dim_1', name: 'Chuyên môn kỹ thuật & Năng lực lõi', weight: 30 },
        { id: 'dim_2', name: 'Số năm kinh nghiệm thực chiến & Dự án', weight: 25 },
        { id: 'dim_3', name: 'Kỹ năng mềm, Giao tiếp & Làm việc nhóm', weight: 15 },
        { id: 'dim_4', name: 'Trình độ ngoại ngữ & Học vấn chứng chỉ', weight: 15 },
        { id: 'dim_5', name: 'Độ hòa hợp văn hóa & Tinh thần chủ động', weight: 15 },
      ],
    },
    {
      id: 'BENCH-02',
      title: 'Chuẩn Kỹ Thuật Công Nghệ Chuyên Sâu (Tech 5D)',
      dimensionCount: 5,
      isDefault: false,
      notes: 'Đề cao năng lực kiến trúc hệ thống, code clean và kinh nghiệm tải cao',
      dimensions: [
        { id: 'dim_1', name: 'Kỹ năng lập trình & Kiến trúc công nghệ', weight: 40 },
        { id: 'dim_2', name: 'Kinh nghiệm xử lý hệ thống tải cao', weight: 25 },
        { id: 'dim_3', name: 'Khả năng giải quyết bài toán hóc búa (Troubleshooting)', weight: 15 },
        { id: 'dim_4', name: 'Đọc hiểu tài liệu & Tiếng Anh chuyên ngành', weight: 10 },
        { id: 'dim_5', name: 'Tinh thần đóng góp mã nguồn & Văn hóa chia sẻ', weight: 10 },
      ],
    },
    {
      id: 'BENCH-03',
      title: 'Chuẩn Lãnh Đạo & Quản Trị Cấp Cao (6D)',
      dimensionCount: 6,
      isDefault: false,
      notes: 'Đánh giá năng lực chiến lược, phát triển con người và tư duy kinh doanh',
      dimensions: [
        { id: 'dim_1', name: 'Tư duy chiến lược & Định hướng mục tiêu', weight: 25 },
        { id: 'dim_2', name: 'Kỹ năng lãnh đạo & Phát triển đội ngũ', weight: 20 },
        { id: 'dim_3', name: 'Năng lực quản trị rủi ro & Ra quyết định', weight: 20 },
        { id: 'dim_4', name: 'Kỹ năng đàm phán & Thuyết trình cấp cao', weight: 15 },
        { id: 'dim_5', name: 'Trình độ học vấn & Chứng chỉ quản trị quốc tế', weight: 10 },
        { id: 'dim_6', name: 'Tầm nhìn văn hóa & Giá trị cốt lõi', weight: 10 },
      ],
    },
  ];

export const initialAdminSettings: AdminSettings = {
  companyName: '',
  departments: [],
  customIdRules: [],
  orgChartNodes: [],
  idRule: { candidatePrefix: 'UV-', candidateStartNumber: 1001, jobPrefix: 'JD-', jobStartNumber: 1 },
  minBenchmarkQualifiedScore: 3.8,
  benchmarkProfiles: BENCHMARK_PROFILES,
  activeBenchmarkProfileId: 'BENCH-01',
  benchmarkWeights: { technicalSkills: 40, experience: 30, education: 15, culturalFit: 15 },
  allowPublicApplication: false,
  autoNotifyEmail: false,
  autoAssignRecruiter: false,
  adminUsers: [],
  contacts: [],
};

// Ứng dụng một tài khoản: chỉ còn vai trò chủ sở hữu (toàn quyền)
export const initialRoleDefinitions: RoleDefinition[] = [
  { id: 'master_admin', name: 'Chủ sở hữu', description: 'Người dùng duy nhất của ứng dụng, toàn quyền', color: 'bg-[#007AFF] text-white' },
];

export const initialPermissions: RolePermissions = {
  master_admin: [
    'jd_create',
    'jd_publish',
    'jd_canvas_banner',
    'jd_ai_analyzer',
    'mailbox_manage',
    'cv_evaluate',
    'cv_central_view',
    'cv_bulk_download',
    'candidate_compare',
    'candidate_stage_update',
    'candidate_quick_reply',
    'candidate_delete',
    'channels_manage',
    'channels_edit_delete',
    'analytics_view',
    'system_rbac',
    'system_user_edit',
    'system_role_custom',
    'system_id_rules',
    'system_benchmark_config',
    'system_audit_logs',
  ],
  ops_admin: [
    'jd_create',
    'jd_publish',
    'jd_canvas_banner',
    'jd_ai_analyzer',
    'mailbox_manage',
    'cv_evaluate',
    'cv_central_view',
    'cv_bulk_download',
    'candidate_compare',
    'candidate_stage_update',
    'candidate_quick_reply',
    'channels_manage',
    'channels_edit_delete',
    'analytics_view',
    'system_id_rules',
  ],
  member: [
    'jd_create',
    'cv_evaluate',
    'candidate_compare',
    'candidate_quick_reply',
    'channels_manage',
    'channels_edit_delete',
  ],
};
