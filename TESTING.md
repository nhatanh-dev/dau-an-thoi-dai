# Báo cáo kiểm thử — Dấu Ấn Thời Đại (bản Săn Tư Liệu, có nhân vật và vật thể)

Ngày kiểm thử: 09–10/12/2026. Môi trường: Linux, Node.js 22, Chrome (điều khiển tự động), PostgreSQL 16 (local). Máy chủ và client giả lập chạy trên **cùng một máy**, nên số đo độ trễ không phản ánh mạng thật.

## MLN131. Tái sử dụng cho môn Chủ nghĩa xã hội khoa học (12/12/2026, nhánh `mln131`)

Chủ đề: *Dân chủ xã hội chủ nghĩa và Nhà nước pháp quyền xã hội chủ nghĩa ở Việt Nam* (Giáo trình CNXHKH, Chương 4, mục III, tr. 149–163). Các mục 0a–0h bên dưới là lịch sử kiểm thử của bản VNR202 và vẫn đúng cho phần luật chơi.

**Bộ câu hỏi.** `mln131-cau-hoi.patch` qua `git apply --check` không lỗi và được áp một lần; `server/questions.ts` sau khi áp trùng từng byte với `questions (1).ts`. 38 câu: 13 xanh, 16 vàng, 9 đỏ; 6 câu đóng dấu với ba nhóm *Phát huy dân chủ XHCN / Hoàn thiện Nhà nước pháp quyền / Cả hai nhóm*. Nội dung học thuật giữ nguyên như bản gửi. `npm run bank` tạo `Ngan hang cau hoi - MLN131.md`, khác bản gửi đúng một dòng (tên vật thể trên bản đồ, xem dưới).

**Chữ trên giao diện** (chỉ đổi chữ, không đổi cơ chế):

| Bản VNR202 | Bản MLN131 |
|---|---|
| VNR202 · Nhóm 2 · Lịch sử Đảng; "Săn tư liệu 1930 – 1939" | MLN131 · Chủ nghĩa xã hội khoa học; "Dân chủ XHCN & Nhà nước pháp quyền XHCN" |
| Chữ chìm "1930" / "1939" trên bản đồ | "Dân chủ" / "Pháp quyền" |
| Mật thám / Vết mực kiểm duyệt / Xấp truyền đơn | Tham nhũng / Thiếu minh bạch / Cải cách hành chính (cùng hình vẽ, cùng hiệu ứng 2,5 / 3 / 4 giây) |
| Cao trào (60 giây cuối) | Nước rút |
| "Cuộc đua về 1945" | "Bảng xếp hạng · Top N" |
| "Bẫy lịch sử" (màn xem lại) | "Bẫy kiến thức" |
| Khẩu hiệu bục vinh danh "Kiên định mục tiêu chiến lược — linh hoạt sách lược đấu tranh." | "Dân giàu, nước mạnh, dân chủ, công bằng, văn minh." (mục tiêu tổng quát, giáo trình tr. 151; câu m03) |
| `render.yaml`: service `dau-an-thoi-dai` | service `dau-an-thoi-dai-mln131`, deploy từ nhánh `mln131` để bản VNR202 trên `main` không bị ảnh hưởng |

**Câu đóng dấu trên điện thoại.** Ba nhãn nhóm mới dài hơn nhãn năm cũ và xuống hai dòng. Ở 320×568 hộp câu hỏi phải cuộn và dòng "Còn … giây" bị đẩy khỏi màn hình; đã thu nhỏ chữ và khoảng cách của riêng câu đóng dấu trên màn hình hẹp/thấp, ngắt dòng cân. Đo lại: 320×568, 360×640, 375×667, 360×740, 390×844 đều không cuộn, ba nút không tràn chữ.

**Chống lộ đáp án.** Unit test mới đi qua cả 38 câu: gói câu hỏi chỉ có các trường token, tier, points, retry, type, prompt, card, options, deadlineG, limitMs; không chứa nguồn, giải thích, lý do sai hay nhãn nội dung; trạng thái gửi cho máy chiếu và cho người chơi trong lúc trả lời cũng không chứa đáp án; nhãn chỉ có trong kết quả sau khi trả lời. Trên trình duyệt, ghi lại mọi gói tin socket người chơi nhận từ lúc chạm thẻ tới lúc trả lời (14 câu, có 4 câu đóng dấu): không có `milestone`, `source`, `explanation`, `why`, `correct`. Câu đóng dấu giữ thứ tự ba nhóm cố định; câu trắc nghiệm vẫn xáo đáp án.

**Kết quả:** `npm run typecheck` sạch; `npm test` **34/34**; `npm run build` thành công; giả lập 100 người **31/31**. Chạy thật trên Chrome: máy chiếu 1366×768 (menu, phòng chờ, giới thiệu, trận, bục vinh danh, 3 hồ sơ khó nhất), người chơi laptop (đi tới thẻ, trả lời đúng/sai, đóng dấu), người chơi điện thoại 5 cỡ màn hình, 14 bot. Không có lỗi JavaScript ở mọi trang.

Chưa kiểm tra được: điện thoại thật, máy chiếu thật, bản deploy MLN131 trên Render (chưa tạo service).

## 0h. Âm thanh, kiểm thử bản deploy lần 3 (11/12/2026)

Claude extension chơi lại phòng 740534: giới hạn tên 16 ký tự, host không tràn, thông báo phiên cũ đều đạt.

| Phát hiện | Xử lý |
|---|---|
| Câu hỏi bật lên khi nhân vật đứng yên (6 lần trong 2–3 phút), có 2 lần khi khung kết quả vẫn đang mở | Thẻ di chuyển nên có thể trôi vào người đang đứng yên; đó là luật chơi và được giữ nguyên. Lỗi thật là client vẫn lấy thẻ khi khung kết quả còn mở (khung che bản đồ, người chơi không thấy thẻ, và câu mới thay luôn phần giải thích đang đọc). Giờ không lấy thẻ khi khung kết quả còn mở và 0,5 giây sau khi đóng. Thông báo trả lời đúng tự đóng sau 2,2 giây (trước 2,6 giây). "Săn tiếp" đóng được bằng `Enter`/`Space` trên laptop. |
| Dấu ngã của "Ỗ" bị xén ở tên góc trái màn người chơi và ở dòng hạng 4 trở đi trên bục | Các ô tên có `…` mở rộng vùng cắt lên trên 0,3em mà không đổi vị trí chữ hay chiều cao dòng (`padding-top` + `margin-top` âm). Đã chụp phóng to 3 lần: ô tên người chơi, cột "Cuộc đua về", danh sách hạng 4+. |

**Âm thanh mới** (xem README mục 2a): nhạc nền 4 đoạn trên máy chiếu, đếm ngược, tích tắc 10 giây cuối, tiếng lật thẻ theo màu và tích tắc 5 giây cuối khi trả lời trên máy người chơi, nút bật/tắt nhạc nền riêng.

Kiểm tra âm thanh: thu tín hiệu ra của trang quản trò qua một phiên thật (phòng chờ → đếm ngược → trận → cao trào → tạm dừng → kết thúc → bục) bằng Chrome headless. Chế độ nhạc đổi đúng theo từng giai đoạn; mức nhạc nền khoảng −30 dBFS (RMS), hiệu ứng đỉnh khoảng −5 dBFS, không bị méo; tạm dừng giảm nhạc còn khoảng một nửa; tắt nhạc thì im hẳn sau khoảng 1 giây. Không có lỗi JavaScript. Chưa kiểm tra được: nghe thật trên loa máy chiếu và trên iPhone (Safari chỉ phát sau lần chạm đầu tiên).

Kiểm tra lại: unit test **33/33**, luồng người chơi trên Chrome (khung kết quả đang mở + một thẻ nằm ngay dưới nhân vật: 0 lần lấy thẻ; lấy được sau khi khung đóng).

## 0g. Kiểm thử lại bản deploy lần 2 (11/12/2026)

Claude extension chơi lại trên Render (phòng 558187, 30 bot). Các lỗi ở mục 0f đã được xác nhận là hết: nút host bấm được khi tạm dừng, phím `A`/`D` không chọn đáp án, màn trả lời sai hiện đủ nội dung, câu hỏi không tự bật lúc bắt đầu. Nhóm cũng đã thử trên điện thoại thật và không gặp lỗi.

| Phát hiện | Xử lý |
|---|---|
| Thẻ mới đôi khi mọc ngay dưới chân người chơi, mở câu hỏi người chơi không chọn | Máy chủ thử tối đa 12 đường đi cho mỗi thẻ mới, giữ đường đầu tiên mà thẻ cách mọi người chơi đang online ít nhất 260 đơn vị từ lúc mọc tới 0,6 giây sau khi thẻ hiện rõ (nếu không có thì lấy đường xa nhất). Có unit test. |
| Tên dài bị cắt "…" trên bục vinh danh; dấu tiếng Việt chồng tầng có thể bị xén | Giới hạn tên còn 16 ký tự (dùng chung cho client và máy chủ), có bộ đếm trong ô nhập. Tên trên bục được xuống tối đa 2 dòng cân nhau, có thêm khoảng trống phía trên cho dấu. |
| Trang host cao 792 px trong cửa sổ 789 px | Quy tắc `flex: 1` của `.stage` ghi đè chiều cao của màn hình chơi. Đã cố định chiều cao, trừ đúng phần đệm 64 px dành cho thanh dưới. Đo lại ở 1438×789, 1366×650, 1280×720, 1920×950, 1024×600: màn hình chơi không còn tràn. |
| Dòng đỏ "Phiên chơi cũ không còn" khi mở trang để vào phòng mới | Đổi thành ghi chú trung tính màu xám: "Ván chơi trước đã kết thúc hoặc phòng đã đóng. Nhập mã phòng mới để vào chơi." |
| Trả lời được trong lúc tạm dừng | Giữ nguyên: nhóm không dùng chức năng tạm dừng trong buổi học. |
| Số người online tụt giữa trận | Lệnh bot hết thời lượng. Muốn bot ở hết ván thì dùng thời lượng 420 giây. |

Kiểm tra lại: unit test **33/33**, giả lập 100 người **31/31**, chạy giao diện thật ở 5 cỡ cửa sổ, màn hình tham gia trên khung điện thoại 390×844. Không có lỗi JavaScript.

Cân bằng sau thay đổi (36 bot, 5 phút): gần nhất 4.133 điểm, chỉ thẻ xanh 4.111, chỉ thẻ đỏ 2.678, đứng yên 1.878 (hạng tốt nhất 26/36). Người đứng yên giảm từ khoảng 57% xuống khoảng 45% điểm của người chủ động, vì thẻ mới không còn mọc sát họ.

Còn lại: ở cửa sổ thấp 650 px, nếu có nhiều người đồng hạng trên bục và tên dài hai dòng, trang bục vinh danh có thể cuộn một chút.

## 0f. Sửa theo kết quả kiểm thử thực tế của Claude extension (11/12/2026)

Một Claude extension đã chơi thử bản deploy thật trên Render (1 người chơi + 30 bot + máy chiếu giả lập). Các lỗi báo cáo và cách xử lý:

| # | Lỗi báo cáo | Xử lý |
|---|---|---|
| 1 | Sau khi bấm "Tạm dừng", các nút "Tiếp tục", "+1 phút", "Kết thúc" không bấm được (lớp phủ đè lên thanh dưới) | Lớp "TẠM DỪNG" đổi từ màn phủ kín thành thẻ nhỏ, `pointer-events: none`, nằm dưới các hộp thoại. Đã bấm bằng chuột thật ở 5 cỡ cửa sổ: cả ba nút chạy. `Space` giờ chỉ tiếp tục ván đang tạm dừng, không còn cuộn trang. |
| 2 | Phím `A`/`D` vừa là phím đi vừa là phím chọn đáp án: chạm thẻ khi đang giữ `A`/`D` thì bị chấm sai ngay | Bỏ phím tắt `A`–`D`, chỉ còn `1`–`4`; bỏ qua phím lặp; thêm khóa nhập 450 ms sau khi câu hỏi hiện (cũng chống chạm nhầm trên điện thoại). Đã kiểm tra bằng trình duyệt: giữ `D` và bấm `A`, `D`, `B`, `C` khi câu hỏi mở, câu hỏi vẫn mở. |
| 3 | Chữ "TẠM DỪNG" đè lên hộp kết quả | Như mục 1: lớp này nằm dưới hộp thoại. |
| 4 | Trang host tràn dọc, dòng chú thích bị thanh dưới che | Nguyên nhân thật: hàng lưới của màn hình chơi là `auto` nên cột bên phải kéo dài theo nội dung. Đặt `minmax(0, 1fr)`, cho bảng tin co lại, số dòng bảng xếp hạng theo chiều cao cửa sổ. Phòng chờ: giảm cỡ QR, mã phòng, tiêu đề ở cửa sổ thấp (trước đó mã phòng bị thanh dưới che ở cao 650 px). Đo mức tràn (px) ở 1366×650, 1280×720, 1366×789, 1920×950: màn hình chơi 0, phòng chờ 0–11 (chỉ là phần đệm dưới), bục vinh danh 0–5; 1024×600 còn 7 px ở màn hình chơi. |
| 5 | Tên người chơi chồng nhau trên bản đồ host | Nhãn tên đặt sau cùng, ưu tiên bản thân rồi top 10, bỏ nhãn nếu chồng lên nhãn đã đặt; người đang offline không có nhãn. |
| 6 | Tên dài trên bục vinh danh xuống dòng | Một dòng, cắt bằng dấu "…" khi quá dài. |
| – | Câu hỏi tự bật lên ngay khi bắt đầu và ngay sau mỗi câu | Thêm "nghỉ một nhịp": 2 giây đầu trận và 1,5 giây sau mỗi câu (sau câu sai tính từ lúc hết đứng im); nhân vật nhấp nháy trong lúc nghỉ. Máy chủ kiểm tra, không chỉ client. |
| – | Chạm thẻ xanh nhưng ra câu thẻ đỏ | Khi nhiều thẻ chồng lên người chơi, client chọn thẻ đầu danh sách. Giờ chọn thẻ gần nhất. |
| – | Màn trả lời sai không nhắc lại câu hỏi và đáp án đã chọn | Hiện thêm câu hỏi (kèm nội dung thẻ nếu có) và "Bạn đã chọn". |
| – | Số người online tụt từ 31/31 xuống 1/31 | Không phải lỗi game: lệnh bot `scripts/bots.ts` có thời lượng cố định, hết giờ thì bot ngắt kết nối. |
| – | 8 nút chọn nhân vật không có tên (accessibility) | Thêm `aria-label` theo tên nhân vật. |

Số liệu cân bằng sau thay đổi (36 bot, 5 phút, độ chính xác giả định 85/70/55%): nearest-any 3.889 điểm, chỉ thẻ xanh 3.967, chỉ thẻ đỏ 2.633, **đứng yên 2.233 (hạng tốt nhất 19/36)**. Người không di chuyển vẫn nhận được khoảng 57% điểm của người chủ động vì thẻ chạy ngang qua mình, nhưng không lọt top. Giữ nguyên thiết kế này (người chơi ít vận động vẫn được tham gia); chỉ cần biết khi giải thích với lớp.

Kiểm tra lại: unit test **32/32** (thêm 2 test cho nghỉ nhịp; chỉnh 4 test cũ theo mốc thời gian mới), typecheck và build sạch, giả lập 100 người **31/31**, chạy giao diện thật trên Chrome với 30 bot ở 5 cỡ cửa sổ, và luồng người chơi (đi tới thẻ, giữ phím, trả lời đúng/sai, tạm dừng khi đang xem kết quả). Không có lỗi JavaScript.

Chưa kiểm tra được: điện thoại thật (joystick, Safari iPhone), máy chiếu thật, mạng wifi lớp.

## 0e. Áp dụng kết quả đối chiếu giáo trình lần 3 (10/12/2026)

Nội dung (theo kết quả ChatGPT đối chiếu bản scan giáo trình tr. 71–93):

- Chỉnh nhẹ 7 câu: x01 (giải thích D, tr. 73–74), n03 (tên tác phẩm "Tờrốtxky và phản cách mạng", tr. 88 — sửa ở mọi chỗ xuất hiện), q05 (giải thích A, tr. 78), n09 (giải thích A, tr. 91), n11 (bỏ từ "chỉ" trong giải thích C), s06 (trích dẫn nguyên văn "những điều dân chủ đơn sơ", tr. 85 — sửa cả cách diễn đạt tương tự ở x03), x03 (tình huống "giai đoạn 1936–1937").
- Viết lại x04: hỏi nhận định được số liệu chứng minh trực tiếp; giải thích vì sao không so được 54 cuộc/1 tháng với 121 cuộc/3 tháng.
- Hai đề xuất nâng cao: thay s02 bằng x05 (Luận cương 10/1930 nhấn mạnh cách mạng ruộng đất, tr. 76–77); nâng cấp q03 thành câu "vì sao chính quyền Xôviết là đỉnh cao" (tr. 73–74). Các phương án sai của hai câu này chỉ dùng dữ kiện đã được xác nhận ở các câu khác trong ngân hàng.
- Bỏ nhãn "Cần xác nhận" ở x01 và n11; x02 chuyển căn cứ sang "tổng hợp từ dữ kiện giáo trình" (tr. 72, 74, 87); n05 giữ Gợi ý CQ.
- Vẫn 32 câu, tỷ lệ 10 xanh / 14 vàng / 8 đỏ. Căn cứ: 21 trực tiếp, 10 tổng hợp, 1 Gợi ý CQ. Đáp án đúng là phương án dài nhất ở 3/23 câu trắc nghiệm.

Luật chơi: thứ tự rút câu đổi thành **câu chưa gặp cùng màu → câu chưa gặp màu khác → câu làm lại (không tính điểm)**. Trước đây câu làm lại cùng màu được ưu tiên hơn câu chưa gặp màu khác, khiến người chơi có thể nhận một lượt 0 điểm trong khi kho vẫn còn câu tính điểm. Đã cập nhật lời nhắc trên điện thoại, README và file ngân hàng câu hỏi (bản 5).

Kiểm tra lại: unit test **30/30** (thêm test thứ tự rút câu và test ngân hàng sau đối chiếu: không còn "Trotsky", "dân chủ sơ bộ", không còn nhãn cần xác nhận). Typecheck, build sạch. Giả lập 100 người chơi: 31/31 đạt.

## 0d. Review toàn bộ (10/12/2026)

Đã đọc lại toàn bộ mã máy chủ (luật chơi, chống gian lận, lưu trạng thái) và client (người chơi, quản trò, bản đồ). Các lỗi tìm thấy và đã sửa:

- **Người chơi đã trả lời hết 32 câu làm mất thẻ của người khác:** máy chủ xóa thẻ trước khi biết người đó còn câu để hỏi hay không, nên mỗi lần chạm vào thẻ là thẻ biến mất. Đã sửa: thẻ ở lại trên bản đồ; điện thoại ngừng chạm thẻ và hiện dòng "Bạn đã giải hết kho tư liệu — chờ kết quả chung cuộc!". Trường hợp này có thể xảy ra với người chơi nhanh nhất lớp (32 câu trong khoảng 5 phút).
- **"+1 phút" khi đang ở 60 giây cuối:** bị lùi khỏi giai đoạn cao trào nhưng khi quay lại 60 giây cuối thì không còn thông báo "Cao trào". Đã sửa: cao trào báo lại ở phút cuối mới.
- **Bục vinh danh khi điểm bằng nhau ở mức 0:** người 0 điểm vẫn được đặt lên bục và nhận dấu "Vinh danh" trên điện thoại. Đã sửa: chỉ người có điểm mới lên bục. Hai người bằng điểm thật sự (cùng điểm, cùng số câu đúng, cùng thời điểm) vẫn đứng chung bậc như trước.
- **Dấu "Chưa đúng" bị che một góc** bởi ô "Đáp án đúng" ngay dưới. Đã giãn khoảng cách.
- **Đáp án đúng thường là phương án dài nhất:** 17/23 câu trắc nghiệm có đáp án đúng dài nhất, nên người chơi có thể đoán mẹo. Đã viết lại độ dài các phương án (chủ yếu nối dài phương án sai và rút gọn câu chữ phương án đúng, **không thêm sự kiện mới vào đáp án đúng**). Kết quả: 3/23 câu đáp án đúng dài nhất, 4/23 ngắn nhất. Vị trí đáp án đúng được xáo trộn mỗi lần hỏi. File ngân hàng câu hỏi đã được tạo lại; nên gửi lại cho ChatGPT để đối chiếu giáo trình.

Kiểm tra lại sau khi sửa:

- Unit test **28/28** (thêm 2 test cho 2 lỗi máy chủ ở trên). Typecheck và build sạch.
- Giả lập **100 người chơi** trong 40 giây: **31/31 đạt**, phản hồi khi chạm thẻ p95 1 ms (cùng máy), vòng lặp máy chủ tối đa 1,5 ms / 100 ms.
- Chạy giao diện thật trên Chrome (quản trò 1366×768, điện thoại 390×844, laptop 1280×720): phòng chờ → Cách chơi → chơi → laptop điều khiển bằng WASD tới chạm thẻ, trả lời đúng và sai, chờ đứng lại 3 giây, "Săn tiếp" → "+1 phút" → Kết thúc → bục vinh danh. Không có lỗi JavaScript.

Những điểm đã xem xét và giữ nguyên (theo thiết kế):

- Người chơi vẫn trả lời được câu đang mở khi quản trò tạm dừng (đồng hồ câu hỏi cũng dừng). Tạm dừng chỉ chặn di chuyển và chạm thẻ mới.
- Người bị mời ra khỏi phòng có thể vào lại bằng tên khác (không có tài khoản nên không chặn tuyệt đối được). Quản trò mời ra lần nữa nếu cần.
- Khi người chơi đã gặp hết câu của một màu, thẻ màu đó có thể đưa ra câu ở màu khác; số điểm theo màu của câu thực tế được hỏi và hiện rõ trên đầu câu hỏi.

## 0c. Chỉnh giao diện màn hình chính và phòng chờ

- Tên game viết hoa có dấu chồng (Ấ, Ầ) bị đè lên đường kẻ: tăng khoảng cách dòng cho tiêu đề ở mọi màn hình.
- Màn hình chính dựng lại thành một khối cân đối ở giữa màn hình.
- Mã phòng và các con số dùng kiểu số thẳng hàng.
- Bục vinh danh thu gọn cho vừa màn hình 1366×768; nút "Tải CSV" và "Phiên mới" chuyển xuống thanh điều khiển.
- Kiểm tra bằng ảnh chụp ở 1366×768, 1920×1080 và điện thoại 390×844: không có lỗi JavaScript. Unit test 26/26.

## 0b. Màn hình chính, phòng chờ, "Cách chơi" (lần kiểm thử mới nhất)

- Luồng mới: màn hình chính → phòng chờ → **Cách chơi** (máy chiếu + điện thoại) → đếm ngược → chơi.
- **Unit test: 26/26 đạt** (thêm test luồng phòng chờ → cách chơi → đếm ngược; vẫn vào phòng và đổi nhân vật được trong lúc xem cách chơi). Chạy lại bộ test 40 lần liên tiếp: 0 lần lỗi (trước đó phát hiện 1 test thỉnh thoảng lỗi do thẻ sinh ngẫu nhiên không có màu cần thử — đã sửa test cho cố định).
- **Giả lập 60 người chơi:** 31/31 đạt.
- **Giao diện** (Chrome, 20 người chơi giả): chụp màn hình chính, hộp "Xem cách chơi", phòng chờ và màn hình Cách chơi ở 1366×768 và 1920×1080; trên điện thoại 390×844: nút "Cách chơi?" ở trang tham gia và lớp "Cách chơi" khi quản trò bấm Vào trận. Không có lỗi JavaScript. Đã chỉnh sau khi xem ảnh: biểu tượng bị phóng to tràn ô, số người bị cắt ở phòng chờ 1366×768, nút ở màn hình chính quá hẹp.

## 0a. Bản 3 của ngân hàng câu hỏi + cân bằng luật chơi (lần kiểm thử mới nhất)

- **Unit test: 25/25 đạt**, trong đó có test mới:
  - Bộ câu hỏi đúng 32 câu, tỷ lệ 10 xanh / 14 vàng / 8 đỏ, mọi câu có ghi loại căn cứ (trực tiếp / tổng hợp / Gợi ý CQ).
  - Thời gian trả lời theo màu thẻ: 15 / 20 / 25 giây.
  - Mốc thời gian (có thể gợi ý đáp án) không có trong dữ liệu câu hỏi gửi xuống, chỉ có trong kết quả sau khi trả lời.
  - Lượt làm lại: chỉ một lần, không cộng điểm, không đổi số câu đúng/xếp hạng, không tính vào thống kê "hồ sơ khó nhất"; không có lượt thứ ba.
- **Giả lập 100 người chơi:** 31/31 đạt (điểm từng người khớp tổng điểm máy chủ báo); CPU khoảng 4,4% một nhân.
- **Thử cân bằng chiến thuật** (`scripts/balance.ts`, 36 bot chia 3 nhóm, chơi trọn 5 phút có Đợt hồ sơ đỏ và Cao trào). Độ chính xác của bot là **giả định**: xanh 85%, vàng 70%, đỏ 55%.

  | Chiến thuật | Điểm trung bình | Câu đúng TB | Hạng tốt nhất |
  |---|---|---|---|
  | Săn thẻ gần nhất (mọi màu) | 4.017 | 22,3 | 2 |
  | Chỉ săn thẻ xanh | 3.275 | 19,0 | 1 |
  | Chỉ săn thẻ đỏ | 1.550 | 6,7 | 24 |

  Kết luận rút ra từ lần chạy này (với giả định trên): chỉ săn thẻ đỏ **không** phải chiến thuật có lợi, vì thẻ đỏ hiếm, chạy nhanh, bị nhiều người tranh và cần thời gian trả lời dài hơn; săn linh hoạt mọi màu cho điểm trung bình cao nhất. Đây là bot, chưa phải người thật: cần xem lại khi tập dượt với người thật.
- **Giao diện:** câu hỏi trên điện thoại không còn hiển thị mốc thời gian; khi trả lời sai, khung kết quả hiện đáp án đúng, lý do sai, mốc thời gian, nguồn trang, và nút "Săn tiếp" sau khi hết 3 giây đứng im. Không có lỗi JavaScript.
- **Chưa kiểm thử:** nội dung lịch sử của 4 câu mới (x01–x04) và các mục "Cần xác nhận" chưa được đối chiếu lại với giáo trình; thiết bị thật; mạng thật.

## 0. Bổ sung nhân vật, vật thể, sự kiện

- **Unit test: 22/22 đạt**, gồm 6 test mới:
  - Chọn nhân vật: hợp lệ khi vào phòng và trong phòng chờ, từ chối giá trị sai, không đổi được sau khi bắt đầu.
  - Bản đồ nới rộng với 100 người; mọi thẻ nằm trong bản đồ.
  - Mật thám: chạm thì bị chậm, tốc độ bị máy chủ giới hạn còn một nửa, sau đó có thời gian miễn nhiễm.
  - Vết mực: chỉ có tác dụng sau khi hiện rõ; truyền đơn: nhặt được thì máy chủ cho chạy nhanh hơn và truyền đơn xuất hiện lại sau 5 giây.
  - Người đang trả lời câu hỏi không bị vật thể ảnh hưởng.
  - Đợt hồ sơ đỏ ở phút 2:30 tạo thêm thẻ đỏ; 60 giây cuối số thẻ tăng gấp rưỡi; sự kiện được gửi tới mọi người.
- **Giả lập 100 người chơi** (bot tự điều chỉnh tốc độ theo hiệu ứng): **31/31 đạt**; CPU khoảng **4,8% một nhân**; độ trễ xác nhận chạm thẻ p95 = 2 ms (cùng máy).
- **Giao diện** (Chrome, 28 người chơi giả + 1 điện thoại + 1 laptop, chạy trọn đến phút 4): bảng chọn nhân vật khi vào phòng và trong phòng chờ; laptop đi vào mật thám, vết mực, truyền đơn bằng phím `W A S D` và nhận đúng hiệu ứng (che thẻ, thông báo, âm thanh); banner Đợt hồ sơ đỏ trên máy chiếu và điện thoại; chế độ Cao trào; bục vinh danh. Không có lỗi JavaScript.
- Đã sửa sau khi xem ảnh chụp: mũ nhân vật *Nhà báo* dễ nhầm với mật thám (đổi sang mũ nỉ màu nâu); lớp mực che gần hết màn hình kể cả chính nhân vật (đổi thành vệt mực quanh viền, chừa phần giữa); vết mực có thể xuất hiện ngay dưới chân người chơi lúc bắt đầu (máy chủ tránh đặt vết mực sát người chơi).
- Các mục ở phần 5 (thiết bị thật, mạng thật, Render) vẫn **chưa** kiểm thử.

## 1. Unit test luật chơi — `npm test`

**16/16 đạt** (bản trước khi thêm nhân vật và vật thể; nay là 22/22, xem mục 0).

| Nhóm | Nội dung |
|---|---|
| Bộ câu hỏi | 32 câu; không trùng mã; số lựa chọn đúng dạng; mọi đáp án sai có lý do sai; đủ ba mức độ khó |
| Tên người chơi | Loại ký tự vô hình, giới hạn 16 ký tự, không trùng tên |
| Xếp hạng | Điểm → số câu đúng → đạt điểm sớm hơn; đồng hạng kiểu 1, 1, 3 |
| Luồng chơi | Phòng chờ cho đi lại nhưng không có thẻ; đếm ngược 3 giây rồi mới chơi |
| Di chuyển | Giới hạn tốc độ (chống dịch chuyển tức thời), giữ trong bản đồ, bỏ qua dữ liệu không hợp lệ |
| Chạm thẻ | Phải chạm thật; thẻ vừa xuất hiện chưa lấy được; người chạm sau bị từ chối; đang trả lời thì không lấy thẻ khác |
| Bảo mật nội dung | Câu hỏi gửi xuống không chứa đáp án đúng, giải thích, lý do sai |
| Chấm điểm | Đúng nhận đủ điểm theo màu thẻ; xáo thứ tự lựa chọn vẫn chấm đúng; không dùng lại được mã câu hỏi |
| Trả lời sai | 0 điểm, đứng im 3 giây (không đi, không lấy thẻ); câu sai quay lại sau với nửa điểm |
| Chọn câu | Ưu tiên câu chưa gặp cùng độ khó |
| Hết giờ / tạm dừng | Hết 20 giây tính là sai; tạm dừng đóng băng đồng hồ, thẻ và hạn trả lời; +1 phút |
| Kết thúc | Khóa phòng, câu dở không tính, danh sách 3 câu khó nhất, CSV, chuyển qua lại màn xem lại |
| Khác | Người bị mời ra không thao tác được; lưu/khôi phục giữ điểm và tự tạm dừng |

## 2. Giả lập cả lớp — `scripts/loadtest.ts`

Bot đi theo thẻ gần nhất với tốc độ hợp lệ, chạm, chờ 0,8–3,8 giây rồi trả lời (đúng khoảng 65%).

| Lần chạy | Lưu trạng thái | Người chơi | Thời gian chơi | Kết quả |
|---|---|---|---|---|
| 1 | File JSON | 60 | 40 giây | 25/28 (3 lỗi kịch bản test, xem dưới) |
| 2 | File JSON | 100 | 45 giây | **31/31 đạt** |
| 3 | PostgreSQL **không chạy** | 30 | 20 giây | **31/31 đạt**, game vẫn chạy bình thường khi cơ sở dữ liệu mất kết nối |
| 4 | PostgreSQL | 30 | 20 giây | **31/31 đạt** |
| 5 (bản build cuối) | File JSON | 100 | 60 giây | **31/31 đạt** |

Lỗi tìm thấy và đã sửa trong quá trình này:
- Lần 1: sau một lúc đứng yên, người chơi có thể "nhảy" 237 đơn vị trong một lần gửi vị trí. Đã giảm cửa sổ cho phép, lần sau đo được tối đa 109 đơn vị (bằng tốc độ hợp lệ).
- Lần 1: hai lỗi còn lại do thứ tự kịch bản test (thẻ bị bot khác lấy trước), đã sửa kịch bản.
- Lần đầu với PostgreSQL: dữ liệu của phiên bản game cũ trong cơ sở dữ liệu làm máy chủ dừng khi khởi động. Đã thêm số phiên bản cho dữ liệu lưu (bỏ qua dữ liệu cũ) và cô lập lỗi theo từng phòng để một phòng lỗi không làm dừng cả máy chủ.
- Khi kiểm thử giao diện: người chơi mới vào phòng không nhận được trạng thái cá nhân ban đầu (màn hình bản đồ không vẽ). Đã sửa để máy chủ luôn gửi lại trạng thái đầy đủ khi kết nối.

Các kiểm tra trong mỗi lần chạy (lần 5):
- 100 người tham gia đồng thời trong khoảng 0,14 giây; tên trùng bị từ chối.
- Người không có mã quản trò không bắt đầu được game, không vào được kênh quản trò.
- Gửi vị trí "dịch chuyển" 900 đơn vị bị giới hạn về tốc độ hợp lệ.
- Lấy thẻ ở xa bị từ chối.
- **Hai người chạm cùng một thẻ cùng lúc: đúng một người lấy được.**
- Người lấy được thẻ tải lại trang giữa lúc trả lời → câu hỏi được mở lại, trả lời được và được tính điểm; mã câu hỏi giả bị từ chối; dùng lại mã câu hỏi cũ bị từ chối.
- Tạm dừng: không lấy được thẻ, đồng hồ game đứng yên (lệch 0 ms); tiếp tục chạy bình thường.
- Sau khi kết thúc: không vào thêm được, không lấy thẻ được.
- **Điểm của từng người trên bảng xếp hạng bằng đúng tổng điểm máy chủ đã báo cho người đó** sau mỗi câu.
- Máy chủ chấm khớp với đáp án mà bot biết là đúng/sai.
- Khoảng 2.400 lượt chạm thẻ trong 60 giây, khoảng 61–64% trả lời đúng.
- Danh sách 3 hồ sơ khó nhất được tạo.
- CSV: đủ 100 dòng, đúng tiếng Việt; không có mã quản trò → HTTP 403.
- Độ trễ xác nhận chạm thẻ (cùng máy): p50 0 ms, p95 2 ms, tối đa 9 ms.
- **Tải máy chủ:** vòng lặp 100 ms mất khoảng 2 ms; CPU khoảng **4,7% một nhân** với 100 người chơi liên tục di chuyển.

## 3. Khởi động lại máy chủ giữa vòng chơi

Tạo phòng → 1 người chơi → bắt đầu → chơi vài giây → `kill -9` máy chủ → chạy lại.
Kết quả: phòng được khôi phục ở trạng thái **đang chơi, tạm dừng**, giữ thời gian đã chơi; thẻ được tạo lại; quản trò và người chơi kết nối lại được; bấm *Tiếp tục* chạy tiếp bình thường.

## 4. Giao diện (Chrome điều khiển tự động, có 28 người chơi giả trong phòng)

Màn hình quản trò 1600×900, một laptop người chơi 1366×768 điều khiển bằng phím `W A S D`, một điện thoại 390×844 điều khiển bằng kéo joystick. Đã chụp và xem lại: phòng chờ (máy chiếu và người chơi), đếm ngược, đang chơi, câu hỏi, kết quả đúng/sai, bục vinh danh, màn kết quả của người chơi, màn xem lại hồ sơ khó.

- Laptop đuổi và chạm được thẻ bằng bàn phím; điện thoại đuổi và chạm được thẻ bằng joystick; trả lời bằng phím `1` và bằng chạm đều được chấm.
- Không có lỗi JavaScript.
- Đã sửa sau khi xem ảnh: thông báo "Chính xác" bị lệch khỏi màn hình điện thoại; điện thoại dọc có dải trống trên/dưới bản đồ (đã phóng to cho vừa chiều cao, có bản đồ nhỏ ở góc); phần luật chơi bị che ở phòng chờ trên máy chiếu; chưa hiện đáp án đúng khi trả lời sai; con dấu "Chính xác" đè chữ ở màn xem lại.

## 5. Chưa kiểm thử được (cần nhóm tự chạy thử)

- **Điện thoại thật iOS (Safari) và Android**: cảm giác joystick, hiệu năng vẽ canvas trên máy cấu hình thấp, khóa xoay màn hình. Mới thử Chrome giả lập kích thước điện thoại.
- **Bản deploy trên Render và mạng thật** (Wi-Fi trường, 4G). Trên mạng thật sẽ có độ trễ 50–200 ms; máy chủ đã có dung sai khoảng cách khi kiểm tra chạm thẻ, nhưng cần thử thực tế.
- CPU thực tế của gói Free trên Render với 60–100 người.
- Máy chiếu thật.

Đề xuất: deploy xong, chơi thử một vòng đầy đủ với 5–10 thiết bị thật (cả iPhone, Android, laptop) cộng thêm 30–40 người chơi giả bằng `scripts/bots.ts`, trong đó thử tải lại trang và tắt/bật mạng giữa chừng.
