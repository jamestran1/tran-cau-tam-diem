# Độ nóng trận đấu

Mỗi trận trong một vòng đấu được chấm một điểm **độ nóng** từ 0 đến 100, rồi xếp thành bảng: trận nào đáng xem nhất ở trên. Điểm số do máy tính ra từ dữ liệu thật (bảng xếp hạng trong nước, phong độ, bàn thắng), dữ liệu lịch sử được tuyển chọn (thù hận, thành tích cúp, vị thế giải) — hoàn toàn xác định: cùng dữ liệu đầu vào thì luôn ra cùng điểm và cùng thứ tự.

Code nằm ở `src/lib/domain/hotness.ts` (các hàm thuần) cùng ba sổ tay dữ liệu tuyển chọn trong `src/lib/clubs/` (`rivalries.ts`, `honours.ts`, `league-stature.ts`). Tài liệu này mô tả đúng những gì code làm; một bài kiểm thử đọc file này và so từng hằng số với code, nên hai chỗ không thể lệch nhau.

## Đọc bảng kiểu nào: hồ sơ theo giải

Mỗi giải có một **hồ sơ chấm điểm** (kiểu `HotnessProfile`) ghi trong cấu hình giải (`src/lib/domain/leagues.ts`), gồm:

- `hotZonePlaces` — số hạng đầu bảng tính là "cuộc đua": 6 với hai giải vô địch (Ngoại hạng Anh, Serie A), 8 với Champions League (top 8 đi thẳng vòng 1/8).
- `hotZoneLabel` — tên cuộc đua ấy trong lý do verdict: "Tranh vô địch" hay "Tranh vé trực tiếp".
- `proximitySpanPlaces` — cách bao nhiêu bậc thì hai đội không còn coi là "sát nhau": 10 với bảng 20 đội, 18 với bảng 36 đội của Champions League.
- `distinctDomesticTable` — bảng của giải có phải là bảng giải nội địa của các CLB không: `false` cho hai giải trong nước, `true` cho Champions League.
- `domesticLeagueCode` — mã giải nội địa mà bảng này là bảng của nó (`"PL"` hay `"SA"`); `null` với cúp.

Hai giải trong nước dùng chung hình dạng hồ sơ (`DOMESTIC_HOTNESS_PROFILE` là hình dạng mặc định); Champions League dùng hồ sơ riêng. Trọng số, ngưỡng bậc đánh giá và các hằng số khác là chung cho mọi giải.

## Công thức

```
độ nóng = round(100 × Σ  trọng_số_active[yếu_tố] × giá_trị[yếu_tố] / Σ trọng_số_active)
```

Mỗi yếu tố được chuẩn hóa về khoảng 0–1. Tám trọng số cộng lại bằng 1. Khi cả hai CLB đều có bảng nội địa (mọi trận NHA, Serie A và các trận C1 giữa các CLB thuộc 7 giải lớn), tổng trọng số active bằng đúng 1 và điểm nằm trong 0–100 một cách tự nhiên.

| Yếu tố | Tên trong code | Trọng số | Ý nghĩa |
| --- | --- | --- | --- |
| Tranh vô địch | `HOTNESS_WEIGHTS.title` | `0.22` | Cả hai đội đều ở gần ngôi đầu bảng giải này. |
| Vị trí nội địa | `HOTNESS_WEIGHTS.domestic` | `0.12` | Vị trí của hai đội trên bảng giải VĐQG của họ. |
| Phong độ | `HOTNESS_WEIGHTS.form` | `0.16` | Điểm lấy được trong 5 trận gần nhất của hai đội. |
| Sát nhau trên bảng | `HOTNESS_WEIGHTS.proximity` | `0.08` | Hai đội cách nhau bao nhiêu bậc. |
| Hàng công | `HOTNESS_WEIGHTS.attack` | `0.08` | Số bàn thắng trung bình mỗi đội mỗi trận. |
| Thù hận | `HOTNESS_WEIGHTS.rivalry` | `0.14` | Cường độ thù hận lịch sử trong sổ `RIVALRIES`. |
| Bề dày danh hiệu | `HOTNESS_WEIGHTS.honours` | `0.12` | Tủ danh hiệu hai đội trong sổ `CLUB_HONOURS`. |
| Vị thế giải đấu | `HOTNESS_WEIGHTS.leagueStature` | `0.08` | Vị thế giải VĐQG của hai đội. |

Trọng số theo thiết kế D1 trong `openspec/changes/enrich-hotness-and-translate-news/design.md`.

## Xử lý khi thiếu bảng nội địa

Trận Champions League có thể có CLB thuộc giải mà gói miễn phí của nhà cung cấp không có bảng (Thổ Nhĩ Kỳ, Séc, Na Uy…), hoặc bảng phụ tải về thất bại. Khi đó:

- CLB **có** bảng nội địa: yếu tố vị trí nội địa của CLB đó tính bình thường.
- CLB **thiếu** bảng nội địa: không bị gán vị trí giả (không phạt 0, không nâng 0,5) — phần trọng số của nó được **rút khỏi tổng trọng số active**.
- Trọng số active của yếu tố vị trí nội địa bằng `0.12 × (số CLB có bảng / 2)`: hai CLB đủ bảng thì 0,12; một CLB thì 0,06; không CLB nào thì 0. Tổng điểm chia cho tổng trọng số active nên luôn nằm gọn trong 0–100.

Hai CLB thiếu bảng nội địa vẫn được chấm bằng bảy yếu tố còn lại — một trận C1 giữa hai CLB Thổ Nhĩ Kỳ vẫn có thể nóng vì thù hận, danh hiệu và hàng công, dù không ai biết họ đứng thứ mấy trên bảng nội địa.

## Cách tính từng yếu tố

### Tranh vô địch / tranh vé trực tiếp

Một đội ở hạng *h* tham gia cuộc đua ở đầu bảng (`hotZonePlaces` bậc, theo hồ sơ của giải) với mức độ:

```
titleRaceShare(h) = clamp01((hotZonePlaces + 1 − h) / hotZonePlaces)
```

- Hạng 1: 1. Hạng cuối vùng đua: 1/`hotZonePlaces`. Từ hạng `hotZonePlaces + 1` trở đi: 0.
- Yếu tố của trận đấu là **trung bình** của hai đội, nên cả hai đều phải ở gần đầu bảng. Đội xếp cao hơn đặt trần, đội kia kéo xuống.

Với Champions League, vùng đua là top 8 — trùng đúng các vé đi thẳng vòng 1/8.

### Vị trí nội địa

```
domesticShare(h, N) = clamp01((N − h) / (N − 1))      — N là số đội của bảng nội địa
domestic = (domesticShare(A) + domesticShare(B)) / số CLB có bảng
```

Đo độ "sâu" của mỗi CLB trên bảng VĐQG của nó: dẫn đầu 1, cuối bảng 0. Với trận giải trong nước, bảng nội địa chính là bảng của giải — mọi CLB đều có. Với trận C1, bảng nội địa lấy từ bộ bảng phụ (PL, SA, PD, BL1, FL1, DED, PPL — xem `getDomesticStandingIndex`).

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

- `khoảng_cách` = |hạng A − hạng B| trên **bảng của giải đang chấm**. Hai đội cạnh nhau: 1. Cách `proximitySpanPlaces` bậc trở lên: 0 — 10 bậc với bảng 20 đội, 18 bậc với bảng 36 đội của Champions League.

### Hàng công

```
attack = clamp01((bàn_thắng(A) + bàn_thắng(B)) / (số_trận(A) + số_trận(B)) / ATTACK_FULL_GOALS_PER_TEAM)
```

Tức là số bàn thắng trung bình **mỗi đội mỗi trận** của hai đội cộng lại, đo theo một trần khá rộng. Chưa đá trận nào thì bằng 0.

### Thù hận

Bằng **cường độ** của cặp đôi trong `RIVALRIES`, bằng 0 nếu không có trong sổ. Ba nấc cường độ, không phụ thuộc vị trí bảng.

### Bề dày danh hiệu

```
honours = (clubHonoursScore(A) + clubHonoursScore(B)) / 2
clubHonoursScore(club) = min(1, log1p(điểm_tủ) / log1p(HONOURS_FULL_POINTS))
điểm_tủ = 10×số_C1 + 3×danh_hiệu_châu_Âu_khác + 2×giải_VĐQG + 1×cúp_quốc_gia
```

Thang logarit: những danh hiệu đầu tiên đưa CLB đi rất xa, danh hiệu thứ mười lăm chỉ đưa thêm một chút — các ông hoàng châu Âu dồn về vùng cao thay vì dìm mọi CLB khác về 0. Real Madrid (15 C1, tủ lớn nhất sổ) là trần `1`.

### Vị thế giải đấu

```
leagueStature = (stature(giải của A) + stature(giải của B)) / 2
```

Stature của 7 giải có bảng trên gói miễn phí, cho bởi `DOMESTIC_LEAGUE_STATURE`; giải ngoài danh sách lấy `OTHER_DOMESTIC_LEAGUE_STATURE`. Với trận giải trong nước, giải của CLB chính là giải của trận.

## Bậc đánh giá

| Bậc | Tên trong code | Ngưỡng | Nhãn hiển thị |
| --- | --- | --- | --- |
| Must-watch | `HOTNESS_TIERS.mustWatch` | `70` | Nhất định phải xem |
| Worth-watching | `HOTNESS_TIERS.worthWatching` | `45` | Đáng xem |
| Casual | — | dưới 45 | Xem cho vui |

Nhãn tiếng Việt nằm trong `TIER_LABELS_VI`.

## Những lý do được nêu ra

Bên cạnh điểm số, mỗi trận hiển thị các lý do cụ thể bằng tiếng Việt, để người xem biết điểm đến từ đâu.

- Chỉ yếu tố đóng góp từ `REASON_MIN_CONTRIBUTION` trở lên (tức 6,5 trong 100 điểm) mới được nêu. Đóng góp tính trên **tổng trọng số active**, nên vẫn đúng khi có CLB thiếu bảng nội địa.
- Nhiều nhất `REASON_LIMIT` lý do, đóng góp lớn nhất đứng trước.
- Thù hận luôn được nêu nếu cặp đôi có trong `RIVALRIES`, dù đóng góp của nó không thuộc hàng đầu.
- **Vị trí nội địa** chỉ được nêu cho trận cúp (nơi bảng của giải không phải bảng nội địa, nên nó nói điều bảng giải chưa nói).
- **Vị thế giải đấu** chỉ được nêu cho trận cúp, và chỉ khi cả hai CLB đến từ giải tầm `LEAGUE_STATURE_NOTABLE` (0,7) trở lên — tránh nhãn lặp y nhau trên mọi trận giải trong nước.
- Bề dày danh hiệu được nêu theo format "Bề dày danh hiệu (6 – 15 C1)" khi ít nhất một đội có C1, còn không thì "Giàu thành tích cúp nội địa & châu Âu".
- Trận không có yếu tố nào đạt mức tối thiểu sẽ không có lý do nào (thường là trận của các đội cuối bảng, phong độ kém).

Cách diễn đạt yếu tố vùng đua phụ thuộc vào việc cả hai đội có đang trong cuộc đua hay không, và gọi tên cuộc đua theo hồ sơ của giải: cả hai đều trong vùng đua thì ghi "Tranh vô địch (hạng 1 – hạng 2)" hoặc "Tranh vé trực tiếp (hạng 2 – hạng 5)"; chỉ một đội trong cuộc đua thì ghi "Chạm trán đội tranh vô địch (hạng 1 – hạng 7)".

## Thứ tự khi bằng điểm

Trong `rankMatches`, trận nhiều điểm hơn đứng trước. Nếu bằng điểm: trận đá sớm hơn đứng trước; vẫn bằng thì trận có mã số nhỏ hơn đứng trước. Thứ tự không phụ thuộc vào thứ tự nhà cung cấp liệt kê trận đấu.

## Bảng xếp hạng dùng để chấm

- **Vòng hiện tại hoặc vòng chưa đá**: dùng bảng xếp hạng chính thức của nhà cung cấp (cập nhật theo TTL 5 phút).
- **Vòng đã qua**: dùng bảng xếp hạng **tính từ kết quả các trận trước vòng đó** (hàm `computeTable`), tức là bảng như nó đứng ngay trước khi vòng đấu bắt đầu. Vì vậy điểm độ nóng của một vòng đã qua không thay đổi khi các vòng sau diễn ra.
- **Vòng knockout của cúp** (Champions League): chấm trên bảng vòng bảng như nó đã kết thúc — kết quả vòng knockout không đổi bảng nền.
- **Bảng nội địa phụ cho trận C1**: bộ bảng 7 giải VĐQG tải riêng, cache 60 phút, chỉ tải đúng giải nào trận C1 cần (xem `getDomesticStandingIndex`); giải nào thất bại thì CLB của giải đó dùng cơ chế thiếu bảng ở trên.

## Sổ tay thù hận (`RIVALRIES`)

`src/lib/clubs/rivalries.ts` liệt kê những cặp trận có chuyện kể riêng — derby địa phương, kinh điển trong nước, và "duyên nợ C1" — khóa theo mã số của hai CLB, tra hai chiều được. Mỗi cặp có `nameVi` (nhãn tiếng Việt trong verdict), `scope` (`derby` | `domestic` | `european`) và `intensity` theo ba nấc:

| Nấc | Tên trong code | Giá trị | Ví dụ |
| --- | --- | --- | --- |
| Rivalry trọn vẹn | `RIVALRY_FULL_INTENSITY` | `1` | Derby Bắc London, Derby Milan, Derby Tây Bắc, Derby Madrid, El Clásico, Der Klassiker, Real Madrid – Bayern, Liverpool – Real Madrid |
| Kinh điển / thù hận xuyên biên giới | `RIVALRY_CLASSIC_INTENSITY` | `0.75` | Arsenal – Man United, Chelsea – Liverpool, Derby nước Ý, Barcelona – Bayern, Real Madrid – Man City, Barcelona – PSG, Inter – Bayern |
| Derby khu vực | `RIVALRY_REGIONAL_INTENSITY` | `0.55` | Chelsea – Fulham, Derby Mặt trời, Derby Torino, Derby Tyne–Wear, Derby M23 |

Vài hàng đại diện trong sổ (bài kiểm thử so từng giá trị với code):

| Tên trong code | Giá trị |
| --- | --- |
| `RIVALRIES."57-73".nameVi` | `Derby Bắc London` |
| `RIVALRIES."57-73".intensity` | `1` |
| `RIVALRIES."57-73".scope` | `derby` |
| `RIVALRIES."4-5".nameVi` | `Kinh điển Đức (Der Klassiker)` |
| `RIVALRIES."4-5".intensity` | `1` |
| `RIVALRIES."5-86".scope` | `european` |
| `RIVALRIES."64-86".intensity` | `1` |

Sổ tay **cập nhật theo mùa**: rà soát mỗi kỳ nghỉ hè trước mùa mới — thêm cặp đôi mới nổi (trận chung kết C1 gây kịch tính, cặp thù hận mới hình thành), không xóa cặp cũ có lịch sử. Nguồn: lịch sử đối đầu đãi dỗi qua các mùa, ghi nhận lúc biên soạn.

## Sổ tay danh hiệu (`CLUB_HONOURS`)

`src/lib/clubs/honours.ts` ghi tủ danh hiệu của các CLB Ngoại hạng Anh, Serie A và các CLB C1/Châu Âu lớn, khóa theo mã số CLB. Điểm tủ cộng theo trọng số trong `HONOURS_POINTS` — ghi bốn mảng: số C1 (`ucl`), danh hiệu châu Âu/liên lục địa lớn khác (`otherEuro`: UEFA Cup/Europa League/Conference League, Cúp C2 cũ, Siêu cúp châu Âu, Club World Cup/Intercontinental), số giải VĐQG (`domesticLeague`), cúp quốc gia chính (`domesticCup`).

| Tên trong code | Giá trị |
| --- | --- |
| `HONOURS_POINTS.ucl` | `10` |
| `HONOURS_POINTS.otherEuro` | `3` |
| `HONOURS_POINTS.domesticLeague` | `2` |
| `HONOURS_POINTS.domesticCup` | `1` |
| `HONOURS_FULL_POINTS` | `290` |
| `CLUB_HONOURS.86.ucl` | `15` |
| `CLUB_HONOURS.64.ucl` | `6` |
| `CLUB_HONOURS.5.domesticLeague` | `34` |
| `CLUB_HONOURS.98.ucl` | `7` |
| `CLUB_HONOURS.109.domesticLeague` | `36` |

`HONOURS_FULL_POINTS` là điểm tủ của Real Madrid — tủ lớn nhất sổ — nên chỉ mình Real đạt trần 1. Sổ tay **cập nhật theo mùa**: sau mỗi mùa giải, cộng dồn các danh hiệu mới. CLB không có trong sổ cho điểm 0.

## Vị thế giải VĐQG (`DOMESTIC_LEAGUE_STATURE`)

`src/lib/clubs/league-stature.ts` cho mỗi giải trong 7 giải có bảng trên gói miễn phí một chỉ số vị thế, cùng tên hiển thị tiếng Việt trong `DOMESTIC_LEAGUE_NAMES_VI`, và bảng tra CLB → giải `CLUB_DOMESTIC_LEAGUE` cho các CLB châu Âu đã biết.

| Tên trong code | Giá trị |
| --- | --- |
| `DOMESTIC_LEAGUE_CODES` | `PL,SA,PD,BL1,FL1,DED,PPL` |
| `DOMESTIC_LEAGUE_STATURE.PL` | `1` |
| `DOMESTIC_LEAGUE_STATURE.PD` | `0.9` |
| `DOMESTIC_LEAGUE_STATURE.SA` | `0.85` |
| `DOMESTIC_LEAGUE_STATURE.BL1` | `0.85` |
| `DOMESTIC_LEAGUE_STATURE.FL1` | `0.7` |
| `DOMESTIC_LEAGUE_STATURE.DED` | `0.55` |
| `DOMESTIC_LEAGUE_STATURE.PPL` | `0.55` |
| `OTHER_DOMESTIC_LEAGUE_STATURE` | `0.35` |
| `LEAGUE_STATURE_NOTABLE` | `0.7` |
| `DOMESTIC_LEAGUE_NAMES_VI.PL` | `Ngoại hạng Anh` |
| `DOMESTIC_LEAGUE_NAMES_VI.PD` | `La Liga` |

Giải ngoài 7 giải trên (Thổ Nhĩ Kỳ, Séc, Hy Lạp…) không có mặt trong sổ stature — dùng `OTHER_DOMESTIC_LEAGUE_STATURE`, và bảng nội địa của chúng cũng không được tải. Chỉ số được rà **cập nhật theo mùa** theo hệ số UEFA và sức mạnh thực tế của từng giải.

## Hằng số trong code

Tất cả hằng số dưới đây được xuất từ `src/lib/domain/hotness.ts`.

| Tên trong code | Giá trị |
| --- | --- |
| `HOTNESS_WEIGHTS.title` | `0.22` |
| `HOTNESS_WEIGHTS.domestic` | `0.12` |
| `HOTNESS_WEIGHTS.form` | `0.16` |
| `HOTNESS_WEIGHTS.proximity` | `0.08` |
| `HOTNESS_WEIGHTS.attack` | `0.08` |
| `HOTNESS_WEIGHTS.rivalry` | `0.14` |
| `HOTNESS_WEIGHTS.honours` | `0.12` |
| `HOTNESS_WEIGHTS.leagueStature` | `0.08` |
| `DOMESTIC_HOTNESS_PROFILE.hotZonePlaces` | `6` |
| `DOMESTIC_HOTNESS_PROFILE.hotZoneLabel` | `Tranh vô địch` |
| `DOMESTIC_HOTNESS_PROFILE.proximitySpanPlaces` | `10` |
| `DOMESTIC_HOTNESS_PROFILE.distinctDomesticTable` | `false` |
| `DOMESTIC_HOTNESS_PROFILE.domesticLeagueCode` | `PL` |
| `TITLE_RACE_PLACES` | `6` |
| `PROXIMITY_SPAN_PLACES` | `10` |
| `ATTACK_FULL_GOALS_PER_TEAM` | `2.5` |
| `HOTNESS_TIERS.mustWatch` | `70` |
| `HOTNESS_TIERS.worthWatching` | `45` |
| `REASON_MIN_CONTRIBUTION` | `0.065` |
| `REASON_LIMIT` | `4` |

Hồ sơ của Champions League nằm trong cấu hình giải, không phải trong `hotness.ts`: `hotZonePlaces` 8 (đúng số vé đi thẳng vòng 1/8), `hotZoneLabel` "Tranh vé trực tiếp", `proximitySpanPlaces` 18, `distinctDomesticTable` true, `domesticLeagueCode` null — bài kiểm thử của `leagues.ts` đối chiếu vùng đua với biên vùng xếp hạng của giải.

## Giới hạn của mô hình

- Chưa đo cuộc chiến trụ hạng (hai đội cuối bảng gặp nhau vẫn được điểm thấp).
- Không tính đội hình, cầu thủ vắng mặt, chấn thương hay lịch thi đấu dày đặc.
- Trận đã hoãn hoặc đã hủy không được xếp hạng.
- Sổ tay thù hận/danh hiệu là dữ liệu tuyển chọn tĩnh: thiếu cặp đôi hoặc thiếu CLB nhỏ là có thể xảy ra — CLB ngoài sổ cho đóng góp 0, không bị phạt ảo.
- Muốn chỉnh trọng số: chỉ cần đổi `HOTNESS_WEIGHTS` và cập nhật bảng ở trên; giao diện và dữ liệu không đổi.
