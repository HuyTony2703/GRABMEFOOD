# GRAB-2 — đề xuất visual baseline

**Trạng thái:** Owner duyệt proposal để tạo render review (DEC-081), sau đó duyệt bản render
làm visual baseline GRAB-2 (DEC-082). Xem [render README](../../evidence/grab2-wireframe-render-2026-11-23/README.md)
và bốn captures desktop/mobile. Phê duyệt này không phải nghiệm thu UI sản phẩm hoặc quyền triển khai.

## Ý định

Chuyển hướng sáng/editorial với accent xanh đã chọn làm candidate thành một đề xuất
cụ thể để owner duyệt riêng trước mockup fidelity cao. Đối tượng là website khám phá
ẩm thực cho sinh viên quanh Làng Đại học; ưu tiên đọc thông tin, khám phá quán và
thao tác lưu rõ ràng.

## Các hướng đã cân nhắc

1. **Editorial sáng, neutral nền sáng, accent xanh — đề xuất theo lựa chọn owner.**
   Dùng các giá trị candidate hiện có trong `DESIGN.md`; hợp với nội dung ảnh/bài viết
   và không tự mượn nhận diện Michelin/Grab.
2. **Giữ grayscale atlas.** Tốt cho rà cấu trúc, nhưng không đáp ứng bước duyệt visual
   baseline riêng.
3. **Tự thay palette/type hoặc làm high-fidelity ngay.** Bị loại vì chưa được yêu cầu
   và sẽ biến chi tiết chưa duyệt thành mặc định.

## Đề xuất để duyệt

- **Mode:** editorial/read cho khám phá và nội dung; operate cho tài khoản, lưu,
  thông báo và admin. Đây là phân loại của đề xuất, không phải quyết định sản phẩm.
- **Màu:** neutral-0 `#FFFFFF`, neutral-50 `#F6F7F5`, neutral-900 `#18231C`;
  green-700 `#256044` / green-800 `#194A33` cho action; red-700 `#B42318` cho unread
  và destructive theo ngữ cảnh. Unread/destructive luôn có nhãn/ký hiệu, không chỉ màu.
- **Typography:** system sans hỗ trợ tiếng Việt; body tối thiểu 16px, line-height
  1.5–1.65; scale candidate 14/16/20/28/40/56px. Chưa thêm font tải ngoài.
- **Layout:** content max 1280px; gutter candidate 32px desktop/16px mobile; spacing
  4/8/12/16/24/32/48/64px; border 1px, shadow tiết chế. Duy trì các hướng low-fi đã
  chọn tại DEC-064..080; không suy ra URL/menu, nội dung, field hoặc hành vi mới.
- **Media/brand:** ảnh có provenance; placeholder không được giả làm ảnh/quán thật.
  Chỉ wordmark chữ tạm; không logo/asset/wording Michelin hoặc Grab.
- **Components:** controls web quen thuộc, focus/state dễ nhận biết; radius/card image
  ratio 8px/4:3 là candidate, cần xem trong visual review.

## Mục tiêu và ngoài phạm vi

- Mục tiêu: tạo một visual language nhất quán để owner review và sau đó mới dùng làm
  nền cho mockup fidelity cao.
- Không mục tiêu: sửa code ứng dụng, tạo token/CSS runtime, route, asset, logo hoặc
  mockup fidelity cao trong bước này.
- Không chốt: URL/locale, copy VI/EN, map provider, fields/schema, behavior của OQ,
  dữ liệu thật, quyền asset, accessibility acceptance hoặc Jira status.
- Không xem hex/token là bằng chứng contrast đạt chuẩn; contrast và focus phải được
  đo trên render ở các surface/state đại diện.

## Kiểm chứng trước khi gọi là baseline

- Owner duyệt đề xuất này và mọi TBD ảnh hưởng trực tiếp tới diện mạo được giữ rõ.
- Render một review artifact giới hạn (không phải sản phẩm) sau khi duyệt; kiểm tra
  desktop/mobile, VI/EN placeholder và chuỗi dài, contrast, focus, state colors,
  provenance placeholder và nội dung không tràn.
- Ghi kết quả/giới hạn. Chỉ sau khi owner chấp thuận render mới đánh dấu visual baseline
  đã duyệt và xem xét mockup fidelity cao.

## Câu hỏi owner review

1. Duyệt hướng editorial sáng và candidate palette/token nêu trên, hay cần đổi một
   giá trị cụ thể trước khi render review?
2. Có duyệt riêng system sans, scale, spacing và content width candidate trong tài liệu
   này không?

## Nguồn

- [`DESIGN.md`](../../../DESIGN.md) — nguồn candidate hiện có, trạng thái DRAFT.
- [`DECISIONS.md`](../../DECISIONS.md) — visual baseline chưa được duyệt; DEC-064..080
  là hướng low-fi, không phải visual baseline.
- [Wireframe GRAB-2](2026-11-23-grab2-wireframes.md) — nội dung/layout low-fi đã chọn.
