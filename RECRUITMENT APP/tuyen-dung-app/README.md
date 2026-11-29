# Ứng dụng Tuyển dụng (bản dùng chung)

Bản rút từ SEICO Recruitment app, bỏ mọi yếu tố gắn với SEICO, dùng cho một người dùng duy nhất, chạy như artifact thường trên claude.ai.

## Khác biệt so với bản SEICO

| Hạng mục | Bản SEICO (`../lea-os`) | Bản dùng chung (thư mục này) |
|---|---|---|
| Nơi lưu dữ liệu | Cơ sở dữ liệu artifact (bản offline: `D:\A - DATA\00 - WORK\O - SEICO-APP\APP-DATA`) | Cơ sở dữ liệu của artifact trên claude.ai (xem ngoài claude.ai thì dùng bộ nhớ trình duyệt) |
| Tài khoản | Nhiều người, phân quyền, nhật ký kiểm toán | Một tài khoản duy nhất, không phân quyền |
| Dữ liệu ban đầu | 9 JD, 69 ứng viên SEICO, sơ đồ tổ chức SEICO | Trống |
| Ngữ cảnh AI | SEICO (giờ làm việc, hr@seico.vn) | Lấy từ Cài đặt → Hồ sơ người dùng |
| Nguồn CV | Google Drive (bản offline: thư mục ổ D) | Tải tệp lên hoặc Google Drive (thư mục người dùng tự chọn) |
| Biểu đồ lương | Số liệu cố định từ báo cáo SEICO | Tính từ trường "Mức lương" của JD |
| Phím ESC | Không có | Về Trang chủ (Tổng quan) |

## Lưu trữ
- Dữ liệu nằm trong cơ sở dữ liệu của artifact: mỗi JD, ứng viên, kênh là một bản ghi; cài đặt là một bản ghi riêng.
- Cài đặt → Hồ sơ & nơi lưu dữ liệu: xuất và khôi phục bản sao lưu (tệp JSON).
- Mã lưu vào thư mục trên máy (`folderBackend`, `dailyBackup`) vẫn giữ trong `src/lib/storage.ts` nhưng không dùng.

## Biên dịch
```
npm install --legacy-peer-deps   # hoặc dùng chung node_modules của ../lea-os
npm run build                    # ra dist/assets/*, đăng kèm ../tuyen-dung-app.html
```
