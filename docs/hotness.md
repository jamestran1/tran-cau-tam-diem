# Độ nóng trận đấu

Mỗi trận trong một vòng đấu được chấm một điểm **độ nóng** từ 0 đến 100, rồi xếp thành bảng: trận nào đáng xem nhất ở trên. Điểm số do máy tính ra từ dữ liệu thật (bảng xếp hạng, phong độ, bàn thắng), hoàn toàn xác định — cùng dữ liệu đầu vào thì luôn ra cùng điểm và cùng thứ tự.

Code nằm ở `src/lib/domain/hotness.ts` (các hàm thuần) và `src/lib/clubs/derbies.ts` (bản đồ derby). Tài liệu này mô tả đúng những gì code làm; một bài kiểm thử đọc file này và so từng hằng số với code, nên hai chỗ không thể lệch nhau.

## Đọc bảng kiểu nào: hồ sơ theo giải

Mỗi giải có một **hồ sơ chấm điểm** (kiểu `HotnessProfile`) ghi trong cấu hình giải (`src/lib/domain/leagues.ts`), gồm:

- `hotZonePlaces` — số hạng đầu bảng tính là "cuộc đua": 6 với hai giải vô địch (Ngoại hạng Anh, Serie A), 8 với Champions League (top 8 đi thẳng vòng 1/8).
- `hotZoneLabel` — tên cuộc đua ấy trong lý do verdict: "Tranh vô địch" hay "Tranh vé trực tiếp".
- `proximitySpanPlaces` — cách bao nhiêu bậc thì hai đội không còn coi là "sát nhau": 10 với bảng 20 đội, 18 với bảng 36 đội của Champions League.

Hai giải trong nước dùng chung `DOMESTIC_HOTNESS_PROFILE`; Champions League dùng hồ sơ riêng. Trọng số, ngưỡng bậc đánh giá và các hằng số khác là chung cho mọi giải.

## Công thức

```
độ nóng = round(100 × Σ  trọng_số[yếu_tố] × giá_trị[yếu_tố])
```

Mỗi yếu tố được chuẩn hóa về khoảng 0–1. Năm trọng số cộng lại bằng 1, nên điểm luôn nằm trong 0–100.

| Yếu tố | Tên trong code | Trọng số | Ý nghĩa |
| --- | --- | --- | --- |
| Tranh vô địch | `HOTNESS_WEIGHTS.title` | `0.35` | Cả hai đội đều ở gần ngôi đầu bảng. |
| Phong độ | `HOTNESS_WEIGHTS.form` | `0.25` | Điểm lấy được trong 5 trận gần nhất của hai đội. |
| Sát nhau trên bảng | `HOTNESS_WEIGHTS.proximity` | `0.15` | Hai đội cách nhau bao nhiêu bậc. |
| Hàng công | `HOTNESS_WEIGHTS.attack` | `0.15` | Số bàn thắng trung bình mỗi đội mỗi trận. |
| Derby | `HOTNESS_WEIGHTS.derby` | `0.1` | Trận đấu có tên riêng trong bản đồ derby. |

Trọng số theo thiết kế D6 trong `openspec/changes/add-match-hub-mvp/design.md`.

## Cách tính từng yếu tố

### Tranh vô địch / tranh vé trực tiếp

Một đội ở hạng *h* tham gia cuộc đua ở đầu bảng (`hotZonePlaces` bậc, theo hồ sơ của giải) với mức độ:

```
titleRaceShare(h) = clamp01((hotZonePlaces + 1 − h) / hotZonePlaces)
```

- Hạng 1: 1. Hạng cuối vùng đua: 1/`hotZonePlaces`. Từ hạng `hotZonePlaces + 1` trở đi: 0.
- Yếu tố của trận đấu là **trung bình** của hai đội, nên cả hai đều phải ở gần đầu bảng. Đội xếp cao hơn đặt trần, đội kia kéo xuống.

Với hai giải trong nước (`DOMESTIC_HOTNESS_PROFILE`): hạng 1 gặp hạng 2 cho (1 + 5/6) / 2 ≈ 0,917 → 32 điểm. Hạng 1 gặp hạng 12 cho (1 + 0) / 2 = 0,5 → 17,5 điểm. Hai đội ngoài vùng đua cho 0. Với Champions League, vùng đua là top 8 — trùng đúng các vé đi thẳng vòng 1/8.

### Phong độ

```
điểm_phong_độ(A) = 3 × số trận thắng + 1 × số trận hòa   (5 trận gần nhất)
form = (điểm_phong_độ(A) + điểm_phong_độ(B)) / (3 × tổng số trận trong chuỗi phong độ của hai đội)
```

Chia theo số trận *có thật* trong chuỗi phong độ, để đầu mùa (mỗi đội mới đá 1–2 trận) không bị coi là phong độ kém. Chưa có trận nào thì yếu tố này bằng 0. Thắng 3 điểm, hòa 1 điểm, thua 0 điểm, giống cách tính điểm của bảng xếp hạng.

### Sát nhau trên bảng

```
proximityShare(khoảng_cách) = clamp01((proximitySpanPlaces − khoảng_cách) / (proximitySpanPlaces − 1))
```

- `khoảng_cách` = |hạng A − hạng B|. Hai đội cạnh nhau: 1. Cách `proximitySpanPlaces` bậc trở lên: 0 — 10 bậc với bảng 20 đội, 18 bậc với bảng 36 đội của Champions League.

### Hàng công

```
attack = clamp01((bàn_thắng(A) + bàn_thắng(B)) / (số_trận(A) + số_trận(B)) / ATTACK_FULL_GOALS_PER_TEAM)
```

Tức là số bàn thắng trung bình **mỗi đội mỗi trận** của hai đội cộng lại, đo theo một trần khá rộng. Chưa đá trận nào thì bằng 0.

### Derby

Bằng 1 nếu cặp đôi CLB nằm trong `DERBIES`, bằng 0 nếu không. Đây là cờ cố định, không phụ thuộc vị trí trên bảng.

## Bậc đánh giá

| Bậc | Tên trong code | Ngưỡng | Nhãn hiển thị |
| --- | --- | --- | --- |
| Must-watch | `HOTNESS_TIERS.mustWatch` | `70` | Nhất định phải xem |
| Worth-watching | `HOTNESS_TIERS.worthWatching` | `45` | Đáng xem |
| Casual | — | dưới 45 | Xem cho vui |

Nhãn tiếng Việt nằm trong `TIER_LABELS_VI`.

## Những lý do được nêu ra

Bên cạnh điểm số, mỗi trận hiển thị các lý do cụ thể bằng tiếng Việt, để người xem biết điểm đến từ đâu.

- Chỉ yếu tố đóng góp từ `REASON_MIN_CONTRIBUTION` trở lên (tức 8 trong 100 điểm) mới được nêu.
- Nhiều nhất `REASON_LIMIT` lý do, đóng góp lớn nhất đứng trước.
- Derby luôn được nêu nếu trận đấu có trong bản đồ derby, dù đóng góp của nó không thuộc hàng đầu.
- Trận không có yếu tố nào đạt mức tối thiểu sẽ không có lý do nào (thường là trận của các đội cuối bảng, phong độ kém).

Trọng số của mỗi yếu tố bằng trọng số nhân với giá trị của nó, ví dụ tranh vô địch ở mức 0,917 đóng góp 0,35 × 0,917 ≈ 0,32.

Cách diễn đạt yếu tố vùng đua phụ thuộc vào việc cả hai đội có đang trong cuộc đua hay không, và gọi tên cuộc đua theo hồ sơ của giải: cả hai đều trong vùng đua thì ghi "Tranh vô địch (hạng 1 – hạng 2)" hoặc "Tranh vé trực tiếp (hạng 2 – hạng 5)"; chỉ một đội trong cuộc đua thì ghi "Chạm trán đội tranh vô địch (hạng 1 – hạng 7)".

## Thứ tự khi bằng điểm

Trong `rankMatches`, trận nhiều điểm hơn đứng trước. Nếu bằng điểm: trận đá sớm hơn đứng trước; vẫn bằng thì trận có mã số nhỏ hơn đứng trước. Thứ tự không phụ thuộc vào thứ tự nhà cung cấp liệt kê trận đấu.

## Bảng xếp hạng dùng để chấm

- **Vòng hiện tại hoặc vòng chưa đá**: dùng bảng xếp hạng chính thức của nhà cung cấp (cập nhật theo TTL 5 phút).
- **Vòng đã qua**: dùng bảng xếp hạng **tính từ kết quả các trận trước vòng đó** (hàm `computeTable`), tức là bảng như nó đứng ngay trước khi vòng đấu bắt đầu. Vì vậy điểm độ nóng của một vòng đã qua không thay đổi khi các vòng sau diễn ra.
- **Vòng knockout của cúp** (Champions League): chấm trên bảng vòng bảng như nó đã kết thúc — kết quả vòng knockout không đổi bảng nền.

## Hằng số trong code

Tất cả hằng số dưới đây được xuất từ `src/lib/domain/hotness.ts`.

| Tên trong code | Giá trị |
| --- | --- |
| `HOTNESS_WEIGHTS.title` | `0.35` |
| `HOTNESS_WEIGHTS.form` | `0.25` |
| `HOTNESS_WEIGHTS.proximity` | `0.15` |
| `HOTNESS_WEIGHTS.attack` | `0.15` |
| `HOTNESS_WEIGHTS.derby` | `0.1` |
| `DOMESTIC_HOTNESS_PROFILE.hotZonePlaces` | `6` |
| `DOMESTIC_HOTNESS_PROFILE.hotZoneLabel` | `Tranh vô địch` |
| `DOMESTIC_HOTNESS_PROFILE.proximitySpanPlaces` | `10` |
| `TITLE_RACE_PLACES` | `6` |
| `PROXIMITY_SPAN_PLACES` | `10` |
| `ATTACK_FULL_GOALS_PER_TEAM` | `2.5` |
| `HOTNESS_TIERS.mustWatch` | `70` |
| `HOTNESS_TIERS.worthWatching` | `45` |
| `REASON_MIN_CONTRIBUTION` | `0.08` |
| `REASON_LIMIT` | `3` |

Hồ sơ của Champions League nằm trong cấu hình giải, không phải trong `hotness.ts`: `hotZonePlaces` 8 (đúng số vé đi thẳng vòng 1/8), `hotZoneLabel` "Tranh vé trực tiếp", `proximitySpanPlaces` 18 — bài kiểm thử của `leagues.ts` đối chiếu vùng đua với biên vùng xếp hạng của giải.

## Bản đồ derby

`DERBIES` liệt kê những cặp trận có tên riêng lâu đời, khóa theo mã số của hai CLB. Derby chỉ dùng cho những cặp mà người hâm mộ hai bên đều gọi tên là derby; các "trận cầu kinh điển" không phải derby (ví dụ Milan gặp Juventus) không được đưa vào.

| Cặp | Tên hiển thị |
| --- | --- |
| Arsenal – Tottenham | Derby Bắc London |
| Arsenal – Chelsea, Chelsea – Tottenham | Derby London |
| Chelsea – Fulham | Derby Tây London |
| Liverpool – Manchester United | Derby Tây Bắc |
| Everton – Liverpool | Derby Merseyside |
| Manchester City – Manchester United | Derby Manchester |
| Newcastle United – Sunderland | Derby Tyne–Wear |
| Crystal Palace – Brighton | Derby M23 |
| Milan – Inter | Derby Milan |
| Roma – Lazio | Derby Rome |
| Roma – Napoli | Derby Mặt trời |
| Inter – Juventus | Derby nước Ý |
| Juventus – Torino | Derby Torino |

## Giới hạn của mô hình

- Chưa đo cuộc chiến trụ hạng (hai đội cuối bảng gặp nhau vẫn được điểm thấp).
- Không tính đội hình, cầu thủ vắng mặt, chấn thương hay lịch thi đấu dày đặc.
- Trận đã hoãn hoặc đã hủy không được xếp hạng.
- Muốn chỉnh trọng số: chỉ cần đổi `HOTNESS_WEIGHTS` và cập nhật bảng ở trên; giao diện và dữ liệu không đổi.
