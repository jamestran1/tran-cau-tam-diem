# Trận Cầu Tâm Điểm

Trang tổng hợp Premier League và Serie A cho khán giả Việt: lịch thi đấu theo vòng, điểm nóng từng trận kèm lý do "đáng xem hay không", bảng xếp hạng, vua phá lưới, hồ sơ mùa giải của từng CLB và tin tức liên quan — tất cả theo giờ Việt Nam.

## Tính năng

- **Lịch trận** theo giải và vòng đấu, mặc định mở đúng vòng hiện tại. Trận đang diễn ra tự cập nhật tỷ số mỗi 30 giây, không cần tải lại trang.
- **Độ nóng** của từng trận trong vòng (0–100) kèm mức kết luận: *Nhất định phải xem* / *Đáng xem* / *Xem cho vui* và các lý do cụ thể. Mô hình chấm điểm được tài liệu hoá trong [`docs/hotness.md`](docs/hotness.md).
- **Bảng xếp hạng**, **hồ sơ mùa giải CLB** (số trận, thắng–hoà–thua, bàn thắng/bàn thua, sạch lưới, phong độ) và **bảng vua phá lưới / kiến tạo**.
- **Tin tức** theo giải, tổng hợp từ các feed RSS công khai của báo lớn (Anh, Ý, Việt): bài mới nhất đứng đầu, tin trong 7 ngày được ưu tiên, tuổi bài hiển thị theo giờ Việt Nam. Bài dự đoán, thông tin trước trận và nhận định được gắn nhãn riêng; mỗi bài ghi rõ báo đăng tải và mở bài gốc trong tab mới.
- **Tin về hai đội** ở trang chi tiết trận: các bài trong 7 ngày có nhắc tới CLB chủ nhà hoặc khách, tối đa 5 bài; không có bài nào thì nói thẳng là chưa có, không lấp bằng tin của CLB khác.

## Công nghệ

- [Next.js](https://nextjs.org) 16 (App Router, TypeScript, Tailwind CSS 4) — render phía server, phần tương tác nhỏ chạy phía client.
- Dữ liệu: [football-data.org](https://www.football-data.org) v4 (gói miễn phí, 10 yêu cầu/phút). API key **chỉ nằm trên server**; mọi yêu cầu tới nhà cung cấp đều đi qua lớp cache trong bộ nhớ.
- Tin tức: các feed RSS công khai, server tự đọc và phân tích bằng [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser); trình duyệt không bao giờ gọi thẳng tới báo.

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

Khi đang chạy `npm run dev`, mở `/api/dev/news?league=PL` (hoặc `SA`) để xem lớp tin đang đọc được gì từ các feed thật: trạng thái từng nguồn và các bài kèm nhãn, CLB được nhắc tới. Route này trả 404 ngoài môi trường development.

`provider:check` chạy với `--conditions=react-server`: package `server-only` chỉ resolve sang bản no-op dưới điều kiện này (đúng như Next.js tải Server Component); ngoài ra nó sẽ ném lỗi khi import. Trong Vitest, `tests/setup.ts` mock `server-only` thay vì bật điều kiện đó, vì điều kiện `react-server` còn kéo cả React sang bản server.

## Giới hạn của nguồn dữ liệu (gói miễn phí)

- Bảng vua phá lưới / kiến tạo chỉ gồm các cầu thủ **đã ghi bàn**: nhà cung cấp không trả cầu thủ chưa có bàn thắng, và không có dữ liệu thẻ phạt theo cầu thủ ở endpoint nào.
- Trận đấu không kèm sân vận động và số phút đã đá. Sân vận động lấy từ hồ sơ CLB chủ nhà; số phút hiển thị là ước tính từ giờ kickoff.
- Chuỗi phong độ không được cung cấp (`form: null`); ứng dụng tự tính từ kết quả các trận đã đá. Bảng xếp hạng "tính tới trước vòng X" (dùng cho điểm nóng của các vòng đã qua) cũng tự tính từ kết quả, nên thứ tự có thể khác bảng chính thức khi các đội bằng điểm và phải xét đối đầu.
- Nhà cung cấp trả danh sách trận từ nhiều máy cache không đồng bộ với nhau, thi thoảng trả lại **bản cũ** (trận đã đá xong vẫn hiện “chưa đá”). Ứng dụng so sánh từng câu trả lời với đồng hồ và với bản đang giữ, rồi hỏi lại một lần khi thấy mâu thuẫn. Vì vậy ngay sau giờ đá, trận có thể hiện “Chờ cập nhật” trong khoảng một phút thay vì hiện sai trạng thái.

### Nguồn tin tức

- Nguồn tin là các feed RSS công khai và **không có cam kết ổn định**: báo có thể ngừng feed hoặc chặn truy cập bất cứ lúc nào (The Guardian, ESPN, Mirror đã chặn; Gazzetta dello Sport đã bỏ feed). Danh sách nguồn nằm gọn trong `src/lib/server/news/sources.ts`; một nguồn hỏng thì các nguồn khác vẫn hiển thị, và bản cache cũ nhất được giữ thêm 15 phút với cảnh báo "chưa cập nhật".
- Ngoại hạng Anh có bốn nguồn riêng của giải (BBC, Sky Sports, The Independent, Evening Standard) và hai tin thể thao Việt Nam (Znews, VnExpress). Serie A có Football Italia, TuttoMercatoWeb và Znews — ít nguồn tiếng Anh hơn vì phần lớn báo Anh đã đóng feed.
- Feed thể thao tổng hợp được lọc theo chủ đề: chỉ giữ bài có nhắc tới giải hoặc một CLB của giải. Nhờ vậy tin về V-League, marathon, bóng chuyền không lọt vào.
- Bài được gắn với CLB bằng danh sách tên gọi thủ công (`src/lib/clubs/aliases.ts`): tên đầy đủ, tên viết tắt (`MU`, `Man Utd`), biệt danh (`Spurs`, `Juve`, `Chích chòe`), không phân biệt dấu. Tên hai nghĩa như `City`, `United`, `The Blues` được loại bỏ. Đây là phép so khớp từ khóa nên vẫn có thể nhầm, nhất là với tên trùng tên thành phố (Roma, Milano, Como).
- Nhãn *Dự đoán* / *Trước trận* / *Nhận định* được gán theo từ khóa trong tiêu đề và chuyên mục (Anh, Ý, Việt), là heuristic: một bài nhận định không gõ từ khóa sẽ hiện như tin thường. Địa danh đầu bản tin hãng tin Ý (`(ANSA) - ROMA, 06 DIC - …`) được bỏ qua để không nhầm thành phố với CLB.
- Ứng dụng chỉ hiện tiêu đề và phần tóm tắt có sẵn trong feed; toàn văn bài viết không bao giờ được lưu hay hiển thị lại.

## Kiểm thử

Bộ test dùng Vitest + Testing Library, phủ các hàm thuần (chấm điểm độ nóng, tính bảng xếp hạng, quy đổi giờ UTC+7, so khớp bí danh CLB, nhãn và độ tươi của tin, cache với single-flight), lớp đọc feed RSS (tắt nguồn, quá giới hạn, tài liệu bị cắt, tấn công thực thể) và các component hiển thị đồng bộ. Mẫu phản hồi thật của nhà cung cấp nằm trong `tests/fixtures/football-data/`; các feed mẫu trong `tests/fixtures/news/` được viết theo cấu trúc của nguồn thật nhưng với nội dung tự compose.

## Kiểm tra tự động (CI)

Workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) chạy trên mỗi pull request và mỗi lần đẩy lên nhánh `main`, với bốn bước: `npm run typecheck`, `npm run lint`, `npm test` và `npm run build`. Các bước chạy trên cả Node 24 (sàn trong `engines`) lẫn Node 26 (bản Vercel dùng để triển khai).

CI không có bí mật nào: bản dựng chạy mà không có `FOOTBALL_DATA_API_KEY`, vì trang đọc key lúc có yêu cầu. CI xanh mà không cần key cũng là bằng chứng rằng key không bị kéo vào bản dựng.

## Triển khai

Ứng dụng chạy trên [Vercel](https://vercel.com) (gói Hobby, miễn phí) và được triển khai tự động từ GitHub. Bản production hiện ở **https://tran-cau-tam-diem.vercel.app**.

- mỗi pull request có một bản **preview** riêng, Vercel gửi địa chỉ preview vào chính pull request đó;
- mỗi lần gộp vào `main` tạo một bản **production** mới.

### Bật triển khai cho một repo mới

1. Đẩy mã lên GitHub, nhánh `main`.
2. Tạo project Vercel từ repo đó — trên dashboard chọn *Add New… → Project* rồi import repo, hoặc bằng CLI:

   ```bash
   npx vercel link --yes --project tran-cau-tam-diem
   npx vercel git connect https://github.com/jamestran1/tran-cau-tam-diem
   ```

   Vercel tự nhận Next.js; không cần đổi Build Command hay Output Directory, và dự án không có `vercel.json`.

   Hai điều đã vấp phải khi làm theo cách CLI:

   - `git connect` có thể báo không nối được repo dù địa chỉ đúng: Vercel chưa thấy repo đó. Cấp quyền cho Vercel GitHub App với repo (GitHub → *Settings → Applications → Vercel → Configure*), rồi nối repo từ dashboard của project (*Settings → Git*); bước này đồng bộ lại quyền cho Vercel.
   - `vercel link` tự thêm `VERCEL_OIDC_TOKEN` vào `.env.local` và một dòng `.env*` vào cuối `.gitignore`. Dòng đó nằm sau `!.env.example` nên khiến `.env.example` bị coi là file ignore: xoá đi, các luật sẵn có đã bao đủ.
3. Thêm `FOOTBALL_DATA_API_KEY` cho cả ba môi trường (Production, Preview, Development) **trước lần triển khai đầu tiên**. Thiếu key thì bản dựng vẫn thành công nhưng các trang dữ liệu chỉ hiện "Không thể hiển thị dữ liệu — Chưa cấu hình khóa truy cập"; thêm key xong phải triển khai lại (Redeploy) thì mới có hiệu lực. Bằng CLI, lệnh đọc giá trị từ stdin:

   ```bash
   npx vercel env add FOOTBALL_DATA_API_KEY --environment production,preview,development
   ```

4. Từ đó cứ đẩy lên `main` hoặc mở pull request, Vercel tự dựng.

### Những điểm cần biết

- **Node.js**: Vercel chọn theo `engines.node` trong `package.json` (`>=24.15.0`), hiện là Node 26.x.
- **Bản preview cần đăng nhập**: theo mặc định Vercel bảo vệ mọi URL trừ miền production bằng Vercel Authentication, nên địa chỉ preview của pull request chỉ mở được sau khi đăng nhập bằng tài khoản Vercel của chủ project. Muốn preview công khai thì tắt trong *Settings → Deployment Protection*.
- **Bản deploy đầu tiên luôn là production**, kể cả khi một nhánh pull request kích hoạt nó.
- **Key không nằm trong bản dựng**: Vercel có key lúc dựng, nhưng `next build` không đọc tới nó — CI dựng được mà không có key là bằng chứng. Key chỉ được đọc trên server khi có yêu cầu.
- **Giới hạn gói miễn phí trên Vercel**: cache dữ liệu nằm trong bộ nhớ của từng instance. Khi lưu lượng tăng, nhiều instance có thể cùng hỏi nhà cung cấp, nên giới hạn 10 yêu cầu/phút vẫn có thể bị chạm; lúc đó trang hiện dữ liệu cũ kèm cảnh báo thay vì báo lỗi.
- **CI và triển khai là hai luồng riêng**: Vercel dựng ngay khi có push, không đợi CI. Muốn CI chặn thay đổi lỗi type/lint thì bật branch protection cho `main` (bắt buộc hai check `Node 24` và `Node 26` đạt trước khi gộp).

## Cấu trúc thư mục

```
src/
  app/                 # route (App Router): lịch trận, độ nóng, bảng xếp hạng, vua phá lưới, tin tức, API
  components/          # UI theo từng khối: shell, crest, phản hồi (loading/lỗi), lịch trận, độ nóng, ...
  lib/
    domain/            # kiểu dữ liệu nghiệp vụ + hàm thuần: giờ, trạng thái trận, bảng xếp hạng, chấm điểm độ nóng, tin tức
    clubs/             # màu sắc, tên rút gọn, bản đồ derby và các tên gọi (alias) của 40 CLB
    client/            # hook chạy trên trình duyệt (polling tỷ số)
    server/            # provider client, cache, lớp tin tức (đọc/parse RSS) — chỉ chạy trên server
tests/
  fixtures/            # mẫu JSON thật từ nhà cung cấp, và các feed tin mẫu
  setup.ts             # cấu hình Vitest
docs/
  hotness.md           # tài liệu mô hình độ nóng
```
