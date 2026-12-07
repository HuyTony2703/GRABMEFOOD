# GRAB-2 — mở rộng atlas với trạng thái dialog

**Trạng thái:** Brief thiết kế chờ chủ dự án duyệt; chưa sửa atlas.

## Ý định

Mở rộng atlas low-fi hiện có để minh họa hai trạng thái còn thiếu được chủ dự án chọn cho bước thiết kế tiếp theo:

1. Từ entry `Lưu` đến dialog chọn một bộ phù hợp loại, có lựa chọn tạo bộ mới.
2. Dialog xác nhận admin nguy hiểm với vùng tác động placeholder và các trạng thái pending/partial/complete.

Mục tiêu là giúp review cấu trúc và mối liên hệ với DEC-045/047; không mô phỏng chức năng chạy được.

## Hướng đã chọn và phương án khác

- **Mở rộng atlas hiện tại (chủ dự án chọn):** thêm hai panel trạng thái vào cùng atlas, giữ nhóm `Bình luận & thông báo` riêng, giữ reflow hiện tại và danh sách thông báo. Ưu điểm: một nguồn review duy nhất, không trùng lặp.
- **Tạo atlas bổ sung riêng:** giữ bản đã duyệt nguyên trạng nhưng khiến reviewer phải đối chiếu hai artifact; không chọn.
- **Mockup fidelity cao:** có thể giúp xem visual identity nhưng visual direction/tokens vẫn là candidate và chưa được duyệt làm baseline; ngoài phạm vi bước này.

## Nội dung/giới hạn

- Dialog lưu chỉ thể hiện một lựa chọn bộ phù hợp loại cho mỗi thao tác; thêm cùng mục vào bộ khác là thao tác lưu khác (DEC-045). Không thêm random-by-collection. Tên/đổi/xóa/bỏ lưu vẫn theo OQ-07.
- Dialog admin có nhãn hành động placeholder, tóm tắt tác động placeholder, affordance hủy/xác nhận được đánh dấu là gợi ý trình bày, và pending/partial/complete. Không điền tác động chưa được xác nhận hoặc tạo copy/contract backend mới; giữ nguyên DEC-047 và OQ-11/OQ-12/OQ-21.
- Notification tiếp tục là list, không thêm panel hoặc URL.
- Mobile tiếp tục dùng responsive reflow; không tạo board riêng từng màn. Chỉ thêm trạng thái mới vào reflow hiện tại.
- Giữ grayscale/system font/placeholder; không dùng data/asset thật, không thêm JavaScript, dependency, product route, API, Auth hoặc runtime behavior.
- Không chốt visual baseline, không đóng OQ, không đổi Jira/Cloud hoặc trạng thái GRAB-2. Không stage/commit/push.

## Artifact và kiểm tra dự kiến

- Sửa `docs/evidence/grab2-wireframe-render-2026-11-23/index.html` và ghi lại các screenshot desktop/mobile hiện có sau owner approval brief.
- Kiểm tra cấu trúc/nhãn traceability, responsive/overflow tại viewport sweep đã dùng, keyboard focus visibility và contrast text/boundary; xem lại desktop/mobile và full-page screenshot.
- Đồng bộ evidence README, DECISIONS và B1 chỉ với kết quả thực sự đo được. Những kiểm tra browser zoom/text scaling thực, bilingual/long-copy và assistive technology vẫn cần ghi giới hạn.
- Dừng sau khi hoàn thành bản mở rộng để chủ dự án review; không tự tuyên bố acceptance GRAB-2 hoàn tất.
