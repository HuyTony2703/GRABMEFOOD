# GrabMeFood — wireframe GRAB-2

**Phạm vi:** mô tả cấu trúc giao diện đã dùng làm đầu vào cho atlas tĩnh và
frontend. Không phải bằng chứng runtime hoặc acceptance của backend/database
monolith. Xem [PRD](../../PRD.md), [APP-FLOWS](../../APP-FLOWS.md) và
[DESIGN](../../../DESIGN.md) để đối chiếu nghiệp vụ, trạng thái và hình ảnh.

## Public

- Khám phá quán: tìm tên quán/món, lọc khu vực, thẻ kết quả có tên, ảnh phù hợp,
  vùng và affordance lưu; empty/error riêng, có retry khi lỗi.
- Chi tiết quán: tên/địa chỉ trước; ảnh và bản đồ cạnh nhau trên desktop,
  tiếp đến giới thiệu, danh sách món và bình luận; mobile reflow tuần tự.
- Chi tiết món: liên kết quán cha, tên/lưu, ảnh, mô tả/giá và bình luận.
- Bài viết/tuyển chọn: danh sách có loại, trang chi tiết theo loại.

## Personal

- Entry Auth: email/mật khẩu, tạo tài khoản, Google, khôi phục; sau đăng nhập
  quay lại ngữ cảnh cũ và user tự xác nhận lại thao tác.
- Bộ sưu tập riêng: hai tab Quán/Món; dialog lưu chọn **một bộ đúng loại**
  mỗi thao tác. Dialog ở frontend hiện là minh họa, không lưu dữ liệu thật.
- Random: chọn loại, chọn toàn bộ mục đã lưu hoặc tự chọn, bắt đầu, xem kết
  quả và có thể random tiếp; mục không khả dụng không được trả về.
- Bình luận: reply thụt một cấp, tác giả có affordance sửa/xóa; admin chỉ xóa
  bình luận của người khác.
- Chuông: danh sách thông báo, preview/trạng thái đọc/thời gian; nội dung đích
  đã gỡ phải có fallback không lộ nội dung cũ.

## Admin

- Nội dung: list trước, editor minh họa sau; ẩn/xóa và quản trị user có xác
  nhận phạm vi/tác động, biểu diễn đang xử lý/thất bại một phần/hoàn tất.
- Broadcast xác nhận phạm vi người nhận; không tự gửi khi chỉ mở dialog.

## UX và giới hạn

Desktop-first, mobile reflow; VI/EN; keyboard/focus, contrast và screen reader
cần kiểm riêng. Atlas/capture là artifact thiết kế, **không** chứng minh các
request, phân quyền, Realtime, tích hợp dữ liệu thật hoặc demo trên thiết bị.
Không dùng ảnh/nhận diện Michelin hay dữ liệu quán thật chưa kiểm quyền.
Copy VI/EN cuối, map provider, URL, retention và fallback còn chờ review.
