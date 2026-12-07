/* ============================================================
   التقرير النهائي (PowerPoint) — هاكثون السيرة النبوية
   على نهج تقرير «ابتكار إنفاذ»: شرائح بيضاء، شعار في الأعلى، بطاقات أرقام،
   شرائح لكل مسار، الفائزون مع رمز QR، الاستبيانات، الدروس المستفادة، ومعارض الصور.
   كل الأرقام من قاعدة البيانات لحظة التوليد.
   الاستخدام: SeeraReport.build(sb, { onStep: txt => ... })
   ============================================================ */
(function(){
  const NAVY = "28323C", NAVY_D = "1B232B", GOLD = "D9A400", GOLD_D = "B8860B", GOLD_L = "F7C30D",
        TEAL = "1F8A87", INK = "3A4450", GRAY = "6B7480", LINE = "E6E1D3", CARD = "F8F6F0", WHITE = "FFFFFF",
        FONT = "IBM Plex Sans Arabic", W = 13.333, H = 7.5;
  const CHAIR = "كرسي الشيخ عبدالله بن صالح الراشد الحميد لخدمة السيرة والرسول صلى الله عليه وسلم";
  const GAL_CATS = ["الإعلان والتعريف","استقبال المشاركين","الافتتاح","ورش التدريب","جلسات الإرشاد","عمل الفرق وتطوير المشاريع","المرشد الذكي","التحكيم","الحفل الختامي","التكريم","صور جماعية"];
  const PLACE = ["", "المركز الأول", "المركز الثاني", "المركز الثالث", "المركز الرابع", "المركز الخامس"];

  const num = v => v == null || isNaN(v) ? "—" : Number(v).toLocaleString("en-US");
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const sum = o => Object.values(o || {}).reduce((a, b) => a + (+b || 0), 0);
  const cut = (t, n) => { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  const dAr = d => d ? new Date(d).toLocaleDateString("ar-SA-u-nu-latn-ca-gregory", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh" }) : "—";
  const tAr = d => d ? new Date(d).toLocaleTimeString("ar-SA-u-nu-latn", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }) : "";
  // تضمين اتجاه RTL داخل النص نفسه حتى تُعرض علامات الترقيم صحيحة في كل العارضات (Keynote، iOS، Google Slides)
  const RLE = "\u202B", PDF_ = "\u202C";
  const rtl = t => typeof t === "string" ? (/[\u0600-\u06FF]/.test(t) ? t.split("\n").map(l => RLE + l + PDF_).join("\n") : t)
    : Array.isArray(t) ? t.map(x => typeof x === "string" ? rtl(x) : Object.assign({}, x, { text: rtl(x.text) })) : t;
  const descSize = t => { const n = String(t || "").length; return n <= 420 ? 12.5 : n <= 700 ? 11 : n <= 1000 ? 10 : 9; };
  const firstUrl = v => (String(v || "").match(/https?:\/\/[^\s,،]+/i) || [null])[0];
  const sortE = o => Object.entries(o).sort((a, b) => b[1] - a[1]);

  function productType(f){
    const t = `${f?.digital_format || ""} ${f?.project_type || ""}`;
    if(/لعب/.test(t)) return "لعبة تفاعلية";
    if(/جهاز/.test(t)) return "جهاز أو حل مادي";
    if(/تطبيق/.test(t) && !/منص|موقع/.test(t)) return "تطبيق جوال";
    if(/بودكاست|فيديو|مرئي|صوتي|إعلامي|اعلامي/.test(t)) return "محتوى مرئي أو صوتي";
    if(/منص|موقع|ويب/.test(t)) return "موقع أو منصة ويب";
    if(/تطبيق/.test(t)) return "تطبيق جوال";
    return "غير محدد";
  }
  const normOrg = o => { const t = String(o || "").trim(); if(!t) return ""; if(/جامع[ةه]\s*القصيم/.test(t)) return "جامعة القصيم";
    if(/^(طالب )?(حكومي \/ )?ثانو(ي|ية|يه)$/.test(t)) return "مدرسة ثانوية (دون تحديد الاسم)"; return t.replace(/\s+/g, " "); };
  const orgType = o => /جامع/.test(o) ? "جامعة" : /ثانو|مدرس|مدارس|مجمع|متوسط|تعليم|موهوب/.test(o) ? "تعليم عام" : "أخرى";

  async function toData(url){
    try{ const r = await fetch(url); if(!r.ok) return null; const b = await r.blob();
      return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }); }catch{ return null; }
  }
  function qr(url){
    try{ if(typeof qrcode === "undefined" || !url) return null; let u = String(url); try{ u = encodeURI(decodeURI(u)); }catch{ u = encodeURI(u); }
      const q = qrcode(0, "M"); q.addData(u); q.make(); return q.createDataURL(6, 2); }catch{ return null; }
  }

  // وصف المسارين من الموقع الرسمي (التحدي والمطلوب)
  const TRACK_INFO = {
    RHL: { challenge: "كيف نحاكي محطة من محطات السيرة النبوية في تجربة رقمية تفاعلية تنقل المتلقي من القراءة إلى المعايشة، وتبرز القيم التربوية المستفادة؟",
      req: ["قصة واضحة لمحطة من السيرة (كالهجرة أو بناء المجتمع في المدينة أو عام الوفود)", "آلية تفاعل: لعبة تعليمية أو موقع محاكاة أو تجربة واقع افتراضي", "إبراز الأثر التربوي والقيم المستفادة", "نموذج أولي قابل للعرض", "الاعتماد على مصادر موثوقة في السيرة"] },
    BSM: { challenge: "كيف نقدّم قيمة نبوية واحدة أو موقفًا من السيرة في محتوى رقمي قصير عالي الجودة يصل إلى جمهور اليوم بلغته وأدواته؟",
      req: ["محتوى رقمي قصير عالي الجودة يركّز على قيمة واحدة", "فيديو مؤثر، أو بودكاست قصصي لا يتجاوز 5 دقائق", "أو إنفوجرافيك تفاعلي، أو لعبة مصغّرة", "سلامة المحتوى ووضوح الرسالة", "قابلية النشر والوصول للجمهور المستهدف"] }
  };

  async function build(sb, opts = {}){
    const step = opts.onStep || (() => {});
    if(typeof PptxGenJS === "undefined") throw new Error("مكتبة PowerPoint غير محمّلة");
    step("جارٍ تجميع البيانات…");
    const [rep, ext, img, st, notif] = await Promise.all([
      sb.rpc("get_final_report"), sb.rpc("get_report_extras"), sb.rpc("get_report_project_images"),
      sb.from("platform_settings").select("key,value").in("key", ["report_gallery", "ai_advisor_daily_limit", "rankings_published"]),
      sb.from("notifications").select("id", { count: "exact", head: true })
    ]);
    if(rep.error) throw rep.error;
    const R = rep.data || {}, X = ext.data || {}, IMGS = img.data || {};
    const S = Object.fromEntries((st.data || []).map(r => [r.key, r.value]));
    let GAL = []; try{ GAL = JSON.parse(S.report_gallery || "[]"); }catch{}
    const P = R.projects || [], tracks = R.tracks || [], ai = R.ai || {};
    const store = (sb.supabaseUrl || (window.SEERA_CONFIG || {}).SUPABASE_URL || "") + "/storage/v1/object/public/";
    const winners = P.filter(p => p.approved && p.rank && p.rank <= 5);
    const surveyQ = (R.survey?.questions || []);
    const qAvg = re => surveyQ.find(q => re.test(q.label))?.avg;

    step("جارٍ تجهيز الهوية…");
    const [B_COVER, B_CLOSE, B_WM, B_WMW, B_CHAIR, B_QU] = await Promise.all(
      ["brand/cover.jpg", "brand/closing.jpg", "brand/wm-dark.png", "brand/wm-white.png", "brand/chair-dark.png", "qassim-logo.png"].map(toData));

    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_WIDE"; pptx.rtlMode = true;
    pptx.title = "التقرير النهائي — هاكثون السيرة النبوية"; pptx.author = "منصة هاكثون السيرة النبوية"; pptx.company = "جامعة القصيم";
    pptx.defineSlideMaster({ title: "PAGE", background: { color: WHITE }, objects: [
      ...(B_WM ? [{ image: { data: B_WM, x: (W - 1.25) / 2, y: 0.2, w: 1.25, h: 0.5 } }] : []),
      { line: { x: 0.85, y: 0.47, w: W / 2 - 1.6, h: 0, line: { color: LINE, width: 1 } } },
      { line: { x: W / 2 + 0.75, y: 0.47, w: W / 2 - 1.6, h: 0, line: { color: LINE, width: 1 } } }
    ], slideNumber: { x: 0.45, y: 7.05, w: 0.5, h: 0.3, fontFace: FONT, fontSize: 9, color: "A0A7AF" } });

    const T = (s, t, o) => s.addText(rtl(t), Object.assign({ fontFace: FONT, isTextBox: true, margin: 0, rtlMode: true, align: "right", color: INK }, o));
    const page = (eyebrow, title) => {
      const s = pptx.addSlide({ masterName: "PAGE" });
      if(eyebrow) T(s, eyebrow, { x: 0.6, y: 0.95, w: W - 1.2, h: 0.3, fontSize: 11, bold: true, color: GOLD_D });
      T(s, title, { x: 0.6, y: eyebrow ? 1.25 : 1.05, w: W - 1.2, h: 0.6, fontSize: 25, bold: true, color: NAVY });
      return s;
    };
    const kpi = (s, x, y, w, h, value, label, accent) => {
      s.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.09, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, String(value), { x, y: y + h * 0.14, w, h: h * 0.45, fontSize: h > 1.2 ? 30 : 24, bold: true, color: accent || NAVY, align: "center" });
      T(s, label, { x: x + 0.1, y: y + h * 0.6, w: w - 0.2, h: h * 0.32, fontSize: 10.5, color: GRAY, align: "center", valign: "top" });
    };
    const grid = (s, items, y0, cols, cardH) => {
      const gap = 0.22, m = 0.6, cw = (W - m * 2 - gap * (cols - 1)) / cols;
      items.forEach((it, i) => { const r = Math.floor(i / cols), c = i % cols; kpi(s, W - m - (c + 1) * cw - c * gap, y0 + r * (cardH + gap), cw, cardH, it[0], it[1], it[2]); });
    };
    const card = (s, x, y, w, h, title, body, accent) => {
      s.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, title, { x: x + 0.2, y: y + 0.15, w: w - 0.4, h: 0.38, fontSize: 13, bold: true, color: accent || GOLD_D });
      if(body) T(s, body, { x: x + 0.2, y: y + 0.55, w: w - 0.4, h: h - 0.7, fontSize: 10.5, color: INK, valign: "top", lineSpacingMultiple: 1.2 });
    };
    const hbar = (s, x, y, w, label, val, max, txt, color, min) => {
      if(min){ val = Math.max(0, val - min); max = max - min; }
      T(s, label, { x: x + w * 0.42, y, w: w * 0.58, h: 0.32, fontSize: 10.5, color: NAVY, valign: "middle" });
      s.addShape(pptx.ShapeType.roundRect, { x: x + 0.55, y: y + 0.1, w: w * 0.42 - 0.65, h: 0.14, rectRadius: 0.07, fill: { color: "EEEAE0" }, line: { type: "none" } });
      const bw = Math.max(0.05, (w * 0.42 - 0.65) * Math.min(1, val / (max || 1)));
      s.addShape(pptx.ShapeType.roundRect, { x: x + 0.55 + (w * 0.42 - 0.65) - bw, y: y + 0.1, w: bw, h: 0.14, rectRadius: 0.07, fill: { color: color || TEAL }, line: { type: "none" } });
      T(s, txt != null ? String(txt) : String(val), { x, y, w: 0.5, h: 0.32, fontSize: 9.5, color: GRAY, align: "left", valign: "middle" });
    };
    const rtlRows = rows => rows.map(r => r.slice().reverse().map(c => typeof c === "string" ? rtl(c) : (c && typeof c === "object" ? Object.assign({}, c, { text: rtl(String(c.text)) }) : c)));
    const table = (s, head, rows, y, colW, fs) => {
      const hd = head.map((h, i) => ({ text: h, options: { bold: true, color: WHITE, fill: { color: NAVY }, align: i ? "center" : "right" } }));
      s.addTable(rtlRows([hd].concat(rows)), { x: 0.6, y, w: W - 1.2, colW: colW.slice().reverse(), fontFace: FONT, fontSize: fs || 10.5, color: INK, align: "right",
        border: { type: "solid", color: LINE, pt: 0.75 }, autoPage: false, rowH: 0.36 });
    };

    // ═══ 1 · الغلاف ═══
    step("جارٍ بناء الشرائح…");
    let s = pptx.addSlide();
    if(B_COVER) s.background = { data: B_COVER }; else s.background = { color: NAVY };
    s.addShape(pptx.ShapeType.rect, { x: 9.35, y: 4.45, w: 3.0, h: 0.05, fill: { color: GOLD }, line: { type: "none" } });
    T(s, "التقرير النهائي", { x: 5.3, y: 4.55, w: 7.05, h: 0.75, fontSize: 34, bold: true, color: WHITE });
    T(s, "هاكثون السيرة النبوية · 3 – 5 ديسمبر 2026م", { x: 5.3, y: 5.3, w: 7.05, h: 0.4, fontSize: 15, color: GOLD_L });
    T(s, dAr(R.generated_at), { x: 5.3, y: 5.75, w: 7.05, h: 0.3, fontSize: 11, color: "C9D1D9" });

    // ═══ 2 · نبذة وأهداف ═══
    s = page(null, "هاكثون السيرة النبوية");
    T(s, `هاكثون طلابي تنظّمه جامعة القصيم بالشراكة مع ${CHAIR}، يمكّن طلاب وطالبات المرحلتين الثانوية والجامعية في منطقة القصيم من إعادة تقديم السيرة النبوية بأدوات العصر، عبر مشاريع رقمية تفاعلية تجسّد القيم النبوية، في إطار مستهدفات رؤية المملكة 2030.`,
      { x: 0.6, y: 1.75, w: W - 1.2, h: 0.85, fontSize: 13, lineSpacingMultiple: 1.3 });
    T(s, "الأهداف", { x: 0.6, y: 2.75, w: W - 1.2, h: 0.35, fontSize: 13, bold: true, color: NAVY });
    [["اكتشاف المواهب", "اكتشاف المواهب الطلابية وتطويرها في المجالات المرتبطة بالسيرة."], ["غرس القيم", "غرس قيم السيرة وتعزيز الوعي برسالة النبي ﷺ في ضوء معطيات العصر."],
     ["الهوية", "تعزيز الانتماء للهوية الإسلامية بفهم السيرة نموذجًا إنسانيًا عالميًا."], ["السيرة والتقنية", "ربط السيرة النبوية بالتقنية والابتكار عبر مشاريع رقمية تطبيقية."],
     ["جيل واعٍ", "بناء جيل قادر على التعبير عن إرثه النبوي بلغة العصر وأدواته."], ["العمل الجماعي", "تحفيز التعاون والتنافس الإيجابي بين فرق متنوعة المهارات."]].forEach((c, i) => {
      const col = i % 3, row = Math.floor(i / 3), w = 3.95, x = W - 0.6 - (col + 1) * w - col * 0.22, y = 3.2 + row * 1.85;
      card(s, x, y, w, 1.65, c[0], c[1]);
    });

    // ═══ 3 · الهاكثون في أرقام ═══
    s = page(null, "الهاكثون في أرقام");
    grid(s, [[num(R.registered_accounts), "حسابًا مسجّلًا", TEAL], [num(R.participants), "مشاركًا فعليًا", TEAL], [num(R.teams), "فريقًا معتمدًا", TEAL],
      [num(R.teams_with_submission), "مشروعًا مقدّمًا", GOLD_D], [num(tracks.length), "مسارات", GOLD_D], [num(R.sessions_held), "جلسة إرشاد", GOLD_D]], 2.0, 3, 2.1);

    // ═══ 4 · الخط الزمني ═══
    s = page(null, "الخط الزمني");
    const days = R.program_days || [], sess = R.sessions || [];
    const ment = days.find(d => d.phase === "mentorship"), jd = days.find(d => d.phase === "judging");
    const TL = [["التسجيل", "حتى 21 نوفمبر 2026م"], ["الفرز والتأهيل", "اعتماد الفرق والمسارات"], ["اللقاء الافتتاحي", sess[0] ? dAr(sess[0].date) : "3 ديسمبر"],
      ["تطوير المشاريع", sess[1] ? dAr(sess[1].date) : "4 ديسمبر"], ["الإرشاد", ment ? dAr(ment.starts) : "4 ديسمبر"], ["التحكيم النهائي", jd ? dAr(jd.starts) : "5 ديسمبر"], ["الحفل والتكريم", "5 ديسمبر 2026م"]];
    TL.forEach((t, i) => {
      const w = 1.62, gap = 0.12, x = W - 0.6 - (i + 1) * w - i * gap, y = 2.4;
      s.addShape(pptx.ShapeType.roundRect, { x, y, w, h: 2.6, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, String(i + 1).padStart(2, "0"), { x, y: y + 0.25, w, h: 0.5, fontSize: 22, bold: true, color: "C9C2AE", align: "center" });
      T(s, t[0], { x: x + 0.08, y: y + 0.95, w: w - 0.16, h: 0.6, fontSize: 13, bold: true, color: NAVY, align: "center", valign: "top" });
      T(s, t[1], { x: x + 0.08, y: y + 1.6, w: w - 0.16, h: 0.8, fontSize: 9.5, color: GRAY, align: "center", valign: "top" });
    });

    // ═══ 5 · تفاصيل البرنامج ═══
    s = page(null, "تفاصيل البرنامج");
    [["فترة التسجيل", "حتى 21 نوفمبر 2026م"], ["فترة الهاكثون", "3 – 5 ديسمبر 2026م · ثلاثة أيام"], ["التحكيم النهائي", jd ? `${dAr(jd.starts)} · ${tAr(jd.starts)} – ${tAr(jd.ends)}` : "5 ديسمبر 2026م"]].forEach((c, i) => {
      const w = 3.95, x = W - 0.6 - (i + 1) * w - i * 0.22;
      s.addShape(pptx.ShapeType.roundRect, { x, y: 1.95, w, h: 1.15, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, c[0], { x, y: 2.08, w, h: 0.35, fontSize: 12.5, bold: true, color: GOLD_D, align: "center" });
      T(s, c[1], { x, y: 2.5, w, h: 0.45, fontSize: 12.5, bold: true, color: NAVY, align: "center" });
    });
    s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 3.35, w: W - 1.2, h: 0.55, rectRadius: 0.08, fill: { color: WHITE }, line: { color: GOLD, width: 1.25 } });
    T(s, "جامعة القصيم — منطقة القصيم", { x: 0.6, y: 3.35, w: W - 1.2, h: 0.55, fontSize: 12.5, color: NAVY, align: "center", valign: "middle" });
    T(s, "الفئات المستهدفة وشروط المشاركة", { x: 0.6, y: 4.15, w: W - 1.2, h: 0.35, fontSize: 13, bold: true, color: NAVY });
    ["طلاب وطالبات المرحلة الثانوية", "طلاب وطالبات المرحلة الجامعية", "فرق من 2 إلى 5 أعضاء", "عضو جامعي واحد على الأقل", "مشروع واحد لكل فريق"].forEach((t, i) => {
      const w = 2.3, x = W - 0.6 - (i + 1) * w - i * 0.22;
      s.addShape(pptx.ShapeType.roundRect, { x, y: 4.65, w, h: 0.85, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, t, { x: x + 0.1, y: 4.65, w: w - 0.2, h: 0.85, fontSize: 11, color: NAVY, align: "center", valign: "middle" });
    });

    // ═══ 6 · مميزات المشاركة ═══
    s = page(null, "مميزات المشاركة");
    [["برامج تدريبية", "لقاء افتتاحي ومحتوى تدريبي حول المسارات والمتطلبات ومعايير التحكيم."], ["إرشاد متخصص", `${num(R.mentors)} مرشدًا في السيرة والتاريخ والتقنية وريادة الأعمال.`],
     ["المرشد الذكي", "مساعد ذكي على مدار الساعة يجيب ويقيّم الأفكار على معايير التحكيم."], ["نموذج أولي", "تحويل الفكرة إلى نموذج أولي رقمي قابل للعرض والتجربة."],
     ["عرض وتحكيم", `عرض المشروع أمام ${num(R.judges)} محكّمًا في تحكيم فردي متناوب.`], ["جوائز وشهادات", "جوائز تشجيعية، وشهادات موثّقة برمز تحقق، وربط بالبرامج الوطنية."]].forEach((c, i) => {
      const col = i % 3, row = Math.floor(i / 3), w = 3.95, x = W - 0.6 - (col + 1) * w - col * 0.22, y = 2.05 + row * 2.2;
      card(s, x, y, w, 1.95, c[0], c[1]);
    });

    // ═══ 7 · البرنامج اليومي ═══
    s = page(null, "البرنامج اليومي");
    const dayCols = [
      ["اليوم الأول", sess[0] ? dAr(sess[0].date) : "3 ديسمبر", [`${tAr(sess[0]?.date)} — اللقاء الافتتاحي`, "التعريف بالمسارات والمتطلبات", "معايير التحكيم وآلية التسليم", `الحضور: ${num(sess[0]?.attended)} مشاركًا`]],
      ["اليوم الثاني", sess[1] ? dAr(sess[1].date) : "4 ديسمبر", [`${tAr(sess[1]?.date)} — انطلاق العمل الحضوري`, ment ? `${tAr(ment.starts)} – ${tAr(ment.ends)} — جلسات الإرشاد` : "جلسات الإرشاد", "تطوير النماذج الأولية والعروض", "المرشد الذكي متاح طوال الوقت", `الحضور: ${num(sess[1]?.attended)} مشاركًا`]],
      ["اليوم الثالث", sess[2] ? dAr(sess[2].date) : "5 ديسمبر", [jd ? `${tAr(jd.starts)} – ${tAr(jd.ends)} — التحكيم النهائي` : "التحكيم النهائي", "اعتماد النتائج", "الحفل الختامي وإعلان الفائزين", "استبيان التقييم وإصدار الشهادات", `الحضور: ${num(sess[2]?.attended)} مشاركًا`]]];
    dayCols.forEach((d, i) => {
      const w = 3.95, x = W - 0.6 - (i + 1) * w - i * 0.22, y = 1.95;
      s.addShape(pptx.ShapeType.roundRect, { x, y, w, h: 4.9, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, d[0], { x, y: y + 0.2, w, h: 0.4, fontSize: 15, bold: true, color: GOLD_D, align: "center" });
      T(s, d[1], { x, y: y + 0.6, w, h: 0.3, fontSize: 10.5, color: GRAY, align: "center" });
      T(s, d[2].map(t => ({ text: t, options: { bullet: { code: "25AA" }, breakLine: true } })), { x: x + 0.25, y: y + 1.1, w: w - 0.5, h: 3.6, fontSize: 11, color: NAVY, valign: "top", lineSpacingMultiple: 1.6 });
    });

    // ═══ 8 · رحلة الهاكثون ═══
    s = page(null, "رحلة هاكثون السيرة النبوية");
    [["التسجيل", `${num(R.teams)} فريقًا`], ["التحضير", "لقاء افتتاحي وتدريب"], ["الإرشاد", `${num(R.sessions_held)} جلسة + المرشد الذكي`], ["التقديم", `${num(R.teams_with_submission)} مشروعًا`], ["التحكيم", "إعلان النتائج والتكريم"]].forEach((t, i) => {
      const w = 2.3, x = W - 0.6 - (i + 1) * w - i * 0.22, y = 2.5;
      s.addShape(pptx.ShapeType.roundRect, { x, y, w, h: 2.4, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, String(i + 1).padStart(2, "0"), { x, y: y + 0.25, w, h: 0.55, fontSize: 24, bold: true, color: "C9C2AE", align: "center" });
      T(s, t[0], { x, y: y + 1.0, w, h: 0.45, fontSize: 15, bold: true, color: NAVY, align: "center" });
      T(s, t[1], { x: x + 0.1, y: y + 1.5, w: w - 0.2, h: 0.7, fontSize: 10, color: GRAY, align: "center", valign: "top" });
    });

    // ═══ 9 · لكل مسار: التحدي، الأرقام، المخرجات ═══
    for(const t of tracks){
      const info = TRACK_INFO[t.code] || { challenge: t.desc, req: [] };
      const tp = P.filter(p => p.track === t.name), scored = tp.filter(p => p.score != null);
      const mentoredT = tp.filter(p => p.mentoring > 0).length;
      s = page(null, `مسار ${t.name}`);
      T(s, t.desc || "", { x: 0.6, y: 1.75, w: W - 1.2, h: 0.5, fontSize: 12.5, color: GRAY });
      s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 2.35, w: W - 1.2, h: 1.0, rectRadius: 0.08, fill: { color: "FFF8E1" }, line: { color: "F3E2A9", width: 1 } });
      T(s, "التحدي", { x: 0.85, y: 2.45, w: W - 1.7, h: 0.3, fontSize: 12, bold: true, color: GOLD_D });
      T(s, info.challenge, { x: 0.85, y: 2.78, w: W - 1.7, h: 0.5, fontSize: 12.5, bold: true, color: NAVY });
      T(s, "المطلوب من المشاركين", { x: 0.6, y: 3.55, w: W - 1.2, h: 0.35, fontSize: 13, bold: true, color: NAVY });
      info.req.forEach((r, i) => {
        const col = i % 2, row = Math.floor(i / 2), w = 5.95, x = col === 0 ? W - 0.6 - w : 0.6, y = 4.0 + row * 0.75;
        T(s, `${i + 1}`, { x: x + w - 0.35, y, w: 0.3, h: 0.6, fontSize: 13, bold: true, color: GOLD_D, valign: "top" });
        T(s, r, { x, y, w: w - 0.45, h: 0.65, fontSize: 11.5, color: INK, valign: "top" });
      });

      s = page(null, `مسار ${t.name}`);
      T(s, "المسار في أرقام", { x: 0.6, y: 1.75, w: W - 1.2, h: 0.35, fontSize: 12.5, color: GRAY });
      grid(s, [[num(tp.length), "مشروعًا", NAVY], [num(t.participants), "مشاركًا", NAVY], [num(mentoredT), "فريقًا استفاد من الإرشاد", NAVY],
        [scored.length ? (scored.reduce((a, p) => a + p.score, 0) / scored.length).toFixed(1) : "—", "متوسط النتيجة (من 100)", GOLD_D]], 2.25, 4, 1.65);
      T(s, "تغطية الإرشاد", { x: 0.6, y: 4.3, w: W - 1.2, h: 0.35, fontSize: 12, bold: true, color: NAVY });
      s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 4.75, w: W - 1.2, h: 0.28, rectRadius: 0.14, fill: { color: "EEEAE0" }, line: { type: "none" } });
      const cov = pct(mentoredT, tp.length), cw = Math.max(0.1, (W - 1.2) * cov / 100);
      s.addShape(pptx.ShapeType.roundRect, { x: W - 0.6 - cw, y: 4.75, w: cw, h: 0.28, rectRadius: 0.14, fill: { color: TEAL }, line: { type: "none" } });
      T(s, `${cov}٪ من فرق المسار حضرت جلسة إرشاد`, { x: 0.6, y: 5.1, w: W - 1.2, h: 0.3, fontSize: 10.5, color: GRAY, align: "center" });
      const askedAI = tp.filter(p => p.ai_questions > 0).length;
      T(s, `${pct(askedAI, tp.length)}٪ من فرق المسار استخدمت المرشد الذكي · ${num(tp.filter(p => p.absent).length)} فرق لم تحضر التحكيم`, { x: 0.6, y: 5.55, w: W - 1.2, h: 0.3, fontSize: 10.5, color: GRAY, align: "center" });

      s = page(`مسار ${t.name}`, "الحلول المقدّمة والمخرجات");
      const types = {}; tp.forEach(p => { const k = productType(p.fields); types[k] = (types[k] || 0) + 1; });
      s.addShape(pptx.ShapeType.roundRect, { x: 6.75, y: 2.05, w: 5.98, h: 4.75, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, "أنواع الحلول المقدّمة", { x: 6.95, y: 2.2, w: 5.6, h: 0.35, fontSize: 13, bold: true, color: GOLD_D });
      const tmax = Math.max(1, ...Object.values(types));
      sortE(types).forEach(([k, n], i) => hbar(s, 6.95, 2.7 + i * 0.45, 5.6, k, n, tmax, n, GOLD));
      const top = tp.filter(p => p.score != null).sort((a, b) => b.score - a.score).slice(0, 6);
      T(s, `نماذج من المشاريع (${top.length ? "الأعلى تقييمًا" : "المقدّمة"})`, { x: 6.95, y: 5.0, w: 5.6, h: 0.3, fontSize: 11, bold: true, color: NAVY });
      T(s, (top.length ? top : tp.slice(0, 6)).map(p => cut(p.title, 38)).join("  ·  "), { x: 6.95, y: 5.35, w: 5.6, h: 1.3, fontSize: 10, color: INK, valign: "top", lineSpacingMultiple: 1.3 });
      s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 2.05, w: 5.98, h: 4.75, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, "المخرجات المتحققة", { x: 0.8, y: 2.2, w: 5.6, h: 0.35, fontSize: 13, bold: true, color: GOLD_D });
      const protos = tp.filter(p => firstUrl(p.fields?.prototype_link)).length;
      const decks = tp.filter(p => p.deck).length;
      [[`${num(tp.length)} مشروعًا`, "مقدّمًا ببيانات كاملة على المنصة"], [`${num(tp.filter(p => p.fields?.has_prototype === true || p.fields?.has_prototype === "true").length)} نموذجًا أوليًا`, "بحسب ما أفادت به الفرق"],
       [`${num(protos)} نموذجًا منشورًا`, "برابط قابل للتجربة"], [`${num(decks)} عرضًا تقديميًا`, "مرفوعًا على المنصة"], [`${num(tp.filter(p => String(p.fields?.content_sources || "").trim().length > 3).length)} مشروعًا`, "وثّق مصادره من كتب السيرة والحديث"]]
        .forEach((o, i) => { const y = 2.7 + i * 0.8; T(s, o[0], { x: 0.8, y, w: 5.6, h: 0.35, fontSize: 13, bold: true, color: NAVY }); T(s, o[1], { x: 0.8, y: y + 0.33, w: 5.6, h: 0.3, fontSize: 10, color: GRAY }); });
    }

    // ═══ البرنامج بالأرقام (موسّع) ═══
    s = page(null, "البرنامج بالأرقام");
    grid(s, [[num(R.teams_with_submission), "مشروعًا مقدّمًا"], [num(R.registered_accounts), "حسابًا مسجّلًا"], [num(R.teams), "فريقًا معتمدًا"], [num(R.participants), "مشاركًا فعليًا"],
      [num(tracks.length), "مسارات", TEAL], [num(R.judges), "محكّمًا", TEAL], [num(R.sessions_held), "جلسة إرشاد", TEAL], [num(R.mentors), "مرشدًا", TEAL]], 2.0, 4, 2.05);

    // ═══ عملية التحكيم والتقييم ═══
    s = page(null, "عملية التحكيم والتقييم");
    const sc = P.filter(p => p.score != null), avgAll = sc.length ? (sc.reduce((a, p) => a + p.score, 0) / sc.length).toFixed(1) : "—";
    const assigned = (X.committees || []).reduce((a, c) => a + (c.judges || 0) * (c.projects || 0), 0);
    grid(s, [[num(assigned), "إسنادًا للتحكيم"], [num(R.committees), "لجان تحكيم"], [num((R.criteria || []).length), "معايير موزونة"], [num(R.judges), "محكّمًا"],
      [`${pct(R.evaluations, assigned - (R.absent || 0) * 3)}٪`, "نسبة الإنجاز (للحاضرين)", TEAL], [num(R.evaluations), "تقييمًا مُرسلًا", GOLD_D], [avgAll, "متوسط النتائج (من 100)", GOLD_D], [num(R.projects_judged), "مشروعًا محكّمًا", TEAL]], 2.0, 4, 2.05);

    // ═══ جلسات الإرشاد المتخصص ═══
    s = page(null, "جلسات الإرشاد المتخصص");
    grid(s, [[num(R.mentors), "مرشدًا"], [num(R.mentor_slots), "موعدًا متاحًا"], [num(R.sessions_held), "جلسة منعقدة", TEAL], [num(R.mentoring_hours), "ساعة إرشادية", TEAL],
      [num(R.teams_mentored), "فريقًا استفاد"], [`${pct(R.teams_mentored, R.teams)}٪`, "تغطية الفرق", TEAL], [`${R.mentor_rating?.avg ?? "—"}/5`, "تقييم الفرق للمرشدين", GOLD_D], [`${R.mentor_rating?.fit ?? "—"}/5`, "ملاءمة التخصص", GOLD_D]], 2.0, 4, 2.05);

    // ═══ الحضور والمشاركة ═══
    s = page(null, "الحضور والمشاركة");
    const attTot = sess.reduce((a, x) => a + (x.attended || 0), 0), avgAtt = sess.length ? Math.round(attTot / sess.length) : 0;
    grid(s, [[`${pct(avgAtt, R.participants)}٪`, "متوسط نسبة الحضور", TEAL], [num(Math.max(0, ...sess.map(x => x.attended || 0))), "أعلى حضور في يوم"], [num(attTot), "سجل حضور"], [num(sess.length), "أيام مسجّل حضورها"]], 1.95, 4, 1.55);
    T(s, "نسبة الحضور في كل يوم", { x: 0.6, y: 3.85, w: W - 1.2, h: 0.35, fontSize: 12.5, bold: true, color: NAVY });
    sess.forEach((x, i) => hbar(s, 0.6, 4.35 + i * 0.55, W - 1.2, `${x.title} · ${dAr(x.date)}`, pct(x.attended, R.participants), 100, `${pct(x.attended, R.participants)}٪`, TEAL));

    // ═══ معايير التحكيم ═══
    s = page(null, "معايير التحكيم");
    table(s, ["المعيار", "الوزن", "متوسط الدرجة (من 5)"], (R.criteria || []).map(c => [cut(c.name, 95), { text: `${Math.round(c.weight)}٪`, options: { align: "center" } },
      { text: String(c.avg ?? "—"), options: { align: "center", bold: true, color: GOLD_D } }]), 2.0, [8.9, 1.4, 1.83], 11);

    // ═══ المرشد الذكي (شريحتان) ═══
    s = page("إضافة تقنية نوعية", "المرشد الذكي — Smart Mentor");
    T(s, "مساعد ذكي مدمج في منصة الهاكثون يعرف مسار الفريق ومشروعه ومعايير التحكيم، فيجيب في سياق الفريق، ويقيّم الأفكار على المعايير، ويتحقق من النصوص الشرعية عبر مواقع موثوقة كالدرر السنية — متاح على مدار الساعة.",
      { x: 0.6, y: 1.8, w: W - 1.2, h: 0.75, fontSize: 12.5, lineSpacingMultiple: 1.3 });
    grid(s, [[num(ai.questions), "سؤالًا", TEAL], [num(ai.users), "مستخدمًا", TEAL], [num(ai.teams), `فريقًا (${pct(ai.teams, R.teams)}٪)`, TEAL], [num(ai.evaluations), "تقييمًا للفكرة على المعايير", GOLD_D]], 2.7, 4, 1.45);
    const H24 = Array.from({ length: 24 }, (_, h) => (R.ai_hours || []).find(x => x.h === h)?.n || 0);
    s.addChart(pptx.ChartType.bar, [{ name: "الأسئلة", labels: H24.map((_, h) => String(h)), values: H24 }], { x: 6.75, y: 4.35, w: 5.98, h: 2.75, showLegend: false, chartColors: ["D9A400"],
      catAxisLabelFontSize: 8, valAxisLabelFontSize: 8, valGridLine: { color: "EEEEEE" }, showTitle: true, title: "الأسئلة حسب ساعة اليوم", titleFontFace: FONT, titleFontSize: 11 });
    const tps = (R.ai_topics || []).slice(0, 6), tpm = Math.max(1, ...tps.map(x => x.n));
    T(s, "موضوعات الأسئلة", { x: 0.6, y: 4.35, w: 5.98, h: 0.32, fontSize: 11.5, bold: true, color: NAVY });
    tps.forEach((x, i) => hbar(s, 0.6, 4.75 + i * 0.38, 5.98, x.k, x.n, tpm, x.n, NAVY));

    s = page("المرشد الذكي", "آلية العمل والأثر");
    ["يدخل المشارك من صفحة فريقه ← «المرشد الذكي»", "يسأل أو يختار سؤالًا مقترحًا أو يطلب تقييم الفكرة", "تُضاف بيانات الفريق والمشروع ومعايير التحكيم من المنصة",
     "يتحقق من النصوص عبر مواقع حديثية موثوقة", "تظهر الإجابة فورًا ويُصنَّف السؤال آليًا للتحليل"].forEach((t, i) => {
      const y = 2.0 + i * 0.68;
      s.addShape(pptx.ShapeType.roundRect, { x: 6.75, y, w: 5.98, h: 0.56, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, `${i + 1}  ·  ${t}`, { x: 6.95, y, w: 5.6, h: 0.56, fontSize: 11, color: NAVY, valign: "middle" });
    });
    T(s, "الأثر المثبت بالبيانات", { x: 0.6, y: 2.0, w: 5.98, h: 0.35, fontSize: 13, bold: true, color: GOLD_D });
    const night = (R.ai_hours || []).filter(x => x.h <= 5).reduce((a, x) => a + x.n, 0);
    T(s, [`استخدمه ${num(ai.teams)} فريقًا و${num(ai.users)} مشاركًا.`, `${num(ai.evaluations)} تقييمًا ذاتيًا للأفكار قبل التحكيم.`, `${num(night)} سؤالًا بعد منتصف الليل حين لا يتوفر إرشاد بشري.`,
      `أكثر الموضوعات: ${(R.ai_topics || []).slice(0, 3).map(x => x.k).join("، ")}.`].map(t => ({ text: t, options: { bullet: { code: "25AA" }, breakLine: true } })),
      { x: 0.6, y: 2.45, w: 5.98, h: 2.6, fontSize: 11.5, valign: "top", lineSpacingMultiple: 1.45 });
    T(s, "جزء من محادثات الساعات الأولى لم يُحفظ بسبب خلل تقني أُصلح في حينه؛ فالأرقام تمثل الحد الأدنى من الاستخدام.", { x: 0.6, y: 6.6, w: W - 1.2, h: 0.3, fontSize: 9, color: GRAY });

    // ═══ الفائزون: ملخص المراكز ثم شريحة تفصيلية لكل مركز (1–5) في كل مسار ═══
    step("جارٍ إعداد شرائح الفائزين…");
    if(winners.length){
      s = page(null, "المشاريع الفائزة");
      tracks.forEach((t, i) => {
        const x = i === 0 ? 6.75 : 0.6, w5 = winners.filter(p => p.track === t.name).sort((a, b) => a.rank - b.rank);
        T(s, `مسار ${t.name}`, { x, y: 1.85, w: 5.98, h: 0.35, fontSize: 13, bold: true, color: GOLD_D, align: "center" });
        w5.forEach((p, j) => {
          const y = 2.35 + j * 0.9, med = ["F7C30D", "C9CFD6", "C98A4E"][p.rank - 1] || "D8D2C2";
          s.addShape(pptx.ShapeType.roundRect, { x, y, w: 5.98, h: 0.78, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
          s.addShape(pptx.ShapeType.ellipse, { x: x + 5.3, y: y + 0.14, w: 0.5, h: 0.5, fill: { color: med }, line: { type: "none" } });
          T(s, String(p.rank), { x: x + 5.3, y: y + 0.14, w: 0.5, h: 0.5, fontSize: 14, bold: true, color: NAVY, align: "center", valign: "middle" });
          T(s, cut(p.title, 46), { x: x + 1.0, y: y + 0.07, w: 4.2, h: 0.38, fontSize: 12.5, bold: true, color: NAVY });
          T(s, `${PLACE[p.rank]} · ${p.code}`, { x: x + 1.0, y: y + 0.43, w: 4.2, h: 0.28, fontSize: 9.5, color: GRAY });
          T(s, String(p.score), { x: x + 0.1, y, w: 0.85, h: 0.78, fontSize: 14, bold: true, color: GOLD_D, align: "center", valign: "middle" });
        });
      });
    }

    const critName = Object.fromEntries((R.criteria || []).map(c => [c.id, c.name.split("(")[0].trim()]));
    const valF = v => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return !t || /^(لا يوجد|لا|-|—|null|undefined)$/i.test(t) ? "" : t; };
    const box = (s, x, y, w, h, fill, lc) => s.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: fill || CARD }, line: { color: lc || LINE, width: 1 } });
    for(const t of tracks){
      const w5 = winners.filter(p => p.track === t.name).sort((a, b) => a.rank - b.rank);
      for(const p of w5){
        const f = p.fields || {}, med = ["F7C30D", "C9CFD6", "C98A4E"][p.rank - 1] || "E4DECF";
        s = pptx.addSlide({ masterName: "PAGE" });
        T(s, `المشاريع الفائزة · مسار ${p.track}`, { x: 3.1, y: 0.95, w: W - 3.7, h: 0.3, fontSize: 11, bold: true, color: GOLD_D });
        // شارة المركز
        s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y: 1.05, w: 2.3, h: 0.55, rectRadius: 0.27, fill: { color: med }, line: { type: "none" } });
        T(s, PLACE[p.rank], { x: 0.6, y: 1.05, w: 2.3, h: 0.55, fontSize: 14, bold: true, color: NAVY, align: "center", valign: "middle" });
        T(s, p.title, { x: 3.1, y: 1.25, w: W - 3.7, h: 0.6, fontSize: 23, bold: true, color: NAVY, fit: "shrink" });
        // الفكرة + QR
        box(s, 0.6, 1.95, W - 1.2, 2.75);
        const proto = firstUrl(f.prototype_link), link = proto || p.deck || p.file, q = qr(link), tx = q ? 2.95 : 0.85;
        if(q){
          s.addImage({ data: q, x: 0.95, y: 2.1, w: 1.7, h: 1.7 });
          T(s, proto ? "النموذج الأولي" : "العرض التقديمي", { x: 0.75, y: 3.85, w: 2.1, h: 0.28, fontSize: 10.5, bold: true, color: NAVY, align: "center", hyperlink: { url: link } });
          T(s, "امسح الرمز للاطلاع", { x: 0.75, y: 4.13, w: 2.1, h: 0.25, fontSize: 8.5, color: GRAY, align: "center" });
        }
        T(s, `الفكرة · ${p.code}`, { x: tx, y: 2.08, w: W - 0.85 - tx, h: 0.3, fontSize: 11.5, bold: true, color: GOLD_D });
        const d = cut(p.desc || "—", 1300), n = d.length;
        T(s, d, { x: tx, y: 2.42, w: W - 0.85 - tx, h: 2.2, fontSize: n <= 350 ? 13 : n <= 650 ? 11.5 : n <= 950 ? 10.5 : 9.5, color: INK, valign: "top", lineSpacingMultiple: 1.22 });
        // بطاقات المشروع (يمين) + التقييم (يسار)
        const pt = productType(f) === "غير محدد" ? valF(f.project_type) : productType(f);
        const chips = [["القيمة النبوية", valF(f.prophetic_value)], ["محور السيرة", valF(f.seerah_focus)], ["الفئة المستهدفة", valF(f.target_audience)], ["نوع المنتج", pt], ["الأدوات والتقنيات", valF(f.tools)]].filter(c => c[1]).slice(0, 4);
        chips.forEach((c, i) => {
          const cw = 3.6, ch = 0.72, x = W - 0.6 - ((i % 2) + 1) * cw - (i % 2) * 0.15, y = 4.85 + Math.floor(i / 2) * (ch + 0.12);
          box(s, x, y, cw, ch);
          T(s, c[0], { x: x + 0.12, y: y + 0.06, w: cw - 0.24, h: 0.24, fontSize: 9, bold: true, color: GOLD_D });
          T(s, cut(c[1], 95), { x: x + 0.12, y: y + 0.3, w: cw - 0.24, h: 0.4, fontSize: c[1].length > 55 ? 8 : 9.5, color: NAVY, valign: "top", fit: "shrink" });
        });
        const ex = 0.6, ew = W - 1.2 - 2 * 3.6 - 0.15 - 0.2;
        box(s, ex, 4.85, ew, 1.56, "FFF8E1", "F3E2A9");
        T(s, String(p.score ?? "—"), { x: ex + ew - 1.55, y: 4.95, w: 1.4, h: 0.6, fontSize: 28, bold: true, color: GOLD_D, align: "center" });
        T(s, "النتيجة من 100", { x: ex + ew - 1.55, y: 5.55, w: 1.4, h: 0.25, fontSize: 8.5, color: GRAY, align: "center" });
        T(s, [`${num(p.judges)} محكّمين`, p.mentoring > 0 ? `${num(p.mentoring)} جلسات إرشاد` : "", p.ai_questions > 0 ? `${num(p.ai_questions)} سؤالًا للمرشد الذكي` : ""].filter(Boolean).join(" · "), { x: ex + ew - 1.65, y: 5.85, w: 1.6, h: 0.5, fontSize: 8, color: GRAY, align: "center", valign: "top" });
        const top = Object.entries(p.criteria || {}).filter(([k]) => critName[k]).sort((a, b) => b[1] - a[1]).slice(0, 3);
        T(s, "أقوى المعايير (من 5)", { x: ex + 0.15, y: 4.95, w: ew - 1.85, h: 0.26, fontSize: 9.5, bold: true, color: NAVY });
        top.forEach(([k, v], i) => {
          T(s, cut(critName[k], 40), { x: ex + 0.55, y: 5.27 + i * 0.36, w: ew - 2.4, h: 0.3, fontSize: 8.5, color: INK, valign: "middle", fit: "shrink" });
          T(s, Number(v).toFixed(1), { x: ex + 0.12, y: 5.27 + i * 0.36, w: 0.4, h: 0.3, fontSize: 9.5, bold: true, color: GOLD_D, align: "left", valign: "middle" });
        });
        // الفريق
        box(s, 0.6, 6.5, W - 1.2, 0.45, WHITE);
        const orgs = [...new Set((p.orgs || []).map(normOrg).filter(Boolean))].join("، ");
        T(s, `الفريق «${p.team}»: ${(p.members || []).join(" · ") || "—"}${orgs ? ` — ${orgs}` : ""}`, { x: 0.8, y: 6.5, w: W - 1.6, h: 0.45, fontSize: 10, color: NAVY, valign: "middle", fit: "shrink" });
      }
    }

    // ═══ متوسط الدرجات حسب المعيار ═══
    s = page("تحليل التقييم", "متوسط الدرجات حسب المعيار");
    const cr = (R.criteria || []).slice().sort((a, b) => (b.avg || 0) - (a.avg || 0));
    cr.forEach((c, i) => hbar(s, 0.6, 2.0 + i * 0.62, W - 1.2, cut(c.name, 70), c.avg || 0, 5, c.avg, TEAL, 3));
    T(s, "المحور يبدأ من 3 لإبراز الفروق بين المعايير؛ الدرجة القصوى 5.", { x: 0.6, y: 6.55, w: W - 1.2, h: 0.3, fontSize: 9.5, color: GRAY });

    // ═══ لجان التحكيم وتجانس التقييم ═══
    const coms = X.committees || [];
    if(coms.length){
      s = page("التحكيم", "أداء لجان التحكيم");
      table(s, ["اللجنة", "الأعضاء", "المشاريع", "المحكّمة", "متوسط النتيجة", "أدنى – أعلى", "الفارق بين المحكّمين"], coms.map(c => [
        { text: c.name, options: { bold: true, color: NAVY } }, cut((c.members || []).join("، "), 85), { text: String(c.projects), options: { align: "center" } }, { text: String(c.judged), options: { align: "center" } },
        { text: c.avg != null ? String(c.avg) : "—", options: { align: "center", bold: true } }, { text: c.min != null ? `${c.min} – ${c.max}` : "—", options: { align: "center" } },
        { text: c.spread != null ? String(c.spread) : "—", options: { align: "center" } }]), 1.95, [1.0, 5.0, 0.95, 0.95, 1.3, 1.35, 1.58], 9.5);
      T(s, "«الفارق بين المحكّمين»: متوسط الفرق بين أعلى وأدنى درجة أعطاها محكّمو اللجنة للمشروع نفسه (من 100).", { x: 0.6, y: 6.6, w: W - 1.2, h: 0.3, fontSize: 9.5, color: GRAY });

      s = page("التحكيم", "تجانس التقييم ومقارنة المسارين");
      const js = (X.judges || []).slice().sort((a, b) => b.dev - a.dev);
      s.addChart(pptx.ChartType.bar, [{ name: "الفرق عن متوسط الزملاء", labels: js.map((_, i) => `م${i + 1}`), values: js.map(j => j.dev) }], { x: 6.75, y: 1.95, w: 5.98, h: 4.3, showLegend: false,
        chartColors: ["D9A400"], catAxisLabelFontSize: 8, valAxisLabelFontSize: 8, valGridLine: { color: "EEEEEE" }, showTitle: true, title: "ميل كل محكّم عن متوسط زملائه (دون أسماء)", titleFontFace: FONT, titleFontSize: 11 });
      const tc = X.track_criteria || [], trs = [...new Set(tc.map(x => x.track))], crs = [...new Set(tc.slice().sort((a, b) => a.ord - b.ord).map(x => x.crit))];
      s.addChart(pptx.ChartType.bar, trs.map(t => ({ name: t, labels: crs.map(c => cut(c.split("(")[0], 26)), values: crs.map(c => (tc.find(x => x.track === t && x.crit === c) || {}).avg || 0) })), {
        x: 0.6, y: 1.95, w: 5.98, h: 4.3, barDir: "bar", barGrouping: "clustered", legendPos: "b", showLegend: true, legendFontFace: FONT, legendFontSize: 9, chartColors: ["28323C", "D9A400"],
        catAxisOrientation: "maxMin", catAxisLabelFontFace: FONT, catAxisLabelFontSize: 8.5, valAxisMinVal: 3, valAxisMaxVal: 5, valAxisLabelFontSize: 8, showTitle: true, title: "متوسط كل معيار حسب المسار (من 5)", titleFontFace: FONT, titleFontSize: 11 });
      const hi = js.filter(j => j.dev >= 10).length, lo = js.filter(j => j.dev <= -10).length;
      T(s, `${hi} محكّمين أعلى من متوسط زملائهم بـ10 نقاط فأكثر، و${lo} أدنى منه بـ10 نقاط فأكثر؛ ويحدّ متوسط اللجنة من أثر ذلك. يُقترح جلسة معايرة للمحكّمين قبل التحكيم في النسخ القادمة.`,
        { x: 0.6, y: 6.35, w: W - 1.2, h: 0.55, fontSize: 10, color: GRAY, lineSpacingMultiple: 1.2 });
    }

    // ═══ نتائج الاستبيانات ═══
    if(R.survey){
      s = page(null, "نتائج الاستبيانات");
      const first = surveyQ.find(q => q.type === "choice")?.dist || {};
      grid(s, [[num(R.survey.responses), "استجابة", TEAL], [`${pct(R.survey.responses, R.participants)}٪`, "نسبة الاستجابة", TEAL], [`${R.survey.nps ?? "—"}`, "متوسط مؤشر الرضا (من 10)", GOLD_D],
        [`${pct(first["نعم"] || 0, sum(first))}٪`, "أول هاكثون يشاركون فيه", TEAL]], 1.95, 4, 1.45);
      T(s, "متوسط التقييم لكل بند (من 10)", { x: 0.6, y: 3.6, w: W - 1.2, h: 0.32, fontSize: 12, bold: true, color: NAVY });
      surveyQ.filter(q => q.type === "nps").sort((a, b) => b.avg - a.avg).forEach((q, i) => hbar(s, 0.6, 4.0 + i * 0.34, W - 1.2, q.label.replace(/؟$/, ""), q.avg, 10, q.avg, TEAL, 6));
    }

    // ═══ آراء المشاركين ومقترحاتهم ═══
    const texts = X.survey_text || [];
    if(texts.length){
      s = page("صوت المشاركين", "آراء المشاركين ومقترحاتهم");
      const themes = [["إشادة بالتنظيم والتجربة", /شكر|جميل|رائع|متميز|ماقصر|العافي|استمتع|❤|🩶/], ["آلية التحكيم والتفاعل مع المحكّمين", /تحكيم|محكم|التقييم/],
        ["التغذية الراجعة وأسباب النتائج", /سبب|ملاحظ|تطوير أفكار|نصائح/], ["الوقت ومدة الهاكثون", /وقت|يوم زيادة|ضيق/], ["الجوائز والتكريم", /جائز|درع|المراكز|تكريم|المكرّم/],
        ["التوضيح والمعلومات", /توضيح|شرح/], ["التطوع والنسخ القادمة", /تطوع|نسخة قادمة|النسخ القادمة/]].map(([k, re]) => [k, texts.filter(t => re.test(t)).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
      T(s, `${texts.length} مشاركًا كتبوا ملاحظات أو مقترحات (قد تتناول الملاحظة أكثر من موضوع)`, { x: 6.75, y: 1.9, w: 5.98, h: 0.35, fontSize: 11, color: GRAY });
      const thm = Math.max(1, ...themes.map(x => x[1]));
      themes.forEach(([k, n], i) => hbar(s, 6.75, 2.35 + i * 0.45, 5.98, k, n, thm, n, GOLD));
      texts.filter(t => !/^(ما ?قصرتو|هاكثون جدا|الله يعطيكم)/.test(t) && t.length > 12).sort((a, b) => b.length - a.length).slice(0, 4).forEach((q, i) => {
        const y = 1.9 + i * 1.2;
        s.addShape(pptx.ShapeType.roundRect, { x: 0.6, y, w: 5.98, h: 1.08, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
        T(s, `«${cut(q, 220)}»`, { x: 0.78, y: y + 0.05, w: 5.62, h: 0.98, fontSize: 9.5, color: NAVY, valign: "middle", lineSpacingMultiple: 1.15 });
      });
    }

    // ═══ الإشعارات والشهادات ═══
    s = page(null, "التواصل والشهادات");
    const certs = R.certificates || {};
    grid(s, [[num(notif.count), "إشعارًا داخل المنصة", TEAL], [num(sum(certs)), "شهادة صادرة", GOLD_D], [num(R.teams_with_deck), "عرضًا تقديميًا مرفوعًا", TEAL], [num(R.teams_with_submission), "نموذج مشروع مكتمل", TEAL]]
      .concat(Object.entries(certs).map(([k, n]) => [num(n), k, GOLD_D])), 2.0, 4, 1.75);

    // ═══ الجهات التعليمية ═══
    {
      const byOrg = {};
      (R.orgs || []).forEach(({ k, n }) => { if(k === "غير محدد") return; const o = normOrg(k); if(!o) return; (byOrg[o] ||= { n: 0, teams: new Set(), scores: [], wins: 0 }).n += n; });
      P.forEach(p => [...new Set((p.orgs || []).map(normOrg))].forEach(o => { const r = byOrg[o]; if(!r) return; r.teams.add(p.id); if(p.score != null) r.scores.push(p.score); if(p.approved && p.rank && p.rank <= 5) r.wins++; }));
      const list = Object.entries(byOrg).sort((a, b) => b[1].n - a[1].n);
      const types = {}; list.forEach(([o, r]) => { const t = orgType(o); types[t] = (types[t] || 0) + r.n; });
      for(let k = 0; k < list.length; k += 12){
        s = page("المشاركة", k ? "الجهات التعليمية المشاركة (تابع)" : "الجهات التعليمية المشاركة");
        if(!k) T(s, `${list.length} جهة · ${Object.entries(types).map(([t, n]) => `${t}: ${n} مشاركًا`).join(" · ")}`, { x: 0.6, y: 1.8, w: W - 1.2, h: 0.3, fontSize: 11, color: GRAY });
        table(s, ["الجهة", "النوع", "المشاركون", "الفرق", "متوسط النتيجة", "مراكز فائزة"], list.slice(k, k + 12).map(([o, r]) => [cut(o, 70), { text: orgType(o), options: { align: "center" } },
          { text: String(r.n), options: { align: "center" } }, { text: String(r.teams.size), options: { align: "center" } },
          { text: r.scores.length ? (r.scores.reduce((a, b) => a + b, 0) / r.scores.length).toFixed(1) : "—", options: { align: "center" } },
          { text: r.wins ? String(r.wins) : "—", options: { align: "center", bold: !!r.wins, color: r.wins ? GOLD_D : INK } }]), 2.2, [5.6, 1.25, 1.2, 0.95, 1.6, 1.53], 9.5);
      }
    }

    // ═══ أبرز الملاحظات والدروس المستفادة ═══
    s = page(null, "أبرز الملاحظات والدروس المستفادة");
    const nps = surveyQ.filter(q => q.type === "nps").sort((a, b) => b.avg - a.avg);
    const strengths = nps.slice(0, 3).map(q => `${q.label.replace(/^كيف تقيم |؟$/g, "")}: ${q.avg}/10`)
      .concat([`تغطية الإرشاد ${pct(R.teams_mentored, R.teams)}٪ من الفرق بتقييم ${R.mentor_rating?.avg ?? "—"}/5`, `المرشد الذكي استخدمه ${pct(ai.teams, R.teams)}٪ من الفرق`]);
    const improve = nps.slice(-3).reverse().map(q => `${q.label.replace(/^كيف تقيم |^هل كانت |؟$/g, "")}: ${q.avg}/10`)
      .concat([`${num(R.absent)} فرق غابت عن التحكيم — تأكيد الحضور مبكرًا`, "تقليل التباين بين المحكّمين بجلسة معايرة مسبقة", "إلزام حقل نوع المنتج ورابط النموذج في نموذج المشروع"]);
    [[strengths, "نقاط القوة", "2E9E6B", 6.75], [improve, "فرص التحسين", "B5652B", 0.6]].forEach(([list, ttl, col, x]) => {
      s.addShape(pptx.ShapeType.roundRect, { x, y: 1.9, w: 5.98, h: 4.5, rectRadius: 0.08, fill: { color: CARD }, line: { color: LINE, width: 1 } });
      T(s, ttl, { x: x + 0.2, y: 2.05, w: 5.58, h: 0.35, fontSize: 13.5, bold: true, color: col });
      T(s, list.map(t => ({ text: t, options: { bullet: { code: "25AA" }, breakLine: true } })), { x: x + 0.25, y: 2.5, w: 5.5, h: 3.8, fontSize: 11, color: NAVY, valign: "top", lineSpacingMultiple: 1.5 });
    });

    // ═══ فريق العمل بالأسماء ═══
    const people = (title, head, rows, colW, per) => {
      for(let k = 0; k < rows.length; k += per){
        s = page("شكر وتقدير", k ? `${title} (تابع)` : title);
        const chunk = rows.slice(k, k + per), half = Math.ceil(chunk.length / 2);
        [chunk.slice(0, half), chunk.slice(half)].forEach((part, c) => {
          if(!part.length) return;
          s.addTable(rtlRows([head.map((h, i) => ({ text: h, options: { bold: true, color: WHITE, fill: { color: NAVY }, align: i ? "center" : "right" } }))].concat(part)),
            { x: c === 0 ? 6.75 : 0.6, y: 1.95, w: 5.98, colW: colW.slice().reverse(), fontFace: FONT, fontSize: 9.5, color: INK, align: "right", border: { type: "solid", color: LINE, pt: 0.75 }, autoPage: false, rowH: 0.34 });
        });
      }
    };
    const M = (X.mentors || []).filter(m => /[\u0600-\u06FF]/.test(m.name || "")), JL = X.judges_list || [], OR = X.organizers || [];
    if(M.length) people(`المرشدون (${M.length})`, ["الاسم", "التخصص", "الجلسات"], M.map(m => [{ text: m.name, options: { bold: true, color: NAVY } }, { text: cut(m.spec || "—", 30), options: { align: "center" } }, { text: String(m.held), options: { align: "center" } }]), [2.85, 2.2, 0.93], 26);
    if(JL.length) people(`المحكّمون (${JL.length})`, ["الاسم", "التخصص", "اللجنة"], JL.map(j => [{ text: j.name, options: { bold: true, color: NAVY } }, { text: cut(j.spec || "—", 30), options: { align: "center" } }, { text: j.committee || "—", options: { align: "center" } }]), [2.8, 2.2, 0.98], 26);
    if(OR.length) people(`فريق التنظيم (${OR.length})`, ["الاسم", "الدور"], OR.map(o => [{ text: o.name, options: { bold: true, color: NAVY } }, { text: o.role, options: { align: "center" } }]), [4.2, 1.78], 26);

    // ═══ التغطية الإعلامية — 6 صور لكل شريحة حسب المرحلة ═══
    if(GAL.length){
      step("جارٍ إدراج الصور…");
      for(const c of GAL_CATS){
        const list = GAL.filter(g => g.cat === c);
        for(let k = 0; k < list.length; k += 6){
          s = pptx.addSlide({ masterName: "PAGE" });
          T(s, `${c} — التغطية الإعلامية`, { x: 0.6, y: 0.95, w: W - 1.2, h: 0.45, fontSize: 18, bold: true, color: NAVY });
          const chunk = list.slice(k, k + 6);
          for(let j = 0; j < chunk.length; j++){
            const d = await toData(store + "report-images/" + chunk[j].path); if(!d) continue;
            const col = j % 3, row = Math.floor(j / 3), w = 3.95, h = 2.7, x = W - 0.6 - (col + 1) * w - col * 0.22, y = 1.6 + row * (h + 0.2);
            s.addImage({ data: d, x, y, w, h, sizing: { type: "cover", w, h } });
          }
        }
      }
    }

    // صور مرفوعة سابقًا في جذر الحاوية (قسم «صور التقرير» في هذه الصفحة)
    if(!GAL.length && sb.storage){
      try{
        const { data: root } = await sb.storage.from("report-images").list("", { sortBy: { column: "created_at", order: "asc" } });
        const files = (root || []).filter(f => f.id && /\.(jpe?g|png|webp)$/i.test(f.name));
        for(let k = 0; k < files.length; k += 6){
          s = pptx.addSlide({ masterName: "PAGE" });
          T(s, "لقطات من الفعالية — التغطية الإعلامية", { x: 0.6, y: 0.95, w: W - 1.2, h: 0.45, fontSize: 18, bold: true, color: NAVY });
          const chunk = files.slice(k, k + 6);
          for(let j = 0; j < chunk.length; j++){
            const d = await toData(store + "report-images/" + encodeURIComponent(chunk[j].name)); if(!d) continue;
            const col = j % 3, row = Math.floor(j / 3), w = 3.95, h = 2.7, x = W - 0.6 - (col + 1) * w - col * 0.22, y = 1.6 + row * (h + 0.2);
            s.addImage({ data: d, x, y, w, h, sizing: { type: "cover", w, h } });
          }
        }
      }catch(e){ console.warn(e); }
    }

    // ═══ الختام ═══
    s = pptx.addSlide();
    if(B_CLOSE) s.background = { data: B_CLOSE }; else s.background = { color: NAVY };
    if(!B_CLOSE) T(s, "شكرًا لكم", { x: 5.3, y: 4.5, w: 7.05, h: 0.8, fontSize: 36, bold: true, color: WHITE });
    T(s, `جامعة القصيم · ${CHAIR}`, { x: 4.3, y: 6.55, w: 8.05, h: 0.4, fontSize: 11, color: "E6E9EC" });

    step("جارٍ حفظ الملف…");
    await pptx.writeFile({ fileName: `التقرير-النهائي-هاكثون-السيرة-النبوية-${new Date().toISOString().slice(0, 10)}.pptx` });
  }

  /* ============================================================
     دليل مشاريع هاكثون السيرة النبوية — شريحة لكل مشروع (دون درجات أو مراكز)
     يستبعد الفرق الغائبة عن التحكيم.
     ============================================================ */
  async function buildGuide(sb, opts = {}){
    const step = opts.onStep || (() => {});
    if(typeof PptxGenJS === "undefined") throw new Error("مكتبة PowerPoint غير محمّلة");
    step("جارٍ تجميع بيانات المشاريع…");
    const rep = await sb.rpc("get_final_report");
    if(rep.error) throw rep.error;
    const R = rep.data || {}, tracks = R.tracks || [];
    const P = (R.projects || []).filter(p => !p.absent)
      .sort((a, b) => tracks.findIndex(t => t.name === a.track) - tracks.findIndex(t => t.name === b.track) || String(a.code).localeCompare(String(b.code), "en", { numeric: true }));
    const [B_COVER, B_CLOSE, B_WM] = await Promise.all(["brand/cover.jpg", "brand/closing.jpg", "brand/wm-dark.png"].map(toData));

    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_WIDE"; pptx.rtlMode = true;
    pptx.title = "دليل مشاريع هاكثون السيرة النبوية"; pptx.author = "منصة هاكثون السيرة النبوية"; pptx.company = "جامعة القصيم";
    pptx.defineSlideMaster({ title: "PAGE", background: { color: WHITE }, objects: [
      ...(B_WM ? [{ image: { data: B_WM, x: (W - 1.25) / 2, y: 0.2, w: 1.25, h: 0.5 } }] : []),
      { line: { x: 0.85, y: 0.47, w: W / 2 - 1.6, h: 0, line: { color: LINE, width: 1 } } },
      { line: { x: W / 2 + 0.75, y: 0.47, w: W / 2 - 1.6, h: 0, line: { color: LINE, width: 1 } } }
    ], slideNumber: { x: 0.45, y: 7.05, w: 0.5, h: 0.3, fontFace: FONT, fontSize: 9, color: "A0A7AF" } });
    const T = (s, t, o) => s.addText(rtl(t), Object.assign({ fontFace: FONT, isTextBox: true, margin: 0, rtlMode: true, align: "right", color: INK }, o));
    const page = (eyebrow, title) => {
      const s = pptx.addSlide({ masterName: "PAGE" });
      if(eyebrow) T(s, eyebrow, { x: 0.6, y: 0.95, w: W - 1.2, h: 0.3, fontSize: 11, bold: true, color: GOLD_D });
      T(s, title, { x: 0.6, y: eyebrow ? 1.25 : 1.05, w: W - 1.2, h: 0.6, fontSize: 25, bold: true, color: NAVY, fit: "shrink" });
      return s;
    };
    const box = (s, x, y, w, h, fill) => s.addShape(pptx.ShapeType.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: fill || CARD }, line: { color: LINE, width: 1 } });
    const val = v => { const t = String(v ?? "").replace(/\s+/g, " ").trim(); return !t || /^(لا يوجد|لا|-|—|null|undefined)$/i.test(t) ? "" : t; };

    // ═══ الغلاف ═══
    step("جارٍ بناء الدليل…");
    let s = pptx.addSlide();
    if(B_COVER) s.background = { data: B_COVER }; else s.background = { color: NAVY };
    s.addShape(pptx.ShapeType.rect, { x: 9.35, y: 4.45, w: 3.0, h: 0.05, fill: { color: GOLD }, line: { type: "none" } });
    T(s, "دليل المشاريع", { x: 5.3, y: 4.55, w: 7.05, h: 0.75, fontSize: 34, bold: true, color: WHITE });
    T(s, `هاكثون السيرة النبوية · ${P.length} مشروعًا`, { x: 5.3, y: 5.3, w: 7.05, h: 0.4, fontSize: 15, color: GOLD_L });
    T(s, "3 – 5 ديسمبر 2026م · جامعة القصيم", { x: 5.3, y: 5.75, w: 7.05, h: 0.3, fontSize: 11, color: "C9D1D9" });

    // ═══ تعريف ═══
    s = page(null, "عن الدليل");
    T(s, `يضم هذا الدليل المشاريع التي عرضتها الفرق المشاركة في هاكثون السيرة النبوية الذي نظمته جامعة القصيم بالشراكة مع ${CHAIR}، خلال الفترة 3 – 5 ديسمبر 2026م. لكل مشروع شريحة تعرض فكرته والقيمة النبوية التي يخدمها والفئة المستهدفة ونوع المنتج وأعضاء الفريق، مع رمز QR للاطلاع على النموذج الأولي أو العرض التقديمي متى توفر.`,
      { x: 0.6, y: 1.9, w: W - 1.2, h: 1.3, fontSize: 13.5, lineSpacingMultiple: 1.35, valign: "top" });
    const members = P.reduce((a, p) => a + (p.members || []).length, 0);
    [[P.length, "مشروعًا"], [tracks.length, "مسار"], [members, "مشاركًا ومشاركة"], [new Set(P.flatMap(p => (p.orgs || []).filter(Boolean))).size, "جهة تعليمية"]].forEach((k, i) => {
      const w = 2.85, x = W - 0.6 - (i + 1) * w - i * 0.22;
      box(s, x, 3.6, w, 1.6);
      T(s, String(k[0]), { x, y: 3.8, w, h: 0.7, fontSize: 30, bold: true, color: i < 2 ? GOLD_D : NAVY, align: "center" });
      T(s, k[1], { x, y: 4.55, w, h: 0.4, fontSize: 12, color: GRAY, align: "center" });
    });
    T(s, "المشاريع مرتبة حسب المسار ثم رقم المشروع، ولا يعكس ترتيبها أي تقييم.", { x: 0.6, y: 5.6, w: W - 1.2, h: 0.35, fontSize: 11, color: GRAY });

    // ═══ الفهرس ═══
    const idxRows = P.map(p => [p.code, p.title, p.track]);
    const pages = Math.max(1, Math.ceil(P.length / 36)), per = Math.ceil(P.length / pages), half = Math.ceil(per / 2);
    for(let k = 0; k < idxRows.length; k += per){
      s = page("الفهرس", k ? "فهرس المشاريع (تابع)" : "فهرس المشاريع");
      const chunk = P.slice(k, k + per);
      [chunk.slice(0, half), chunk.slice(half)].forEach((part, c) => {
        if(!part.length) return;
        const rows = [[{ text: "المشروع", options: { bold: true, color: WHITE, fill: { color: NAVY } } }, { text: "الرقم", options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } }]]
          .concat(part.map(p => [cut(p.title, 46), { text: p.code, options: { align: "center", color: GOLD_D, bold: true } }]));
        s.addTable(rows.map(r => r.slice().reverse().map(x => typeof x === "string" ? rtl(x) : Object.assign({}, x, { text: rtl(String(x.text)) }))),
          { x: c === 0 ? 6.75 : 0.6, y: 1.95, w: 5.98, colW: [0.95, 5.03], fontFace: FONT, fontSize: 9.5, color: INK, align: "right", border: { type: "solid", color: LINE, pt: 0.75 }, autoPage: false, rowH: half > 16 ? 0.26 : 0.29 });
      });
    }

    // ═══ لكل مسار: فاصل ثم شريحة لكل مشروع ═══
    for(const t of tracks){
      const info = TRACK_INFO[t.code] || {};
      const tp = P.filter(p => p.track === t.name);
      if(!tp.length) continue;
      s = pptx.addSlide();
      s.background = { color: NAVY };
      s.addShape(pptx.ShapeType.rect, { x: W - 3.6, y: 2.55, w: 3.0, h: 0.06, fill: { color: GOLD }, line: { type: "none" } });
      T(s, "المسار", { x: 0.6, y: 2.0, w: W - 1.2, h: 0.4, fontSize: 14, color: GOLD_L });
      T(s, t.name, { x: 0.6, y: 2.75, w: W - 1.2, h: 0.8, fontSize: 34, bold: true, color: WHITE });
      T(s, t.desc || "", { x: 0.6, y: 3.65, w: W - 1.2, h: 0.6, fontSize: 14, color: "C9D1D9" });
      if(info.challenge) T(s, `التحدي: ${info.challenge}`, { x: 0.6, y: 4.4, w: W - 1.2, h: 0.8, fontSize: 13, color: "E6E9EC", lineSpacingMultiple: 1.25, valign: "top" });
      T(s, `${tp.length} مشروعًا`, { x: 0.6, y: 5.6, w: W - 1.2, h: 0.5, fontSize: 20, bold: true, color: GOLD_L });

      step(`جارٍ إعداد مشاريع مسار ${t.name}…`);
      for(const p of tp){
        const f = p.fields || {};
        s = page(`مسار ${p.track} · ${p.code}`, p.title);
        box(s, 0.6, 1.95, W - 1.2, 3.25);
        const proto = firstUrl(f.prototype_link);
        const link = proto || p.deck || p.file, q = qr(link), tx = q ? 3.35 : 0.85;
        if(q){
          s.addImage({ data: q, x: 0.95, y: 2.2, w: 2.05, h: 2.05 });
          T(s, proto ? "النموذج الأولي" : "العرض التقديمي", { x: 0.75, y: 4.3, w: 2.45, h: 0.3, fontSize: 11, bold: true, color: NAVY, align: "center", hyperlink: { url: link } });
          T(s, "امسح الرمز للاطلاع", { x: 0.75, y: 4.6, w: 2.45, h: 0.25, fontSize: 9, color: GRAY, align: "center" });
        }
        T(s, "الفكرة", { x: tx, y: 2.1, w: W - 0.85 - tx, h: 0.3, fontSize: 12, bold: true, color: GOLD_D });
        const d = cut(p.desc || "—", 1300);
        const n = d.length, fz = n <= 420 ? 14 : n <= 700 ? 12.5 : n <= 1000 ? 11.5 : 10.5;
        T(s, d, { x: tx, y: 2.45, w: W - 0.85 - tx, h: 2.65, fontSize: fz, color: INK, valign: "top", lineSpacingMultiple: 1.25 });
        const pt = productType(f) === "غير محدد" ? val(f.project_type) : productType(f);
        const chips = [["القيمة النبوية", val(f.prophetic_value)], ["محور السيرة", val(f.seerah_focus)], ["الفئة المستهدفة", val(f.target_audience)], ["نوع المنتج", pt], ["الأدوات والتقنيات", val(f.tools)]]
          .filter(c => c[1]).slice(0, 4);
        chips.forEach((c, i) => {
          const n = chips.length, w = (W - 1.2 - 0.2 * (n - 1)) / n, x = W - 0.6 - (i + 1) * w - i * 0.2, y = 5.35;
          box(s, x, y, w, 0.95);
          T(s, c[0], { x: x + 0.15, y: y + 0.1, w: w - 0.3, h: 0.28, fontSize: 10, bold: true, color: GOLD_D });
          T(s, cut(c[1], 120), { x: x + 0.15, y: y + 0.38, w: w - 0.3, h: 0.52, fontSize: c[1].length > 60 ? 9 : 10.5, color: NAVY, valign: "top", fit: "shrink" });
        });
        box(s, 0.6, 6.45, W - 1.2, 0.5, WHITE);
        const orgs = [...new Set((p.orgs || []).map(normOrg).filter(Boolean))].join("، ");
        T(s, `الفريق «${p.team}»: ${(p.members || []).join(" · ") || "—"}${orgs ? ` — ${orgs}` : ""}`, { x: 0.8, y: 6.45, w: W - 1.6, h: 0.5, fontSize: 10.5, color: NAVY, valign: "middle", fit: "shrink" });
      }
    }

    // ═══ الختام ═══
    s = pptx.addSlide();
    if(B_CLOSE) s.background = { data: B_CLOSE }; else { s.background = { color: NAVY }; T(s, "شكرًا لكم", { x: 5.3, y: 4.5, w: 7.05, h: 0.8, fontSize: 36, bold: true, color: WHITE }); }
    T(s, `جامعة القصيم · ${CHAIR}`, { x: 4.3, y: 6.55, w: 8.05, h: 0.4, fontSize: 11, color: "E6E9EC" });

    step("جارٍ حفظ الملف…");
    await pptx.writeFile({ fileName: `دليل-مشاريع-هاكثون-السيرة-النبوية-${new Date().toISOString().slice(0, 10)}.pptx` });
    return P.length;
  }

  window.SeeraReport = { build, buildGuide };
})();
