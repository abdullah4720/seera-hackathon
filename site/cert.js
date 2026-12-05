/* ============================================================
   شهادات هاكثون السيرة النبوية — تصميم موحّد لكل الصفحات
   (المشارك، المرشد، المحكّم). مبني على تخطيط شهادات ابتكار إنفاذ
   بهوية الهاكثون (قالب العروض): كحلي #28323C، ذهبي متدرّج، خط IBM Plex Sans Arabic.
   يتطلب: html2canvas و jsPDF محمّلين، ومتغيّر sb (عميل Supabase).
   النصوص العامة قابلة للتعديل من platform_settings:
     cert_brand_ar, cert_brand_en, cert_intro,
     cert_signature_label, cert_signature_name, cert_body_scale
   ============================================================ */
(function(){
  const C = { dark: "#28323C", gold: "#F2B705", goldDeep: "#B8860B", cream: "#FFFAE7", ink: "#4A5563", muted: "#6B7480" };

  const esc = (s) => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
    .replace(/"/g,"&quot;").replace(/'/g,"&#39;");

  // الأرقام داخل جملة عربية قد يختلط ترتيبها؛ نعزل كل تتابع رقمي بـ<bdi>
  const isolateNums = (escaped) => String(escaped).replace(/(\d+(?:[\-\/:.]\d+)*)/g, "<bdi>$1</bdi>");

  // تنسيق آمن: رموز تُحوَّل بعد الهروب (لا وسوم HTML مباشرة)
  const RICH = [
    { re: /\*\*([\s\S]+?)\*\*/g, wrap: '<b style="font-weight:800">$1</b>' },
    { re: /__([\s\S]+?)__/g,     wrap: "<u>$1</u>" },
    { re: /\+\+([\s\S]+?)\+\+/g, wrap: '<span style="font-size:1.28em">$1</span>' },
    { re: /~~([\s\S]+?)~~/g,     wrap: '<span style="font-size:.82em">$1</span>' },
    { re: /%%([\s\S]+?)%%/g,     wrap: `<span style="color:${C.goldDeep}">$1</span>` },
  ];
  const line = (raw) => { let o = isolateNums(esc(raw)); RICH.forEach(r => { o = o.replace(r.re, r.wrap); }); return o; };

  const certDate = (d) => {
    if(!d) return "";
    try{ return new Date(d).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { year:"numeric", month:"long", day:"numeric" }); }
    catch(e){ return new Date(d).toLocaleDateString("ar"); }
  };

  // نص افتراضي لكل نوع إن لم يُكتب نص في لوحة الإدارة
  const DEFAULT_TEXT = {
    participant: "قد شارك في هاكثون السيرة النبوية، المنعقد خلال الفترة من 3 إلى 5 ديسمبر 2026م، واستوفى متطلبات المشاركة بنجاح.\nمتمنّين له دوام التوفيق والسداد.",
    mentor: "وذلك تقديرًا لإسهامه المتميّز في إرشاد الفرق المشاركة في هاكثون السيرة النبوية، المنعقد خلال الفترة من 3 إلى 5 ديسمبر 2026م.\nشاكرين له جهوده المباركة وعطاءه.",
    judge: "وذلك تقديرًا لإسهامه القيّم في تحكيم مشاريع هاكثون السيرة النبوية، المنعقد خلال الفترة من 3 إلى 5 ديسمبر 2026م.\nشاكرين له جهوده المباركة وعطاءه.",
    admin: "وذلك لتحقيقه مركزًا متقدّمًا في هاكثون السيرة النبوية، المنعقد خلال الفترة من 3 إلى 5 ديسمبر 2026م.\nمتمنّين له دوام التميّز والتوفيق.",
  };

  let shared = null;
  async function loadShared(){
    if(shared) return shared;
    const keys = ["cert_brand_ar","cert_brand_en","cert_intro","cert_signature_label","cert_signature_name","cert_body_scale"];
    shared = {};
    try{
      const { data } = await sb.from("platform_settings").select("key,value").in("key", keys);
      (data||[]).forEach(r => { if(r.value) shared[r.key] = r.value; });
    }catch(e){}
    return shared;
  }

  function markup({ name, typeName, text, roleKey, code, date, introText, signatureLabel, signatureName, sigLabelOverride, sigNameOverride }){
    signatureLabel = signatureLabel || sigLabelOverride || null;
    signatureName  = signatureName  || sigNameOverride  || null;
    const S = shared || {};
    const brandAr  = S.cert_brand_ar  || "هاكثون السيرة النبوية";
    const brandEn  = S.cert_brand_en  || "Prophetic Seerah Hackathon";
    const intro    = introText || S.cert_intro || "يشهد كرسي الشيخ عبدالله بن صالح الراشد الحميد لخدمة السيرة النبوية بجامعة القصيم بأنّ";
    const sigLabel = signatureLabel || S.cert_signature_label || "مع خالص الشكر والتقدير،";
    const sigName  = signatureName || S.cert_signature_name || "اللجنة المنظمة لهاكثون السيرة النبوية";
    const scale    = parseFloat(S.cert_body_scale) || 1;
    const fill = (t) => String(t || "")
      .replace(/\{\{name\}\}/g, name).replace(/\{\{type\}\}/g, typeName)
      .replace(/\{\{date\}\}/g, certDate(date)).replace(/\{\{code\}\}/g, code || "");
    const bodyLines = fill(text || DEFAULT_TEXT[roleKey] || "قد أتمّ متطلبات {{type}} في هاكثون السيرة النبوية بنجاح.")
      .split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const fz = (em) => (em * scale).toFixed(3) + "em";
    const base = location.origin + location.pathname.replace(/[^/]*$/, "");

    return `
    <div id="cert-canvas" style="font-size:11px; width:87.5em; height:61.875em; background:#fff; position:relative; overflow:hidden; font-family:'IBM Plex Sans Arabic',sans-serif; direction:rtl; box-sizing:border-box; color:${C.dark};">
      <img src="${base}brand/pattern.jpg" alt="" style="position:absolute; top:0; left:0; width:100%; height:2.8em; object-fit:cover; object-position:top;">
      <div style="position:absolute; top:4.5em; left:4.7em; right:4.7em; display:flex; justify-content:space-between; align-items:center;">
        <img src="${base}qassim-logo.png" alt="" style="height:4.35em; width:auto;">
        <img src="${base}brand/chair-dark.png" alt="" style="height:4.35em; width:auto;">
      </div>
      <div id="cert-body" style="position:absolute; top:13.2em; left:8em; right:8em; text-align:center;">
        <img src="${base}brand/wm-dark.png" alt="${esc(brandAr)}" style="height:6.1em; width:auto;">
        <div style="font-size:2.65em; font-weight:700; color:${C.goldDeep}; margin-top:.55em; line-height:1.25;">${line(typeName)}</div>
        <div style="font-size:${fz(1.55)}; font-weight:400; color:${C.ink}; line-height:1.8; margin-top:1em;">${line(fill(intro))}</div>
        <div style="font-size:${fz(2.9)}; font-weight:700; color:${C.dark}; margin:.25em 0 .3em; line-height:1.35;">${line(name)}</div>
        <div style="width:9.35em; height:.25em; background:linear-gradient(90deg,#8A7426,${C.gold}); margin:0 auto .8em; border-radius:2px;"></div>
        ${bodyLines.map(l => `<div style="font-size:${fz(1.6)}; font-weight:400; color:${C.ink}; line-height:1.9; text-wrap:balance;">${line(l)}</div>`).join("")}
      </div>
      <div id="cert-band" style="position:absolute; bottom:0; left:0; right:0; height:9.35em; background:${C.dark} url('${base}brand/band.jpg') left center / cover no-repeat;"></div>
      <div style="position:absolute; bottom:1.7em; left:5.45em; right:5.45em; display:flex; justify-content:space-between; align-items:flex-end; color:#E3E7EB; font-size:1.15em; line-height:1.7;">
        <div style="text-align:center;">${line(sigLabel)}<b style="display:block; color:#fff; font-size:1.25em; font-weight:700; margin-top:.15em;">${line(sigName)}</b></div>
        <div style="text-align:left; color:#fff; text-shadow:0 1px 3px rgba(0,0,0,.45);">التاريخ: ${isolateNums(esc(certDate(date)))}<br>رمز التحقق: <bdi>${esc(code || "—")}</bdi></div>
      </div>
    </div>`;
  }

  // البطاقة بعرض ثابت بالـem؛ نصغّر font-size لتتّسع للشاشة عرضًا وارتفاعًا
  function fit(){
    const el = document.getElementById("cert-canvas");
    if(!el) return;
    const availW = Math.min(window.innerWidth - 60, 1180);
    const availH = window.innerHeight - 150;
    el.style.fontSize = Math.max(4, Math.min(11, availW / 87.5, availH / 61.875)) + "px";
  }

  // يمنع تداخل النص مع الشريط السفلي: يصغّر محتوى الشهادة تدريجيًا حتى يتسع
  // (يحدث عند اختلاف الخط على بعض الأجهزة أو طول الاسم/النص)
  function shrinkToFit(){
    const body = document.getElementById("cert-body"), band = document.getElementById("cert-band");
    if(!body || !band) return;
    let k = 1; body.style.fontSize = "1em"; body.style.top = "13.2em";
    const fits = () => body.offsetTop + body.offsetHeight <= band.offsetTop - band.offsetHeight * 0.12;
    while(!fits() && k > 0.62){
      k = +(k - 0.03).toFixed(2);
      body.style.fontSize = k + "em";
      body.style.top = (13.2 - (1 - k) * 6) + "em";   // نرفع المحتوى قليلًا مع التصغير
    }
  }
  async function settle(){
    shrinkToFit();
    if(document.fonts && document.fonts.ready){ await document.fonts.ready; shrinkToFit(); }
  }

  async function download(personName){
    const btn = document.getElementById("cert-download-btn");
    const el = document.getElementById("cert-canvas");
    const original = btn.textContent, prevFs = el.style.fontSize;
    btn.textContent = "جارٍ التحضير..."; btn.disabled = true;
    try{
      if(typeof html2canvas === "undefined" || !window.jspdf) throw new Error("لم تُحمَّل مكتبة التحويل — تحقق من الاتصال وأعد المحاولة");
      el.style.fontSize = "11px";                       // الحجم الكامل لأعلى دقة
      if(document.fonts && document.fonts.ready) await document.fonts.ready;
      shrinkToFit();
      const canvas = await html2canvas(el, { scale: 3, backgroundColor: "#ffffff", useCORS: true });
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({ orientation: "landscape", unit: "px", format: [canvas.width, canvas.height] });
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, canvas.width, canvas.height);
      pdf.save(`شهادة-${personName || "هاكثون-السيرة"}.pdf`);
    }catch(err){
      alert("تعذّر توليد ملف PDF: " + err.message);
    }finally{
      el.style.fontSize = prevFs; fit();
      btn.textContent = original; btn.disabled = false;
    }
  }

  async function open(data){
    await loadShared();
    document.getElementById("cert-overlay")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "cert-overlay";
    overlay.style.cssText = "position:fixed;inset:0;background:rgba(27,35,43,.85);z-index:500;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:20px;overflow:auto";
    overlay.innerHTML = `
      <div>${markup(data)}</div>
      <div style="display:flex; gap:10px; justify-content:center; margin-top:20px">
        <button class="btn btn-primary" id="cert-download-btn" style="width:auto">⬇ تحميل PDF</button>
        <button class="btn btn-outline" style="width:auto;background:#fff" id="cert-close-btn">إغلاق</button>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector("#cert-download-btn").addEventListener("click", () => download(data.name));
    overlay.querySelector("#cert-close-btn").addEventListener("click", () => overlay.remove());
    fit(); settle();
  }

  window.addEventListener("resize", fit);
  window.SeeraCert = { open, markup, loadShared };
})();
