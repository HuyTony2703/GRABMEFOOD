# GRAB-2 — thiết kế bản render wireframe độ trung tính thấp

**Trạng thái:** Bản thiết kế chờ chủ dự án duyệt; chưa tạo render.

## Ý định

Biến wireframe text đã được duyệt tại `docs/superpowers/specs/2026-11-23-grab2-wireframes.md` thành một atlas tĩnh có thể xem ở desktop/mobile. Render giúp review bố cục, ưu tiên nội dung và reflow; không nhằm duyệt visual identity hay kiểm thử ứng dụng.

## Các cách đã cân nhắc

1. **Atlas HTML tĩnh, grayscale, responsive — hướng đã chọn.** Một file HTML self-contained, phân đoạn theo nhóm màn hình; CSS thuần đổi bố cục theo viewport; có chú thích trạng thái và requirement. Ưu điểm: dễ xem và kiểm tra tại nhiều kích cỡ, không cài package. Hạn chế: không có hành vi thật, không thay product route.
2. **Ảnh wireframe rời cho từng màn.** Dễ nhúng vào tài liệu nhưng chỉnh sửa/duy trì breakpoint và trạng thái kém trực quan; không chọn.
3. **Mockup độ trung thực cao.** Không chọn vì palette/type/layout candidate chưa được chủ dự án duyệt; dễ tạo baseline ngầm.

## Đầu ra dự kiến

- `docs/evidence/grab2-wireframe-render-2026-11-23/index.html`: atlas tĩnh gồm các nhóm PUBLIC (khám phá, quán, món, bài viết/tuyển chọn), PERSONAL (auth, lưu/bộ sưu tập, random, bình luận/thông báo) và ADMIN (nội dung, bình luận/tài khoản, gửi thông báo).
- CSS trong cùng file, mobile-first reflow ở màn hẹp nhưng giữ nguyên năng lực desktop; bản render không tự thêm menu, URL hay hành vi.
- Khối chú thích có nhãn `ĐÃ XÁC NHẬN`, `ĐỀ XUẤT CHỜ DUYỆT`, `OPEN QUESTION/TBD`; nội dung minh họa dùng placeholder, không dùng tên quán/ảnh/asset thương hiệu thật.
- Screenshot evidence cho desktop và mobile, lưu cạnh atlas sau khi kiểm tra đúng viewport/nội dung.

## Giới hạn và ràng buộc

- Không thêm JavaScript, package, route, API, runtime data, Auth, hoặc tương tác giả làm như chức năng chạy được.
- Không dùng màu/typography candidate như quyết định; dùng thang grayscale và system font chỉ để phân tầng wireframe.
- Không thay đổi feature, acceptance, URL policy, localization, map provider, admin authorization hoặc các OQ chưa được giải quyết.
- Không cập nhật Jira/Cloud; không stage/commit/push.
- Evidence chỉ là render tĩnh và kiểm tra thị giác/keyboard ở file atlas; không chứng minh frontend thật, browser/device production, Data API/Auth/RLS hay GRAB-2 Done.

## Kiểm tra dự kiến

- Mở atlas bằng Chrome đã có sẵn, không cài tooling; xem tại desktop 1280px và mobile 390px.
- Kiểm tra không tràn ngang; các bảng admin phải reflow/đọc được; kiểm tra heading/landmark, Tab order và focus visibility nếu trang có anchor/controls.
- Đo contrast của chữ và đường viền grayscale được dùng để truyền đạt ranh giới; ghi số liệu như thuộc render tĩnh, không tuyên bố audit accessibility hoàn chỉnh.
- Chụp và mở lại screenshot để xác nhận đúng nội dung/kích cỡ; `git diff --check`; rà status để bảo toàn thay đổi có trước.

## Sau review

Chủ dự án duyệt hoặc yêu cầu chỉnh atlas. Chỉ sau khi duyệt render và đủ checklist theo acceptance Jira mới xem xét đề xuất GRAB-2 Done; không tự đổi status. Khi tạo HTML/tài liệu text, hỏi riêng chủ dự án có muốn upload lên Atlassian Artifacts hay không; không upload nếu chưa được đồng ý.
