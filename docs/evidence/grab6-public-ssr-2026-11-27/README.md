# GRAB-6 — public SSR, báo cáo kiểm chứng

**Mốc hiện hành: owner đã nghiệm thu GRAB-6.** Sau lượt chạy lại `npm run build`
và `node ..\database\checks\grab6-browser.mjs` từ `frontend/`, owner báo
browser **37 kiểm/0 lỗi** và xác nhận nghiệm thu; Jira đã chuyển Done.
Test local agent chạy lại **59/59**, build đạt và server-error check **0 lỗi**.
Không nghiệm thu các luồng Auth/admin/Spring thuộc task sau. Kết quả cũ bên
dưới là lịch sử tiến độ, không phải danh sách còn thiếu hiện tại.

## Kết quả cuối

- `npm test`: **59/59 đạt**, 11 file.
- `npm run build`: TypeScript + client + SSR đạt.
- `node ../database/checks/grab6-server-errors.mjs` (từ frontend):
  3 malformed asset URL + malformed Host, 4 lần kiểm server còn sống: đạt.
- `node ../database/checks/grab6-browser.mjs`: **37 bản ghi kiểm đạt**, 0 lỗi
  assertion. HTTP SSR/Data API thật và Chrome tại 1280×900, 390×900.
  `browser-results.json` và PNG cùng thư mục là lượt chạy cuối.
- Review độc lập phát hiện hai lỗi Important, đã sửa qua test RED→GREEN:
  malformed URL không còn làm sập SSR; fallback map luôn có hướng dẫn + link,
  không chỉ trông chờ `iframe.onerror`. Kiểm browser đã chặn thật request map,
  vẫn đọc được hướng dẫn và nút mở đúng Google Maps CID.
- `net::ERR_BLOCKED_BY_CLIENT` trong providerErrors là lỗi được chủ động
  tạo cho ca fallback; `ERR_ABORTED` do hủy navigation iframe. Không nhầm
  các lỗi provider kiểm soát này với lỗi app/hydration.

| Requirement | Bằng chứng |
| --- | --- |
| REQ-EXP-01 | Quán → món, nhiều món/quán, không món vẫn 200; sai quán 404; browser detail hai cỡ |
| REQ-EXP-02 | Tìm tên quán/món ở SSR, GET form thực; EN `pho`, VI `phở`; ký tự filter là literal |
| REQ-EXP-03 | Lọc theo area ID thật; không tự đổi quy tắc gán/chồng lấn |
| REQ-EXP-04 | Map quán tham chiếu có pin/nền, nút ở góc mở đúng quán; ảnh viewport và ca blocked-map |
| REQ-CNT-01 | Danh sách/chi tiết article và selection đọc Data API; item hidden không hiện |
| REQ-CNT-02 | Nhãn demo VI/EN, tên/vị trí có nguồn; menu/giá không ngụ ý đã xác minh |
| REQ-CNT-03 | Hai minh họa gốc local, provenance hiện trên UI; [ASSETS](ASSETS.md), không ảnh bên thứ ba |
| REQ-UX-01 | Nội dung VI/EN, locale switch giữ route/query, kiểm SSR và browser |
| REQ-UX-02 | Desktop/mobile đã xem; no horizontal overflow cho các trang kiểm |
| REQ-UX-03 | HTML SSR title/description/canonical/OG theo trang; PNG preview decode được; hidden/deleted không payload |

Migration media `20261127141928` và seed thật được mô tả trong
[ASSETS](ASSETS.md). Đã tạo/xóa đúng fixture riêng trên Cloud: restaurant/dish
SSR từ 200 → 404, không payload cũ, fixture còn 0 hàng. Không đụng dữ liệu user.
Replay local 7 migration + DDL/RLS giả lập đạt. Không sửa `.env`, thêm package,
billing, deploy, commit/push.

**Giới hạn không thuộc tuyên bố hoàn tất:** chưa hosting production hoặc
chứng minh crawler mạng xã hội/Google index; canonical origin do process
cấu hình. Không nghiệm thu Auth/save/comment/admin/Spring runtime bằng
evidence public này. Quán tham chiếu không có cam kết còn mở hoặc menu thật.

## Lịch sử các mốc trước

## Mốc trước (trước khi kiểm HTTP/browser)

- `npm test`: **49/49 đạt**, 9 file.
- `npm run build`: TypeScript, client và SSR bundle đều đạt.
- Loader SSR build gọi Data API thật trên project `bdhavbwmxbttymerizvx`
  bằng URL/publishable key trong môi trường process:

| Route (`?lang=en`) | HTTP status từ loader | Kết quả |
| --- | --- | --- |
| `/bai-viet` | 200 | Danh sách bài public |
| `/bai-viet/bai-demo` | 200 | Nội dung bài public |
| `/bai-viet/bai-an` | 404 | Bài hidden không được trả về |
| `/tuyen-chon/tuyen-chon-demo` | 200 | 2 mục public khả dụng |

Các kết quả trên từ gọi hàm `load` trong bundle SSR, chưa phải HTTP/browser
end-to-end. Head có title/description/OG theo trang; lỗi 404/503 có noindex.
Không tạo `og:image` giả khi chưa có ảnh hợp lệ.

Form discovery đã dùng GET với `q`, `area` (ID khu vực từ Data API), `lang`.
App dùng kết quả lọc SSR thay vì lọc lại một phần dữ liệu trong browser;
chuyển locale ở discovery giữ query/filter. Đã có test form và resolver,
chưa kiểm hydration/submit bằng browser.

## Phần còn thiếu tại mốc trước (xem cập nhật bên dưới)

- Kiểm submit form và giữ query/filter bằng browser thực.
- Canonical theo origin cấu hình tin cậy và kiểm HTML HTTP thực tế.
- Làm bài viết/tuyển chọn dễ truy cập từ navigation/discovery.
- Map/vị trí hợp lệ, ảnh có quyền sử dụng và metadata preview tương ứng.
- Browser desktop/mobile, hydration và kiểm deleted bằng fixture được phép.

Không lấy test/build hoặc hàm loader chạy được để đóng GRAB-6.

## Cập nhật: HTTP/Chrome với dữ liệu thật

- `npm test`: **55/55 đạt**; `npm run build` đạt.
- Canonical dùng `GMF_PUBLIC_SITE_ORIGIN` do process cấu hình, không tin
  Host header; đã nối template HTML.
- Thêm trang danh sách `/tuyen-chon`, liên kết navigation và detail theo locale.
- Từ `frontend/` chạy `node ../database/checks/grab6-browser.mjs` sau build;
  URL/publishable key từ môi trường process. Server production local cổng 4240.
   Kết quả cuối: **29 kiểm tra đạt, 0 lỗi**, `browser-results.json`.
- HTTP thật: catalog/search/area, article/list, selection/list; hidden quán
  và bài viết trả 404; HTML có OG/canonical.
- Chrome 1280×900 và 390×900: discovery/article/selection render được,
  không tràn ngang; 6 ảnh PNG trong thư mục evidence. Đã xem discovery cả
  hai cỡ, article và selection mobile.
- Browser submit GET tìm `pho` thực sự điều hướng, còn 1 kết quả; link đổi
  locale giữ `q=pho`. Chưa thu console hydration lỗi tự động.

Một lượt browser gặp 503 ở request tìm kiếm. Chưa biết nguyên nhân upstream
cụ thể; chạy lại không đổi mã đạt, lần cuối có thêm test submit cũng đạt.
Không coi đây là bằng chứng mạng luôn ổn định; 503 không fallback fixtures.

## Cập nhật kiểm chi tiết và console

- Chrome hai viewport đã kiểm thêm quán, món, quán không món; không tràn ngang.
  Đã xem screenshot chi tiết quán/món mobile.
- HTTP thật: món sai quán và món hidden trả 404; quán không món trả 200.
- Runtime capture không ghi nhận console error/uncaught exception trong luồng
  đã chạy, gồm hydration. Thay cho giới hạn chưa thu console ở mốc trước.
- Test fixture local: xóa quán khỏi upstream sau request đầu → SSR lần sau
  trả 404, không giữ payload cũ. Chưa là phép xóa Cloud.
- `map_url` hiện có được đọc và validate direct HTTPS Google Maps; từ chối
  script, credential, redirect và lookalike. Thiếu vị trí thì UI thông báo rõ,
  không render iframe giả; **chưa đạt REQ-EXP-04**.

**Còn thiếu hiện tại:** map/vị trí, ảnh có quyền và OG preview; deleted fixture
thật trên Cloud (cần duyệt ghi/xóa). Google Help hỗ trợ
Share/Embed HTML: https://support.google.com/maps/answer/144361?hl=en .
Chưa có link embed/vị trí hợp lệ cho seed demo; không giả vị trí quán hư cấu,
không bật billing/Maps API mới. GRAB-6 chưa Done.
