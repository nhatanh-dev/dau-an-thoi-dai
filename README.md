# Dấu Ấn Thời Đại — Săn Tư Liệu

Game ôn tập nhiều người chơi sau phần thuyết trình môn MLN131 – Chủ nghĩa xã hội khoa học, chủ đề:
*Dân chủ xã hội chủ nghĩa và Nhà nước pháp quyền xã hội chủ nghĩa ở Việt Nam* (Chương 4, mục III của giáo trình).

> Game được tái sử dụng từ bản VNR202 (Lịch sử Đảng) trên nhánh `main`. Nhánh `mln131` chỉ thay nội dung câu hỏi và các chữ theo chủ đề; luật chơi, chấm điểm, thời gian, xếp hạng, điều khiển và âm thanh giữ nguyên.

Cả lớp vào chung một bản đồ "Phòng Lưu Trữ". Mỗi người chọn một nhân vật (công nhân, nông dân, trí thức, nhà báo, học sinh, tiểu thương, thợ mỏ, phụ nữ; chỉ khác ngoại hình). Các thẻ tư liệu di chuyển liên tục trên bản đồ; người chơi điều khiển nhân vật để chạm vào thẻ, ai chạm trước thì được trả lời câu hỏi trong thẻ đó. Trên bản đồ còn có bóng "tham nhũng" đi tuần, vũng "thiếu minh bạch" và xấp "cải cách hành chính". Máy chiếu hiển thị toàn bộ bản đồ trực tiếp, bảng xếp hạng và dải tin kiểu trang báo. Kết thúc là bục vinh danh và phần xem lại "3 hồ sơ khó nhất".

## 1. Hai màn hình

| Màn hình | Địa chỉ | Thiết bị | Vai trò |
|---|---|---|---|
| **Quản trò / máy chiếu** | `https://<tên-miền>/host` | Laptop nối máy chiếu | Tạo phòng, QR, bản đồ trực tiếp, bảng xếp hạng, điều khiển vòng chơi, vinh danh, xem lại, xuất CSV |
| **Người chơi** | `https://<tên-miền>/` | Điện thoại **hoặc** laptop | Nhập mã phòng + tên, điều khiển nhân vật, trả lời câu hỏi |

Người chơi không cần tài khoản, không cần cài ứng dụng, không cung cấp thông tin cá nhân.

## 2. Luật chơi (hiển thị trên màn hình chờ)

- **Di chuyển:** laptop dùng `W` `A` `S` `D` hoặc phím mũi tên; điện thoại chạm và kéo ngón tay ở bất kỳ đâu trên màn hình (joystick ảo).
- **Thẻ tư liệu:** xanh = dễ (100 điểm), vàng = vừa (200 điểm), đỏ = khó (300 điểm, hiếm hơn, chạy nhanh hơn).
- **Ai chạm trước người đó lấy thẻ.** Máy chủ rút một câu hỏi cùng độ khó mà người đó chưa gặp; hết câu cùng màu thì rút câu chưa gặp ở màu khác (điểm theo màu của câu đó). Thời gian trả lời: xanh 15 giây, vàng 20 giây, đỏ 25 giây; laptop có thể bấm phím `1`–`4` (không dùng `A`–`D`, vì đó là phím đi). Vài trăm mili giây đầu sau khi câu hỏi hiện ra, phím và chạm bị bỏ qua để không trả lời nhầm.
- **Nghỉ một nhịp:** không lấy được thẻ trong 2 giây đầu trận, và trong 1,5 giây sau khi xong mỗi câu (với câu sai thì tính sau 3 giây đứng im). Nhân vật nhấp nháy trong lúc nghỉ. Khi nhiều thẻ chồng lên nhau, người chơi lấy thẻ **gần nhất**.
- **Thẻ mới không mọc sát người chơi:** máy chủ chọn đường đi cho thẻ mới sao cho thẻ không đi qua người chơi đang online trong lúc thẻ còn hiện mờ.
- **Tên hiển thị:** tối đa 16 ký tự, không trùng nhau trong một phòng. Ô nhập có bộ đếm ký tự.
- **Sai hoặc hết giờ:** 0 điểm, đứng im 3 giây, được xem đáp án đúng, lý do sai, nhãn nội dung và nguồn trang.
- **Đang xem kết quả thì không lấy thẻ:** khung kết quả che bản đồ, nên khi khung còn mở (và 0,5 giây sau khi đóng) nhân vật không lấy thẻ. Muốn săn tiếp ngay thì bấm "Săn tiếp" (laptop: `Enter` hoặc `Space`), hoặc chạm vào thông báo trả lời đúng. Thẻ vẫn di chuyển, nên thẻ có thể tự trôi vào người đang đứng yên.
- **Làm lại để ôn:** câu đã sai chỉ quay lại một lần, sau khi người chơi đã gặp hết toàn bộ câu chưa làm. Lượt làm lại **không cộng điểm và không ảnh hưởng xếp hạng**; chỉ ghi nhận "đã sửa sai".
- **Chống lộ đáp án:** trước khi trả lời, người chơi chỉ thấy câu hỏi và các lựa chọn; nhãn nội dung (ví dụ "Đặc điểm thứ năm", "Hoàn thiện NNPQ"), nguồn và giải thích chỉ hiện sau khi trả lời. Máy chủ không gửi các trường này xuống trước (có unit test kiểm tra cả 38 câu).
- **Vật thể trên bản đồ** (giống nhau với mọi người, do máy chủ quyết định):
  - *Tham nhũng* (bóng người đi tuần) — chạm vào thì chậm còn một nửa trong 2,5 giây.
  - *Thiếu minh bạch* (vũng mực) — đi qua thì không thấy thẻ (cả bản đồ nhỏ) trong 3 giây.
  - *Cải cách hành chính* (xấp giấy) — nhặt được thì chạy nhanh hơn 40% trong 4 giây.
  - Sau khi một hiệu ứng hết, có 1,5 giây miễn nhiễm hiệu ứng đó. Người đang trả lời câu hỏi không bị ảnh hưởng.
- **Nhịp trận:** phút thứ 2:30 có *Đợt hồ sơ đỏ* (thẻ đỏ xuất hiện hàng loạt); 60 giây cuối là *Nước rút* (thẻ xuất hiện dày gấp rưỡi). Điểm mỗi thẻ không đổi.
- **Không có va chạm giữa người chơi** (đi xuyên qua nhau) để tránh việc húc phá nhau và bất lợi do trễ mạng.
- **Vòng chơi 5 phút.** Xếp hạng: điểm → số câu đúng → ai đạt mức điểm đó sớm hơn.
- **Nhân vật:** chọn khi vào phòng, đổi được trong phòng chờ. Nhân vật chỉ khác ngoại hình, không có lợi thế.
- **Phòng chờ:** người chơi đi dạo tự do trên bản đồ để tập điều khiển trước khi bắt đầu.
- **Bản đồ tự nới rộng** khi phòng trên 50 người (tối đa gấp 1,5 lần) để mật độ không quá chật.

## 2a. Âm thanh

Toàn bộ âm thanh được tổng hợp bằng Web Audio trong trình duyệt, không dùng tệp nhạc nên không có vấn đề bản quyền.

| Nơi phát | Âm thanh |
|---|---|
| **Máy chiếu** | Nhạc nền theo giai đoạn: phòng chờ (chậm), trong trận (nhịp hành khúc), 60 giây cuối (nhanh hơn, cao hơn), bục vinh danh (giọng trưởng, sau tiếng kèn). Tiếng bíp đếm ngược 3–2–1 và hiệu lệnh bắt đầu, tiếng tích tắc 10 giây cuối, còi báo sự kiện, kèn kết thúc. Nhạc nhỏ lại khi tạm dừng. |
| **Người chơi** | Tiếng lật thẻ khi chạm thẻ (cao dần theo màu), đúng/sai, tích tắc 5 giây cuối khi trả lời, hiệu ứng tham nhũng, thiếu minh bạch, cải cách. Điện thoại **không** phát nhạc nền, để cả lớp không ồn. |

Thanh dưới của máy chiếu có hai nút: nốt nhạc (bật/tắt nhạc nền) và loa (bật/tắt mọi âm thanh). Trình duyệt chỉ cho phát âm thanh sau khi người dùng bấm hoặc gõ phím một lần trên trang; nếu mở lại trang quản trò mà chưa nghe nhạc, bấm vào bất kỳ đâu trên trang. Âm lượng chỉnh ở máy tính và loa của phòng.

## 3. Kiến trúc

```
Trình duyệt (React + Vite, canvas 2D)  ⇄  Socket.IO  ⇄  Node.js server (Express)
                                                           │
                                                           ├─ trạng thái phòng trong bộ nhớ (nguồn sự thật)
                                                           └─ lưu dự phòng: PostgreSQL (DATABASE_URL) hoặc file JSON
```

- **Máy chủ quyết định mọi thứ có ảnh hưởng tới điểm:** vị trí người chơi (giới hạn tốc độ theo hiệu ứng chậm/nhanh, chống dịch chuyển tức thời), việc chạm thẻ (kiểm tra khoảng cách theo vị trí thẻ do máy chủ tính), ai lấy được thẻ khi hai người chạm cùng lúc, va chạm với các vật thể trên bản đồ, chọn câu hỏi, chấm đáp án, thời gian trả lời, thời gian đứng im.
- **Client không bao giờ nhận đáp án trước khi trả lời.** Câu hỏi gửi xuống chỉ có nội dung và các lựa chọn (đã xáo thứ tự với câu 4 đáp án); đáp án đúng và giải thích chỉ gửi sau khi người đó trả lời.
- **Chuyển động thẻ là hàm toán học xác định** (`shared/arena.ts`), máy chủ chỉ gửi tham số khi thẻ xuất hiện; vị trí người chơi gửi 10 lần/giây. Nhờ vậy băng thông và CPU thấp.
- **Kết nối lại:** người chơi lưu mã phiên trong trình duyệt; tải lại trang hoặc mất mạng rồi có lại thì quay về đúng phòng, giữ điểm, và nếu đang trả lời dở thì câu hỏi được mở lại.
- **Khởi động lại máy chủ:** trạng thái được lưu mỗi 2 giây. Nếu máy chủ khởi động lại giữa vòng chơi, phòng được khôi phục ở trạng thái **tạm dừng** để quản trò bấm *Tiếp tục*.

Mã nguồn chính:

| File | Nội dung |
|---|---|
| `server/questions.ts` | Bộ câu hỏi (nội dung, đáp án, lý do sai, giải thích, nguồn trang, độ khó) |
| `server/game.ts` | Luật chơi: di chuyển, thẻ, chấm điểm, xếp hạng, xem lại (thuần logic, có unit test) |
| `server/index.ts` | HTTP + Socket.IO, phân quyền, vòng lặp 10 Hz, lưu trạng thái |
| `shared/arena.ts` | Kích thước bản đồ, tốc độ, quỹ đạo thẻ (dùng chung client/server) |
| `src/PlayerApp.tsx` | Màn hình người chơi (bản đồ, joystick/WASD, câu hỏi, kết quả) |
| `src/HostApp.tsx` | Màn hình quản trò / máy chiếu |
| `src/arena.ts` | Vẽ bản đồ, nhân vật (hoạt ảnh, hiệu ứng), vật thể bằng canvas; nội suy chuyển động |
| `src/AvatarPicker.tsx` | Bảng chọn nhân vật và màu |
| `src/Guide.tsx` | Màn hình "Cách chơi" (biểu tượng động vẽ bằng cùng bộ vẽ của game) |

## 4. Chạy trên máy (Windows / PowerShell)

Yêu cầu: Node.js 20 trở lên (khuyến nghị 22).

```powershell
# Tại thư mục dự án
npm install
npm run dev
```

- Màn hình quản trò: http://localhost:5173/host
- Màn hình người chơi: http://localhost:5173/

Chạy bản build như khi deploy:

```powershell
npm run build
npm start            # mở http://localhost:3000/host
```

Khi chạy trên máy, điện thoại chỉ vào được nếu cùng mạng và mạng cho phép các thiết bị nhìn thấy nhau. Wi-Fi trường thường chặn việc này, vì vậy khi dùng thật nên deploy (mục 5).

## 5. Deploy lên Render (gói miễn phí)

1. Đưa mã nguồn lên GitHub:
   ```powershell
   git init
   git add .
   git commit -m "Dau An Thoi Dai"
   git branch -M main
   git remote add origin https://github.com/<tài-khoản>/dau-an-thoi-dai.git
   git push -u origin main
   ```
2. Vào https://dashboard.render.com → **New** → **Blueprint** → chọn repository. Render đọc `render.yaml` và tạo Web Service. Nếu tạo tay (**New → Web Service**):

   | Mục | Giá trị |
   |---|---|
   | Region | Singapore (gần Việt Nam nhất, độ trễ thấp hơn) |
   | Runtime | Node |
   | Build Command | `npm ci --include=dev && npm run build` |
   | Start Command | `npm start` |
   | Health Check Path | `/healthz` |
   | Instance Type | Free |
   | Environment | `NODE_VERSION=22`, `HOST_PASSWORD=<mật khẩu tự chọn>` (không bắt buộc) |

3. Mở `https://<tên-service>.onrender.com/host`.

**Chạy song song với bản VNR202.** Trên nhánh `mln131`, `render.yaml` đặt tên service là `dau-an-thoi-dai-mln131` và deploy từ nhánh `mln131`, nên bản VNR202 (nhánh `main`, service `dau-an-thoi-dai`) không bị ảnh hưởng. Tạo service mới bằng **New → Blueprint**, chọn repository và nhánh `mln131`; hoặc **New → Web Service**, chọn nhánh `mln131` và điền như bảng trên. Hai service là hai máy chủ riêng, mã phòng và kết quả không dùng chung.

**Lưu ý về gói Free của Render**
- Dịch vụ ngủ sau 15 phút không có truy cập; lần mở đầu tiên sau đó mất khoảng 1 phút. Hãy **mở trang `/host` ít nhất 3–5 phút trước khi chơi**.
- Gói Free có CPU rất nhỏ (một phần nhỏ của một nhân). Khi kiểm thử, máy chủ dùng khoảng 4–5% một nhân CPU cho 100 người chơi; con số này nằm trong khả năng của gói Free nhưng không còn nhiều dư địa. Nếu lớp đông hoặc muốn chắc chắn, có thể nâng tạm lên gói Starter trong buổi thuyết trình rồi hạ lại.
- Render có thể khởi động lại dịch vụ free bất cứ lúc nào và ổ đĩa không bền vững; muốn giữ trạng thái qua lần khởi động lại thì thêm PostgreSQL (mục 6).

## 6. (Tùy chọn) Lưu trạng thái bằng PostgreSQL

Đặt biến `DATABASE_URL` (Render Postgres, Neon, Supabase…). Máy chủ tự tạo bảng `game_rooms` (một dòng JSONB cho mỗi phòng), không cần migration thủ công. Nếu cơ sở dữ liệu tạm thời không truy cập được, trò chơi vẫn chạy bình thường (chỉ mất khả năng khôi phục sau khởi động lại). Không đặt biến này thì trạng thái lưu vào `./data/rooms.json`.

## 7. Hướng dẫn tổ chức phiên thi

**Trước buổi học**
1. Mở `/host` trên laptop nối máy chiếu, bấm **Tạo phòng**.
2. Chạy thử với vài điện thoại và laptop thật. Có thể thêm người chơi giả để xem màn hình khi đông người (mục 9). Sau khi thử, bấm **Phiên mới** để tạo phòng chính thức (phiên thử được giữ riêng).

**Trong buổi học** (khoảng 9 phút)
1. Màn hình chính `/host` → **Tạo phòng mới**. (Nút **Xem cách chơi** cho xem trước phần hướng dẫn bất cứ lúc nào.)
2. **Phòng chờ** (giống Kahoot): QR, mã phòng, bản đồ có người chơi đi lại. Sinh viên quét QR, nhập tên, chọn nhân vật; trong lúc chờ có thể đi dạo để quen điều khiển. Trên trang tham gia cũng có nút **Cách chơi?**.
3. Đủ người → bấm **Vào trận** (hoặc `Space`): máy chiếu và mọi điện thoại cùng hiện màn hình **Cách chơi** (chủ yếu là hình, ít chữ). Nhóm giải thích khoảng 30–45 giây. Người đến muộn vẫn vào được; nút **◂ Phòng chờ** để quay lại nếu cần.
4. Bấm **Bắt đầu săn** (hoặc `Space`): đếm ngược 3 giây, thẻ xuất hiện, vòng chơi 5 phút bắt đầu. Trong lúc chơi, `Space` chỉ có tác dụng **tiếp tục** khi đang tạm dừng (muốn tạm dừng phải bấm nút, tránh chạm nhầm).
5. Trong lúc chơi, máy chiếu hiển thị bản đồ, bảng xếp hạng (tối đa Top 8, tùy chiều cao cửa sổ), dải tin, tỉ lệ đúng của cả lớp và chú thích vật thể. Phút 2:30 có banner *Đợt hồ sơ đỏ*; 60 giây cuối khung bản đồ chuyển sang chế độ *Nước rút*; 10 giây cuối có đếm ngược lớn.
6. Hết giờ: bục vinh danh Top 3 (kết quả chính thức, phòng bị khóa).
7. Bấm **Hồ sơ khó nhất** để chiếu lần lượt 3 câu cả lớp sai nhiều nhất, kèm phân bố lựa chọn, giải thích và "bẫy kiến thức". Nhóm giảng lại ở bước này. Bấm **Bục vinh danh** để quay lại.
8. Bấm **Tải kết quả (CSV)**.

**Xử lý tình huống**
- *Tạm dừng / Tiếp tục*: dừng toàn bộ đồng hồ, thẻ và người chơi.
- *+1 phút*: kéo dài vòng chơi.
- *Kết thúc*: chốt kết quả sớm (câu đang trả lời dở không được tính).
- Nút **x/y trực tuyến**: danh sách người chơi, mời người dùng tên không phù hợp ra khỏi phòng.
- Laptop quản trò bị tải lại trang: mở lại `/host`, chọn **Mở lại** ở phiên tương ứng.

## 8. Sửa bộ câu hỏi

Nội dung nằm trong `server/questions.ts`. Mỗi câu gồm `prompt`, `options` (đáp án sai có `why`), `correct` (chỉ số đáp án đúng, bắt đầu từ 0), `level` (`NB` = thẻ xanh, `TH` = thẻ vàng, `VD` = thẻ đỏ), `explanation`, `source`, `milestone`.

```powershell
npm test        # kiểm tra cấu trúc bộ câu hỏi và luật chơi
npm run bank    # xuất bản đọc được: "Ngan hang cau hoi - MLN131.md"
```

## 9. Kiểm thử và chạy thử với người chơi giả

```powershell
npm test                                                   # unit test luật chơi

npm run build; npm start                                   # cửa sổ 1: chạy máy chủ
npx tsx scripts/loadtest.ts http://localhost:3000 100 60   # cửa sổ 2: giả lập 100 người chơi trong 60 giây và kiểm tra kết quả
npx tsx scripts/balance.ts http://localhost:3000 12 295    # so sánh chiến thuật săn thẻ (gần nhất / chỉ đỏ / chỉ xanh)

# Thêm 25 người chơi giả vào một phòng đang mở (để tập dượt trình chiếu):
npx tsx scripts/bots.ts https://<tên-miền> <mã-phòng> 25 600
```

Kết quả kiểm thử chi tiết: `TESTING.md`.

## 10. Nguồn nội dung

Bộ Giáo dục và Đào tạo, *Giáo trình Chủ nghĩa xã hội khoa học* (dành cho bậc đại học hệ không chuyên lý luận chính trị), NXB Chính trị quốc gia Sự thật, Hà Nội, 2021, Chương 4, mục III (tr. 149–163). Số trang trong game là số trang in.

Bộ câu hỏi gồm 38 câu: 13 thẻ xanh (nhận biết), 16 thẻ vàng (thông hiểu), 9 thẻ đỏ (vận dụng). Câu "Đóng dấu hồ sơ" yêu cầu xếp một giải pháp vào nhóm *Phát huy dân chủ XHCN*, *Hoàn thiện Nhà nước pháp quyền* hoặc *Cả hai nhóm* (mục 3, tr. 159–163). Game không dùng hình ảnh tư liệu; phần nhìn được dựng bằng typography, CSS và canvas.
