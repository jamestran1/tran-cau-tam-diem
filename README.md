# Trận Cầu Tâm Điểm

Trang tổng hợp Premier League và Serie A cho khán giả Việt: lịch thi đấu theo vòng, điểm nóng từng trận kèm lý do "đáng xem hay không", bảng xếp hạng, vua phá lưới, hồ sơ mùa giải của từng CLB và tin tức liên quan — tất cả theo giờ Việt Nam.

## Tính năng

- **Lịch trận** theo giải và vòng đấu, mặc định mở đúng vòng hiện tại. Trận đang diễn ra tự cập nhật tỷ số mỗi 30 giây, không cần tải lại trang.
- **Độ nóng** của từng trận trong vòng (0–100) kèm mức kết luận: *Nhất định phải xem* / *Đáng xem* / *Xem cho vui* và các lý do cụ thể. Mô hình chấm điểm được tài liệu hoá trong [`docs/hotness.md`](docs/hotness.md).
- **Bảng xếp hạng**, **hồ sơ mùa giải CLB** (số trận, thắng–hoà–thua, bàn thắng/bàn thua, sạch lưới, phong độ) và **bảng vua phá lưới / kiến tạo**.
- **Tin tức** tổng hợp từ các nguồn báo lớn, gắn với CLB và trận đấu; bài dự đoán, phân tích trước trận được gắn nhãn riêng.

## Công nghệ

- [Next.js](https://nextjs.org) 16 (App Router, TypeScript, Tailwind CSS 4) — render phía server, phần tương tác nhỏ chạy phía client.
- Dữ liệu: [football-data.org](https://www.football-data.org) v4 (gói miễn phí, 10 yêu cầu/phút). API key **chỉ nằm trên server**; mọi yêu cầu tới nhà cung cấp đều đi qua lớp cache trong bộ nhớ.
- Tin tức: các feed RSS công khai, đọc và phân tích phía server.

## Yêu cầu

- Node.js ≥ 24.15 (Next.js cần ít hơn, nhưng jsdom dùng trong bộ test yêu cầu phiên bản này)
- npm
- Một API key miễn phí của football-data.org

## Cài đặt

```bash
npm install
cp .env.example .env.local   # rồi điền FOOTBALL_DATA_API_KEY
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000).

## Biến môi trường

| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `FOOTBALL_DATA_API_KEY` | Có | Token football-data.org. Chỉ được đọc trên server (`src/lib/server/env.ts`), không có tiền tố `NEXT_PUBLIC_` nên không bao giờ nằm trong bundle gửi xuống trình duyệt. |
| `FOOTBALL_DATA_API_BASE_URL` | Không | **Chỉ dành cho development.** Ghi đè địa chỉ gốc của nhà cung cấp để diễn tập trạng thái mất dữ liệu (trỏ sang host không truy cập được). Bị bỏ qua khi `NODE_ENV=production`. |

- `.env.local` đã được đưa vào `.gitignore`; chỉ `.env.example` được commit.
- Bản dựng (`next build`) **không cần** API key. Key được đọc lúc có yêu cầu, nên CI build được mà không có bí mật nào.

## Các lệnh

| Lệnh | Công dụng |
| --- | --- |
| `npm run dev` | Server phát triển |
| `npm run build` / `npm start` | Dựng và chạy bản production |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm test` | Chạy unit test (Vitest) một lần |
| `npm run test:watch` | Unit test theo dõi thay đổi |
| `npm run provider:check [vòng]` | Gọi provider **thật** với key trong `.env.local` và in dữ liệu đã map của một vòng Premier League (mặc định: vòng hiện tại). Tốn khoảng 5 yêu cầu. |

`provider:check` chạy với `--conditions=react-server`: package `server-only` chỉ resolve sang bản no-op dưới điều kiện này (đúng như Next.js tải Server Component); ngoài ra nó sẽ ném lỗi khi import. Trong Vitest, `tests/setup.ts` mock `server-only` thay vì bật điều kiện đó, vì điều kiện `react-server` còn kéo cả React sang bản server.

## Giới hạn của nguồn dữ liệu (gói miễn phí)

- Bảng vua phá lưới / kiến tạo chỉ gồm các cầu thủ **đã ghi bàn**: nhà cung cấp không trả cầu thủ chưa có bàn thắng, và không có dữ liệu thẻ phạt theo cầu thủ ở endpoint nào.
- Trận đấu không kèm sân vận động và số phút đã đá. Sân vận động lấy từ hồ sơ CLB chủ nhà; số phút hiển thị là ước tính từ giờ kickoff.
- Chuỗi phong độ không được cung cấp (`form: null`); ứng dụng tự tính từ kết quả các trận đã đá. Bảng xếp hạng "tính tới trước vòng X" (dùng cho điểm nóng của các vòng đã qua) cũng tự tính từ kết quả, nên thứ tự có thể khác bảng chính thức khi các đội bằng điểm và phải xét đối đầu.
- Nhà cung cấp trả danh sách trận từ nhiều máy cache không đồng bộ với nhau, thi thoảng trả lại **bản cũ** (trận đã đá xong vẫn hiện “chưa đá”). Ứng dụng so sánh từng câu trả lời với đồng hồ và với bản đang giữ, rồi hỏi lại một lần khi thấy mâu thuẫn. Vì vậy ngay sau giờ đá, trận có thể hiện “Chờ cập nhật” trong khoảng một phút thay vì hiện sai trạng thái.

## Kiểm thử

Bộ test dùng Vitest + Testing Library, phủ các hàm thuần (chấm điểm độ nóng, tính bảng xếp hạng, quy đổi giờ UTC+7, so khớp bí danh CLB, cache với single-flight) và các component hiển thị đồng bộ. Mẫu phản hồi thật của nhà cung cấp nằm trong `tests/fixtures/`.

## Triển khai

CI (GitHub Actions) chạy typecheck, lint và `next build` cho mỗi pull request; bản production được triển khai tự động từ nhánh `main`. Hướng dẫn chi tiết sẽ được bổ sung cùng bước cấu hình deploy.

## Cấu trúc thư mục

```
src/
  app/                 # route (App Router): lịch trận, độ nóng, bảng xếp hạng, vua phá lưới, tin tức, API
  components/          # UI theo từng khối: shell, crest, phản hồi (loading/lỗi), lịch trận, độ nóng, ...
  lib/
    domain/            # kiểu dữ liệu nghiệp vụ + hàm thuần: giờ, trạng thái trận, bảng xếp hạng, chấm điểm độ nóng
    clubs/             # màu sắc, tên rút gọn và bản đồ derby của 40 CLB
    client/            # hook chạy trên trình duyệt (polling tỷ số)
    server/            # provider client, cache — chỉ chạy trên server
tests/
  fixtures/            # mẫu JSON thật từ nhà cung cấp
  setup.ts             # cấu hình Vitest
docs/
  hotness.md           # tài liệu mô hình độ nóng
```
