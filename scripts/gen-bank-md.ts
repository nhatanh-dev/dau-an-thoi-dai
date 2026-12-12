// Generates the human-readable question bank (for content review) from server/questions.ts
import { writeFileSync } from 'node:fs';
import { QUESTIONS, REMOVED } from '../server/questions.js';
import { RULES, TIER_OF, TIER_POINTS } from '../shared/types.js';
import { HAZARD } from '../shared/arena.js';

const L = 'ABCD';
const typeName = { mc: 'Trắc nghiệm 4 đáp án', stamp: 'Đóng dấu (Phát huy dân chủ XHCN / Hoàn thiện Nhà nước pháp quyền / Cả hai nhóm)', stance: 'Giữ vững / Điều chỉnh / Từ bỏ' };
const tierName = { 1: 'Thẻ XANH — Nhận biết', 2: 'Thẻ VÀNG — Thông hiểu', 3: 'Thẻ ĐỎ — Vận dụng' } as const;
const basisName = {
  direct: 'Dữ kiện trực tiếp trong giáo trình',
  synthesis: 'Câu tổng hợp / suy luận từ dữ kiện giáo trình',
  cq: 'Dựa trên Gợi ý CQ của giảng viên (kèm trang giáo trình liên quan)',
};
const sec = (ms: number) => ms / 1000;

const out: string[] = [];
const P = (s = '') => out.push(s);
P('# Dấu Ấn Thời Đại — Ngân hàng câu hỏi MLN131');
P();
P('Game ôn tập MLN131 (Chủ nghĩa xã hội khoa học) — chủ đề: *Dân chủ xã hội chủ nghĩa và Nhà nước pháp quyền xã hội chủ nghĩa ở Việt Nam* (Chương 4, mục III).');
P();
P('Nguồn: Bộ GD&ĐT, *Giáo trình Chủ nghĩa xã hội khoa học* (dành cho bậc đại học hệ không chuyên lý luận chính trị), NXB Chính trị quốc gia Sự thật, Hà Nội, 2021. Số trang là **số trang in**; toàn bộ câu hỏi lấy từ tr. 149–163. Câu hỏi chỉ dùng dữ kiện có trong giáo trình.');
P();
const count = (t: number) => QUESTIONS.filter((q) => TIER_OF[q.level] === t).length;
const bcount = (b: string) => QUESTIONS.filter((q) => q.basis === b).length;
P(`**Tổng:** ${QUESTIONS.length} câu — xanh ${count(1)}, vàng ${count(2)}, đỏ ${count(3)}. Căn cứ đáp án: ${bcount('direct')} câu dữ kiện trực tiếp, ${bcount('synthesis')} câu tổng hợp/suy luận, ${bcount('cq')} câu dựa trên Gợi ý CQ.`);
P();

P('## 1. Luật tính điểm và cơ chế làm lại (bản cuối)');
P();
P(`- Chạm thẻ màu nào thì máy chủ rút một câu **cùng độ khó** mà người đó **chưa gặp**. Màu thẻ: xanh ${TIER_POINTS[1]} điểm, vàng ${TIER_POINTS[2]} điểm, đỏ ${TIER_POINTS[3]} điểm.`);
P('- Nếu đã gặp hết câu cùng màu, máy chủ rút câu chưa gặp ở màu khác và tính điểm theo màu của câu đó (hiển thị rõ trong khung câu hỏi).');
P(`- Thời gian trả lời: xanh ${sec(RULES.questionMsByTier[1])} giây, vàng ${sec(RULES.questionMsByTier[2])} giây, đỏ ${sec(RULES.questionMsByTier[3])} giây. Thẻ đỏ hiếm hơn và di chuyển nhanh hơn.`);
P(`- Trả lời đúng: cộng đủ điểm của màu thẻ, không có thưởng tốc độ. Sai hoặc hết giờ: 0 điểm, đứng im ${sec(RULES.stunMs)} giây, được xem đáp án đúng, lý do sai và nhãn nội dung.`);
P('- **Thứ tự rút câu:** câu chưa gặp cùng màu thẻ → câu chưa gặp ở màu khác → câu làm lại (không tính điểm).');
P('- **Làm lại (ôn tập):** câu đã sai chỉ quay lại khi người chơi đã gặp hết toàn bộ câu chưa làm (mọi màu), và chỉ **một lần**. Lượt làm lại **không cộng điểm, không tính vào số câu đúng, không ảnh hưởng xếp hạng** và không tính vào thống kê "hồ sơ khó nhất" của cả lớp; người chơi chỉ được ghi nhận "đã sửa sai". Câu đã trả lời đúng không bao giờ lặp lại.');
P(`- Nghỉ một nhịp: không lấy được thẻ trong ${sec(RULES.startGraceMs)} giây đầu trận và ${sec(RULES.graceAfterAnswerMs)} giây sau khi xong mỗi câu (sau câu sai tính từ lúc hết đứng im).`);
P('- Xếp hạng: tổng điểm → số câu đúng (lượt đầu) → ai đạt mức điểm đó sớm hơn. Nếu vẫn bằng nhau: đồng hạng.');
P('- Toàn bộ điểm số do máy chủ tính; client chỉ gửi lựa chọn. Đáp án đúng, giải thích, lý do sai, **nhãn nội dung** (trường `milestone`) và nguồn chỉ được gửi xuống **sau khi** người chơi trả lời (nhãn như "Phát huy dân chủ", "Hoàn thiện NNPQ" có thể gợi ý đáp án nên không hiển thị trước).');
P(`- Vật thể trên bản đồ (không ảnh hưởng trực tiếp tới điểm): tham nhũng làm chậm ${sec(HAZARD.slowMs)} giây, vũng thiếu minh bạch che thẻ ${sec(HAZARD.blindMs)} giây, cải cách hành chính tăng tốc ${sec(HAZARD.boostMs)} giây.`);
P();

P('## 2. Yêu cầu kiểm tra (dành cho người đối chiếu giáo trình)');
P();
P(`Với từng câu, trả lời theo mẫu \`Mã câu — OK\` hoặc \`Mã câu — SỬA: <nội dung, kèm trang>\`. Đây là bản đầu tiên của bộ câu hỏi MLN131, nên cần đối chiếu toàn bộ ${QUESTIONS.length} câu với giáo trình tr. 149–163.`);
P();

const render = (q: (typeof QUESTIONS)[number]) => {
  P(`### [${q.id}] ${q.prompt}`);
  P();
  P(`*${typeName[q.type]} · ${tierName[TIER_OF[q.level]]} · Căn cứ: ${basisName[q.basis]} · Nhãn (chỉ hiện sau khi trả lời): ${q.milestone}*`);
  P();
  if (q.card) {
    P(`> **Thẻ:** ${q.card}`);
    P();
  }
  q.options.forEach((o, i) => {
    const tag = q.type === 'mc' ? `${L[i]}. ` : '';
    if (i === q.correct) P(`- ✅ **${tag}${o.text}**`);
    else P(`- ${tag}${o.text} — *Vì sao sai:* ${o.why ?? '(chưa có)'}`);
  });
  P();
  P(`**Giải thích:** ${q.explanation}`);
  P();
  P(`**Nguồn:** ${q.source}`);
  if (q.verify) {
    P();
    P(`**⚠ Cần xác nhận:** ${q.verify}`);
  }
  P();
};

P('## 3. Ngân hàng câu hỏi');
P();
for (const t of [1, 2, 3] as const) {
  P(`### ${tierName[t]} (${TIER_POINTS[t]} điểm · ${sec(RULES.questionMsByTier[t])} giây) — ${count(t)} câu`);
  P();
  QUESTIONS.filter((q) => TIER_OF[q.level] === t).forEach(render);
}

P('## 4. Changelog');
P();
P('| Mã | Thay đổi |');
P('|---|---|');
for (const q of QUESTIONS) if (q.change) P(`| ${q.id} | ${q.change} |`);
for (const r of REMOVED) P(`| ${r.id} | **Đã bỏ** — ${r.reason} |`);
P();
P('Bản đầu tiên của bộ câu hỏi MLN131 — chưa có thay đổi.');
P();

const file = process.argv[2] ?? 'Ngan hang cau hoi - MLN131.md';
writeFileSync(file, out.join('\n'));
console.log('wrote', file);
