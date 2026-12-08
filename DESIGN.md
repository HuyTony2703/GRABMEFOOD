# GrabMeFood — hướng thiết kế

> Bản thiết kế **Editorial Guide** lấy cảm hứng từ cấu trúc và ngôn ngữ thị giác của trang web Michelin Guide (đỏ editorial `#BD242A`, nền trắng/kem ấm `#FFFFFF`/`#FAF9F6`, chữ than `#1D1D1B`, typography serif + sans) đã được chủ dự án xác nhận cập nhật ngày 2026-12-07.
> Progress xóa, SSR, public ảnh và private upload staging giữ nguyên theo nghiệm thu GRAB-6..10; không sao chép logo, huy hiệu sao, bài viết hoặc ảnh bản quyền Michelin.

**Trạng thái:** Visual direction cập nhật ngày 2026-12-07 (thay thế palette xanh lá GRAB-2 trước đây).
Nguồn nghiệp vụ: [PRD](docs/PRD.md), [APP-FLOWS](docs/APP-FLOWS.md).
Quyết định chuyển sang một backend không đổi các luồng người dùng; trạng thái lỗi/pending vẫn cần thể hiện trung thực.

## 1. Brief và mức độ tham chiếu

Sinh viên mở web trên máy tính để tìm quán quen thuộc quanh Làng Đại học, xem món và lưu lựa chọn.
Michelin Guide Việt Nam là tham chiếu **cấu trúc trải nghiệm**: navigation gọn, ảnh nội dung lớn,
grid quán, phân cấp tiêu đề rõ, chi tiết quán giàu ảnh và nội dung biên tập.
Không biến thành dashboard giao đồ ăn, không nút đặt bàn/khách sạn, không huy hiệu sao.

Yêu cầu “giống Michelin” không phải quyền sao chép logo, mascot, font riêng, ảnh, wording hoặc pixel layout.
Chỉ mới đọc nội dung index tham chiếu, chưa kiểm chứng UI trong browser; không gọi bản này là bản tái tạo
giao diện đã đối chiếu. Cần review visual thật trước implementation UI.

### Phương án trình bày

- **Editorial guide, quán làm trung tâm:** ảnh/quán và nội dung dẫn đường; phù hợp hướng user đã chọn.
- Directory thuần bảng/danh sách: dễ scan nhưng thiếu trải nghiệm biên tập tham chiếu.
- Marketplace đặt món: sai phạm vi, không chọn.

Hướng editorial guide đã được chủ dự án xác nhận cho lát cắt frontend ngày 2026-11-23;
palette sáng và system sans trong bản render được duyệt theo DEC-082.

## 2. Hướng thị giác đề xuất

- Nền sáng editorial: kết hợp trắng thuần `#FFFFFF` cho bề mặt thẻ/thanh tìm kiếm và kem ấm `#FAF9F6` / `#F6F4EF` cho nền trang & khối biên tập, tạo cảm giác tạp chí ẩm thực rõ ràng trên laptop và điện thoại.
- Brand accent đỏ editorial `#BD242A` (hover `#9E1C21`), đồng bộ phong cách thị giác Michelin Guide nhưng giữ wordmark **GrabMeFood** và nhận diện riêng, không dùng huy hiệu sao hay mascot Michelin.
- Typography: cặp **Spectral** (serif editorial cho tiêu đề quán, bài viết, câu chuyện) + **Be Vietnam Pro** (sans-serif hình học hỗ trợ đầy đủ dấu tiếng Việt cho UI, điều hướng, mô tả và bảng quản trị).
- Ảnh quyết định nhịp trang (tỉ lệ 4:3 cho card quán, 16:9 cho trang chi tiết, 16:10 cho bài viết); không dùng gradient/glass/animation phức tạp để thay ảnh thật.
- Controls và khu vực riêng tư/quản trị dùng chuẩn web quen thuộc trong cùng hệ token, không “trang trí” làm khó nhận biết trạng thái.

## 3. Tokens khởi điểm và phạm vi kiểm chứng

Ba lớp primitive → semantic → component qua CSS variables trong `frontend/src/styles.css`:

| Lớp | Token | Giá trị / sử dụng |
| --- | --- | --- |
| Primitive | neutral-0 / neutral-50 / neutral-100 / neutral-900 | #FFFFFF / #FAF9F6 / #F4F1EA / #1D1D1B |
| Primitive | crimson-700 / crimson-800 / crimson-50 | #BD242A / #9E1C21 / #FDF2F2 |
| Primitive | border-subtle / border-control | #E2E0DC / #706E6A (contrast >= 3:1 trên trắng) |
| Semantic | surface / canvas / text-primary / text-muted | #FFFFFF / #FAF9F6 / #1D1D1B / #595959 |
| Semantic | action / action-hover | #BD242A / #9E1C21 |
| Semantic | unread / destructive | #BD242A; phân biệt bằng chữ/ngữ cảnh, không chỉ màu |
| Component | button-primary-bg / notification-dot-bg | action / unread |
| Component | card-image-ratio / card-radius | 4:3 / 8px |

- Type UI: system sans hỗ trợ tiếng Việt; không cần tải font để đạt demo.
  Display heading ban đầu cùng family, weight 650–700; nếu chọn font khác phải kiểm tra dấu/giấy phép.
- Type scale đề xuất 14/16/20/28/40/56 px; body >=16 px; line-height body 1.5–1.65.
- Spacing 4/8/12/16/24/32/48/64 px; content max 1280 px, gutter desktop 32 px/mobile 16 px.
- Border 1 px, shadow hạn chế; mọi màu text/focus/state phải đo contrast khi render,
  không tuyên bố đạt WCAG chỉ nhờ chọn hex.

## 4. Bố cục theo surface

### Khám phá quán — Operate

```text
GrabMeFood | Quán ăn | Bài viết | Tuyển chọn     Đã lưu | Chuông | VI/EN | Tài khoản
--------------------------------------------------------------------------------
Khám phá quanh Làng Đại học
[Tìm tên quán hoặc món...................................] [Khu vực v]
Kết quả / trạng thái bộ lọc
[Ảnh quán + Lưu]   [Ảnh quán + Lưu]   [Ảnh quán + Lưu]
Tên quán          Tên quán          Tên quán
Khu vực           Món khớp tìm kiếm ...
--------------------------------------------------------------------------------
Nội dung biên tập / tuyển chọn (không làm chìm thao tác tìm quán)
Nhãn dữ liệu demo + nguồn/credit phù hợp
```

Đề xuất grid 3 cột desktop, 2 cột trung bình, 1 cột màn nhỏ; không thêm bộ lọc chưa duyệt.
Card không có điểm sao, CTA đặt hàng, giá khuyến mại hoặc thời gian giao.
Khi query khớp món, nêu món khớp dưới quán thay vì đổi kết quả thành danh sách món.

### Chi tiết quán / món — Read + thao tác lưu

- Breadcrumb, tên, khu vực/địa chỉ, lưu; ảnh lớn, mô tả, menu món, bình luận.
- Món có trang riêng, tên quán cha và link quay lại; giá có nhãn demo.
- Bản đồ ở trang quán, nút “Xem trên Google Maps” góc trên phải của container.
  Không che nhãn/attribution/controls có sẵn trong iframe; lỗi embed vẫn còn link và địa chỉ.
- Ẩn/xóa: không render lại payload đã gỡ từ cache; marker không là card ảnh/tên đầy đủ đã xóa.
  URL ảnh public cũ có thể còn đọc theo quyết định user; không hứa thu hồi cache ảnh.
- Không tự thêm giờ mở cửa, hotline hoặc tọa độ vào brief khi chưa có dữ liệu được duyệt.

### Bài viết và tuyển chọn — Read

- Tên, summary, ảnh có provenance; bài viết có measure khoảng 65–75 ký tự một dòng.
- Tuyển chọn có lời dẫn và liên kết nội dung khả dụng; không liên kết tới hidden payload.
- Comment bài viết, like/share social SDK hoặc newsletter chưa nằm trong phạm vi.
  Chia sẻ URL/preview là yêu cầu kỹ thuật, không mặc định cần widget social.

### Đã lưu / random — Operate

- Tách tab Quán và Món; danh sách bộ sưu tập riêng, loại bộ hiển thị rõ.
- Một thao tác lưu chọn một bộ phù hợp loại; muốn thêm vào bộ khác thì thao tác riêng (DEC-045).
- Random nằm trong khu đã lưu: “Toàn bộ đã lưu” hoặc “Tự chọn các mục”; không có mode riêng theo bộ (DEC-046).
- Login từ thao tác cá nhân quay lại trang nguồn; không tự gửi/lưu, cần user xác nhận lại (DEC-048).
- Kết quả cho phép mở chi tiết và random tiếp; không vòng quay gây chờ, không tuyên bố tránh lặp.
- Không mục hợp lệ: giải thích “Chưa có mục khả dụng để chọn”, gợi ý lưu thêm/chọn lại.
- Marker hiển thị “Không còn khả dụng”; thao tác bỏ marker chờ chốt OQ-07/G2-P04.

### Thông báo — Operate

- Chuông là button có accessible name và trạng thái expanded; chấm đỏ không là thông tin duy nhất:
  screen reader nhận “Thông báo, có mục chưa đọc”.
- Panel/list có empty/loading/error, thời gian, phân biệt unread bằng ký hiệu và text weight.
- Đọc một mục điều hướng có kiểm tra đích; không còn đích thì giải thích thay vì link chết.
- Mark all dùng cutoff snapshot, không vô tình đọc luôn thông báo vừa đến.
- Dùng native button/link; keyboard focus rõ, Esc đóng panel và trả focus chuông.

### Quản trị — Operate

- Navigation riêng; bảng/list dữ liệu, form vi/en, trạng thái Công khai/Ẩn và thao tác Xóa.
- Không có Nháp/Chờ duyệt.
- Đã chọn progress xóa: chặn hiển thị/sử dụng trước, “Đang xử lý xóa”, chỉ đủ receipts mới báo hoàn tất;
  lỗi giữ chưa hoàn tất và retry an toàn. Không phải trạng thái Nháp nội dung.
- Xóa/khóa có bước xác nhận và tóm tắt tác động; chỉ báo hoàn tất từng bước khi có xác nhận tương ứng (DEC-047).
- Lỗi Auth/DB một phần phải hiện trạng thái pending/partial và nút thử lại hợp lệ,
  không toast “thành công” khi chỉ hoàn tất một bước.
- Local command thành công và thông báo đã phát/cleanup liên dịch vụ hoàn tất là kết quả khác nhau.
  UI không phơi schema/chi tiết hạ tầng nhưng phải phân biệt xóa đang xử lý và đã hoàn tất.
- Catalog/Account dependency lỗi phải cho thử lại, không hiển thị như không có kết quả hoặc tự cho thao tác.
  Realtime chậm không tự mất nội dung đã lưu; notification state phải đồng bộ lại với owner.
- Không tự thêm dashboard analytics, báo cáo kinh doanh hoặc quản trị role đầy đủ.

## 5. Component inventory đề xuất

Shell/header, locale switcher, search field, area filter, restaurant card, dish card, media gallery,
save-to-collection dialog, collection list, unavailable marker, random picker/result,
comment thread one-level, notification bell/panel, pagination, admin content form,
account row, destructive confirm, inline error/empty/loading.
Không chọn component library trước khi kiểm tra nhu cầu; không dùng native mobile rules làm chuẩn web.

## 6. Responsive và accessibility

- Desktop là ưu tiên: kiểm tra 1280 và 1440 px; điện thoại kiểm tra 390 px và zoom 200%.
  Đây là đề xuất kích thước nghiệm thu, chưa thay yêu cầu “điện thoại dùng được”.
- Navigation co lại nhưng mọi chức năng vẫn truy cập được; không ép app mobile riêng.
- Grid reflow; ảnh có width/height hoặc aspect-ratio tránh layout shift; lazy-load dưới fold.
- Semantic landmarks/headings, label thật cho input, thông báo lỗi gắn field; không chỉ placeholder.
- Mọi thao tác có keyboard, focus visible/không bị sticky header che; modal focus trap/restore đúng.
- Touch target đề xuất 44 CSS px cho controls quan trọng; không nhầm px web với pt/dp native.
- Contrast mục tiêu: text thường 4.5:1, large text và control có nghĩa 3:1 theo vai trò.
- Reduced motion; không animation bắt buộc để xem nội dung; không dùng màu làm dấu unread duy nhất.
- Chuỗi tiếng Anh dài, tên tiếng Việt có dấu, giá/địa chỉ dài phải wrap mà không phá button/card.
- Iframe có title; ảnh alt theo locale; ảnh trang trí không tạo noise cho screen reader.

## 7. Asset và nội dung

Mỗi asset có provenance nguồn/giấy phép hoặc AI, credit và alt.
Không fetch ảnh từ Maps/Michelin như placeholder; không giả ảnh AI là ảnh quán thật.
Nhãn đề xuất: “Dữ liệu demo: món, giá và mô tả có thể không phản ánh thực tế.”
English copy và vị trí nhãn chờ review; thông tin bắt buộc không bị giấu ở footer duy nhất.
Không tạo/gọi dịch vụ AI trong công việc thiết kế tài liệu này.

## 8. Evidence và review còn thiếu

**Đối chiếu hiện hành:** visual baseline atlas đã duyệt (DEC-082), có [wireframe UX](docs/superpowers/specs/2026-11-23-grab2-wireframes.md) và [render evidence](docs/evidence/grab2-wireframe-render-2026-11-23/README.md). Theo DEC-063, runtime theo GRAB-7/8/9 và tổng hợp GRAB-10; Narrator và Realtime chưa nghiệm thu trên sản phẩm. Các bullet ngày 2026-11-23 dưới đây là lịch sử lát cắt discovery, không phải hiện trạng tất cả route hoặc gate đóng ticket thiết kế.

- UI UX Pro Max: chạy tìm UX cho thông báo; kết quả đầu quá rộng, đã thu hẹp truy vấn.
  Dùng guidance web về button semantics, accessible name/state/focus; không áp kết quả native back-button.
- Impeccable: đọc shape/new-work/mode-operate để phân biệt guide/read và admin/operate.
  Không chạy context launcher vì có thể tải binary; không có screenshot critique hoặc detector result.
- Visual companion chưa dùng; review này mới dùng Chrome headless 157.0.8103.79 qua
  DevTools Protocol ở local, không phải thiết bị thật hoặc browser manual review.
- Progress local 2026-11-23: editorial discovery có header/nav, hero/search, CSS-only feature
  minh họa và results/empty state; restaurant/dish detail cùng article/selection presentation
  components chỉ có test fixtures và chưa nối route/runtime data. Production SSR `/` trả HTTP 200.
  Review headless Chrome ghi tại `docs/evidence/homepage-ui-review-2026-11-23/`:
  1280×900, 1440×1000 và 390×844; không thấy horizontal overflow.
  Keyboard Tab qua home, nav, search, area và feature link; visible controls có outline 3px,
  các focus target quan sát được không bị viewport che.
  Contrast đo từ computed foreground/background bằng công thức WCAG: text 5.53:1–16.2:1,
  placeholder 6.02:1; control border ban đầu #cbd5ce chỉ 1.51:1 trên trắng.
  Đổi border search/select sang #7b8b80; browser đo 3.59:1, có regression test tối thiểu 3:1.
  Hiện frontend `npm test` 29/29; `npm run build` TypeScript/client/SSR pass;
  `npm audit --audit-level=moderate` 0 vulnerabilities. Đây chỉ là headless homepage evidence,
  không audit zoom, browser thật, nội dung runtime, các route detail/editorial, API, Auth/RLS
  hoặc visual baseline toàn sản phẩm. Không có ảnh/quán thật, dữ liệu runtime, Michelin assets/copy.
- Review discovery độc lập không có Critical/Important; assertion heading-order/separation đã bổ sung.
  Review hiện tại không thay acceptance sản phẩm hoặc GRAB-2.
- Impeccable detector cho các UI file: `[]`; đây chỉ là kiểm tra cơ học, không thay visual review.
