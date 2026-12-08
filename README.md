# GrabMeFood

**GrabMeFood** là website cẩm nang khám phá ẩm thực xuất phát từ khu vực **Trường ĐH Công nghệ Thông tin (UIT) · Làng Đại học ĐHQG TP.HCM** và mở rộng ra các quận khắp **TP.HCM**, lấy cảm hứng bố cục editorial tối giản từ trang web Michelin Guide (giữ nhận diện riêng của GrabMeFood).

## Tính năng chính

- **Khám phá quán & món ăn:** Hero slider, tìm kiếm theo tên quán/món, lọc nhanh theo khu vực, xem chi tiết quán → danh sách món thuộc quán (kèm ảnh, giá, bản đồ Google Maps và gợi ý quán gần đó).
- **Nội dung biên tập:** Danh sách tuyển chọn theo chủ đề (`/tuyen-chon`) và câu chuyện ẩm thực (`/bai-viet`).
- **Cá nhân hóa & Random:** Lưu quán/món vào bộ sưu tập riêng tư (`/bo-suu-tap`), chọn ngẫu nhiên món/quán từ danh sách đã lưu (`/random`).
- **Cộng đồng & Thông báo:** Bình luận 1 cấp kiểu hiện đại (avatar, trả lời trực tiếp, kiểm duyệt cho admin) và thông báo cá nhân qua chuông trên thanh điều hướng (`/thong-bao`).
- **Tài khoản, Cài đặt & Quản trị:** Đăng nhập Email/OAuth, tùy chỉnh hồ sơ & avatar (`/tai-khoan`), chế độ Sáng/Tối, ngôn ngữ VI/EN, đổi mật khẩu (`/cai-dat`), và khu vực quản trị nội dung/tài khoản (`/quan-tri`).

## Công nghệ sử dụng

- **Frontend (`frontend/`):** React 19 + TypeScript + Vite (Public SSR + Private CSR, tích hợp BFF proxy `/api/*`).
- **Backend (`backend/`):** Spring Boot 4.2.0 (Java 21 LTS, Maven Wrapper 3.10.2) — kiến trúc monolith duy nhất.
- **Database & Auth:** PostgreSQL, Supabase Auth, Data API, Storage và Realtime trên Supabase Cloud.

---

## Hướng dẫn chạy ứng dụng (Local)

**Yêu cầu môi trường:**
- **Node.js** (v20+ / v24) và `npm`
- **Java 21 LTS** (Maven Wrapper `mvnw.cmd` đã có sẵn trong `backend/`)

> Cài đặt dependency frontend lần đầu (nếu chưa có `frontend/node_modules`):
> ```powershell
> cd frontend
> npm install
> ```

### Cách 1: Chạy nhanh bằng file `.bat` (Khuyên dùng trên Windows)

1. Mở thư mục gốc dự án và **nhấp đúp vào [`run-grabmefood.bat`](run-grabmefood.bat)**.
2. Script sẽ tự động:
   - Nạp sẵn `GMF_SUPABASE_URL` và `GMF_SUPABASE_PUBLISHABLE_KEY` (publishable key công khai).
   - Khởi động **Backend Spring Boot** tại `http://127.0.0.1:8080`.
   - Khởi động **Frontend Vite SSR** tại `http://127.0.0.1:4173`.
   - Tự mở trình duyệt tới `http://127.0.0.1:4173/`.

*(Các biến secret quản trị của backend nếu đã thiết lập trong Windows User Environment sẽ được tự động kế thừa; không lưu secret vào file `.bat`.)*

### Cách 2: Chạy thủ công từng phần (PowerShell)

Mở **2 cửa sổ PowerShell** riêng biệt cho Backend và Frontend:

#### 1. Chạy Backend (Spring Boot — cổng `8080`)
```powershell
cd backend
$env:GMF_SUPABASE_URL = "https://bdhavbwmxbttymerizvx.supabase.co"
$env:GMF_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_B1qT3gpjRVdBf-jdlIcfPA_1ywc8FKR"
.\mvnw.cmd spring-boot:run
```

#### 2. Chạy Frontend (Vite SSR — cổng `4173`)
```powershell
cd frontend
$env:GMF_SUPABASE_URL = "https://bdhavbwmxbttymerizvx.supabase.co"
$env:GMF_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_B1qT3gpjRVdBf-jdlIcfPA_1ywc8FKR"
$env:GMF_PUBLIC_SITE_ORIGIN = "http://127.0.0.1:4173"
$env:GMF_BACKEND_ORIGIN = "http://127.0.0.1:8080"
$env:PORT = "4173"

# Chế độ phát triển (dev):
npm run dev

# Hoặc chạy bản build production:
# npm run build
# npm start
```

Sau khi cả hai server chạy xong, mở trình duyệt tại **`http://127.0.0.1:4173/`**.

---

## Bản đồ tài liệu và nguồn chuẩn

| Tài liệu | Trách nhiệm / nguồn chuẩn |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Quyền thao tác, bảo mật và quy ước phối hợp của agent |
| [DESIGN.md](DESIGN.md) | Hướng thiết kế Editorial Guide, tokens, components và accessibility |
| [docs/PRD.md](docs/PRD.md) | Phạm vi sản phẩm, requirement ID và acceptance nghiệp vụ |
| [docs/DOMAIN.md](docs/DOMAIN.md) | Thuật ngữ, quan hệ dữ liệu và business rules |
| [docs/APP-FLOWS.md](docs/APP-FLOWS.md) | Luồng người dùng, điều hướng và trạng thái UI |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Quyết định kiến trúc hiện hành và lịch sử nghiệm thu |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Kiến trúc Spring Boot monolith + Supabase Data API |
| [docs/DATABASE.md](docs/DATABASE.md) | Thiết kế schema, constraints, indexes và RLS |
| [docs/API.md](docs/API.md) | Hợp đồng Data API, RPC và REST API Spring |
| [docs/SECURITY.md](docs/SECURITY.md) | Permission matrix, Auth/RLS/Storage và đặc quyền |
| [docs/TEST-STRATEGY.md](docs/TEST-STRATEGY.md) | Chiến lược kiểm thử và Definition of Done |
| [docs/OPERATIONS.md](docs/OPERATIONS.md) | Môi trường, email, migration và vận hành |
| [frontend/README.md](frontend/README.md) | Chi tiết chạy, kiểm thử và route của frontend |
| [backend/README.md](backend/README.md) | Chi tiết toolchain và kiểm thử của backend |
