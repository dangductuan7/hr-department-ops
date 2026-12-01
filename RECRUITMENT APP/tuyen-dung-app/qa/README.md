# QA/QC Recruitment app

Dữ liệu giả lập: 6 JD, 31 ứng viên, 3 email, 2 kênh (`seed.js`), AI và Google Drive giả lập (`mock.js`).

```
cd dist && python3 -m http.server 8766   # chạy bản build
node qa/audit.js    # bấm mọi nút 2 tầng, ghi lỗi, thao tác ghi dữ liệu, tệp tải xuống -> audit.json
node qa/scen.js     # kịch bản dữ liệu chính
node qa/scen2.js    # biểu mẫu Cài đặt, kênh, ghi chú, JD
node qa/ana.js      # đối chiếu Báo cáo & Phân tích, Excel, CSV với expected.json
node qa/resp.js     # tràn ngang ở 360–1920 px
node qa/local.js    # chọn thư mục CV trên máy (qa/CVs), nhập, chống trùng, không gửi tệp lên mạng
node qa/local2.js   # bố cục, CV chưa đánh giá và chấm lại, nhập JD từ thư mục (qa/JDs)
node qa/nojd.js     # chưa có JD nào: mọi CV vào danh sách 'Chưa đánh giá'
node qa/feat3.js    # đường dẫn thư mục trên máy, bộ nhận diện (qa/brand.md), gợi ý prompt ảnh
node qa/cvview.js   # nút 'Xem CV chi tiết': tệp trong phiên, PDF (qa/CVs2), chọn lại tệp, Google Drive
```
node qa/anim.js     # hiệu ứng chuyển động: chuyển thẻ, nút, cửa sổ con, thông báo, chế độ giảm chuyển động
```
expected.json phụ thuộc ngày chạy (dữ liệu mẫu có ngày cố định); bản hiện tại tính cho 01/12/2026, chạy ngày khác cần tính lại.
```
