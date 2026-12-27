# Nghiệm thu hero Hệ Mặt Trời (27/12/2026)

Hero chỉ chạy animation. Phần chọn hành tinh, xoay và phóng to trong plan ban đầu đã được bỏ theo yêu cầu.

Môi trường: Windows 11, Chromium chạy ẩn, GPU AMD Radeon tích hợp, bản build production, dữ liệu thật.
"Điện thoại" ở đây là giả lập trong Chromium trên máy tính, chưa phải máy thật.

## Kiểm tra mã

`type-check`, `lint`, `build`: không lỗi. `npm test`: 51/51 (8 mục mới trong `tests/solar-system.test.ts`).

## Số đo

Trình duyệt đã mở sẵn. "Trước": trung vị 3 lần tải. "Sau": trung vị của từng lượt, đo 3 lượt, mỗi lượt 3 lần tải.

| Khung nhìn | LCP trước | LCP sau | CLS trước / sau | Khung hình/giây trước / sau |
| - | - | - | - | - |
| 1440x900 | 1072 ms | 260-440 ms | 0 / 0 | 60 / 60 |
| 1024x768 | 1104 ms | 280-312 ms | 0 / 0 | 60 / 60 |
| 390x844 | 1096 ms | 240-300 ms | 0 / 0 | 60 / 60 |

- LCP giảm chủ yếu vì trang chủ không còn hiện dần từ trong suốt (`page-enter`).
- Giả lập điện thoại với CPU chậm 4 lần: 60 khung hình/giây, cảnh không phải tự hạ độ phân giải.
- Cảnh 3D thay nền CSS sau khoảng 3-5 giây khi chưa có cache shader.
- Trình duyệt vừa khởi động với hồ sơ trống: hiển thị lần đầu khoảng 2,8-3,0 giây. Bỏ hệ hành tinh CSS thì khoảng 2,2 giây.
  Đo trước khi bỏ phần thao tác; chưa đo bản cũ của trang trong điều kiện này.

## Kiểm tra trên trình duyệt: 33/33 đạt

Rê, bấm và kéo chuột không làm thay đổi cảnh; phím Tab trong hero chỉ dừng ở các liên kết; con lăn và vuốt chạm cuộn trang;
dừng khi khuất, đổi kích thước, mất ngữ cảnh GPU, giảm chuyển động, tắt WebGL, khách mới, cuộn nhanh,
đổi ngôn ngữ, quay lại từ trang chi tiết.

## Thanh đầu trang trên điện thoại

Trước đây nút menu bị đẩy ra ngoài màn hình. Dưới 460 px giờ chỉ hiện logo, ẩn chữ tên trang.
Đã thử `/` và `/blog` ở 320, 360, 390, 430, 459, 460, 768, 1279 và 1280 px: không tràn, menu mở được.

## Chưa xác minh

- Điện thoại thật, Safari, Firefox.
- Chuyển tab thật (mới kiểm khi hero khuất do cuộn; hai trường hợp dùng chung điều kiện dừng).
- Hiệu ứng thẻ dự án và nhóm kỹ năng: dữ liệu hiện không có mục nổi bật nào để hiển thị.
