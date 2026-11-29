// Giữ tạm tệp CV người dùng vừa chọn trong phiên làm việc (chỉ trong bộ nhớ trình duyệt, không lưu, không tải lên)
// để nút "Xem CV chi tiết" mở lại được. Đóng hoặc tải lại trang thì mất.
const byKey = new Map<string, File>();
export function rememberCv(file: File, key?: string) {
  if (key) byKey.set(key, file);
  byKey.set('name:' + file.name, file);
}
export function findCv(key?: string, name?: string): File | null {
  return (key && byKey.get(key)) || (name && byKey.get('name:' + name)) || null;
}
