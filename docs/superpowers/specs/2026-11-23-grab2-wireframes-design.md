# GRAB-2 — thiết kế gói wireframe

**Trạng thái:** Bản thiết kế chờ chủ dự án duyệt; chưa phải wireframe hoặc visual baseline được duyệt.

## Ý định

Hoàn thiện phần còn thiếu của GRAB-2 bằng một bộ wireframe độ trung tính thấp, bao phủ luồng đã xác nhận trong `docs/PRD.md` và `docs/APP-FLOWS.md`. Mục tiêu là để chủ dự án review cấu trúc màn hình, chuyển trạng thái và các điểm cần quyết định trước khi đầu tư mockup chi tiết hoặc nối sản phẩm.

## Các cách đã cân nhắc

1. **Wireframe trung tính trước — khuyến nghị theo lựa chọn của chủ dự án.** Dùng khối, nhãn và chú thích thay vì chốt màu/ảnh/copy. Ưu điểm: làm rõ cấu trúc và trạng thái nhưng ít tạo quyết định thị giác/nghiệp vụ ngầm. Hạn chế: không chứng minh visual baseline.
2. **Mockup độ trung thực cao ngay.** Dễ hình dung hơn nhưng có rủi ro biến các đề xuất/TBD của nhóm 2 thành lựa chọn mặc định; không chọn ở giai đoạn này.
3. **Tiếp tục code các component UI độc lập.** Không đáp ứng phần wireframe/mockup được duyệt còn thiếu của GRAB-2; tạm hoãn.

## Phạm vi đầu ra

Một tài liệu wireframe review được đặt cạnh tài liệu thiết kế, gồm:

- Bản đồ điều hướng và các screen group.
- Wireframe desktop và mobile cho các luồng công khai, tài khoản, bộ sưu tập/random, bình luận/thông báo và quản trị.
- Các trạng thái loading, empty, error, unavailable và tiến trình xóa ở những nơi PRD/APP-FLOWS yêu cầu.
- Bảng trace từng màn/luồng về requirement ID và nhãn trạng thái: `ĐÃ XÁC NHẬN`, `ĐỀ XUẤT CHỜ DUYỆT`, `OPEN QUESTION/TBD`.
- Checklist review keyboard, responsive và accessibility ở mức thiết kế; không ghi như kết quả kiểm thử.

Các wireframe là tài liệu thảo luận, không phải đặc tả API, schema, copy cuối, design system đã duyệt hay quyền triển khai. Chi tiết được phép dùng làm khung: discovery lấy quán làm trung tâm; trang quán dẫn đến món; bài viết/tuyển chọn; khu vực cá nhân; thao tác bình luận một cấp; chuông thông báo; và khu quản trị chỉ dành cho admin.

## Ngoài phạm vi và chống quyết định ngầm

- Không viết/chỉnh code ứng dụng, tạo route hoặc nối dữ liệu/API/Auth.
- Không sửa requirement, business rule, kiến trúc, quyền dữ liệu, Jira hoặc Cloud.
- Không tự chốt URL/localization policy, provider map, account linking, return-after-login, quy tắc bộ sưu tập, lựa chọn tập random, fallback đích thông báo, giới hạn nhập liệu, bootstrap admin hoặc semantics retention/cleanup.
- Không thêm tính năng ngoài PRD (ví dụ like, rating, booking, đặt món, chia sẻ bộ sưu tập).
- Không tuyên bố GRAB-2 Done hoặc visual baseline đã nghiệm thu.

## Ràng buộc và nguồn

- Nguồn chuẩn nghiệp vụ: `docs/PRD.md`, `docs/DOMAIN.md`, `docs/APP-FLOWS.md`, `docs/DECISIONS.md`.
- Hướng hình ảnh chỉ tham chiếu: `DESIGN.md`; hướng sáng/editorial và accent xanh vẫn là candidate, không được xem là duyệt visual baseline.
- Quyền thao tác và kiến trúc hiện hành: `AGENTS.md`, `README.md`; không dùng
  hướng năm service đã bị thay thế để nghiệm thu UX/frontend.
- Không dùng ảnh/brand/copy Michelin hoặc quán thật chưa có quyền; wireframe dùng placeholder trung tính, không giả nội dung thật.
- Thay đổi chỉ là tài liệu local; giữ nguyên mọi thay đổi chưa commit có sẵn; không stage/commit/push.

## Phần để người thực hiện tự quyết trong phạm vi

- Dùng ASCII/Markdown wireframe trong một tài liệu để dễ review Git, không thêm dependency hay công cụ.
- Tổ chức các màn thành nhóm theo requirement/dependency; nếu một màn chứa hành vi chưa chốt, gắn chú thích ngay cạnh điểm đó và liên kết OQ tương ứng trong DECISIONS.
- Dùng viewport desktop/mobile candidate từ DESIGN như góc nhìn minh họa, ghi rõ đây không phải kích thước acceptance mới.
- Kết thúc bằng checklist quyết định cần chủ dự án review; không tự trả lời thay chủ dự án.

## Điểm dừng

Sau khi có tài liệu wireframe, checklist tự kiểm tra liên kết/ID và rà soát giới hạn, dừng để chủ dự án review. Chỉ sau khi duyệt wireframe mới xem xét kế hoạch mockup hoặc triển khai. Việc cập nhật Jira Done cần quyền riêng và evidence acceptance đầy đủ.
