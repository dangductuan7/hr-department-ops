# Ứng dụng Tuyển dụng (bản dùng chung)

Bản rút từ SEICO Recruitment app, bỏ mọi yếu tố gắn với SEICO, dùng cho một người dùng duy nhất, dữ liệu lưu trên máy.

## Khác biệt so với bản SEICO

| Hạng mục | Bản SEICO (`../lea-os`) | Bản dùng chung (thư mục này) |
|---|---|---|
| Nơi lưu dữ liệu | Cơ sở dữ liệu artifact (bản offline: `D:\A - DATA\00 - WORK\O - SEICO-APP\APP-DATA`) | Cơ sở dữ liệu của artifact trên claude.ai (xem ngoài claude.ai thì dùng bộ nhớ trình duyệt) |
| Tài khoản | Nhiều người, phân quyền, nhật ký kiểm toán | Một tài khoản duy nhất, không phân quyền |
| Dữ liệu ban đầu | 9 JD, 69 ứng viên SEICO, sơ đồ tổ chức SEICO | Trống |
| Ngữ cảnh AI | SEICO (giờ làm việc, hr@seico.vn) | Lấy từ Cài đặt → Hồ sơ người dùng |
| Nguồn CV | Google Drive (bản offline: thư mục ổ D) | Thư mục trên máy hoặc Google Drive, người dùng tự chọn |
| Biểu đồ lương | Số liệu cố định từ báo cáo SEICO | Tính từ trường "Mức lương" của JD |
| Phím ESC | Không có | Về Trang chủ (Tổng quan) |

## Lưu trữ
- Mỗi bảng dữ liệu là một tệp JSON trong thư mục đã chọn; ghi qua tệp tạm, giữ bản `.bak`.
- Sao lưu tự động mỗi ngày vào `sao-luu/YYYY-MM-DD`, giữ 30 bản.
- Cài đặt → Hồ sơ & nơi lưu dữ liệu: đổi nơi lưu (chép dữ liệu sang), xuất/khôi phục bản sao lưu.

## Biên dịch
```
npm install --legacy-peer-deps   # hoặc dùng chung node_modules của ../lea-os
npm run build                    # ra dist/assets/*, đăng kèm ../tuyen-dung-app.html
```
