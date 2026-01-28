function hoaTypeToClass(hoaType) {
  const t = (hoaType || "").toString();
  if (t.startsWith("Hóa Lộc")) return "hloc";
  if (t.startsWith("Hóa Quyền")) return "hquyen";
  if (t.startsWith("Hóa Khoa")) return "hkhoa";
  if (t.startsWith("Hóa Kỵ")) return "hky";
  return "";
}

function makeBadge(text, className = "", { small = false } = {}) {
  const sp = document.createElement("span");
  sp.className = `badge${small ? " small" : ""}${className ? " " + className : ""}`;
  sp.textContent = text;
  return sp;
}

function makeBlock(titleText) {
  const block = document.createElement("div");
  block.className = "block";
  const t = document.createElement("div");
  t.className = "block-title";
  t.textContent = titleText;
  block.appendChild(t);
  return block;
}

function fmtMDY_HM(datetimeLocal) {
  // input: "YYYY-MM-DD HH:MM:SS" -> "m/d/y hh:mm"
  const s = (datetimeLocal || "").trim();
  if (!s) return "";
  const [datePart, timePartRaw] = s.split(" ");
  if (!datePart) return s;
  const [yyyy, mm, dd] = datePart.split("-").map(Number);
  const timePart = (timePartRaw || "").slice(0,5);
  if (!yyyy || !mm || !dd) return s;
  return `${mm}/${dd}/${yyyy} ${timePart}`;
}

function toUpperIfChinhTinh(star) {
  if (!star) return "";
  const name = (star.name || "").toString();
  return star.type === "chinh_tinh" ? name.toUpperCase() : name;
}

function normStarKey(s) {
  return (s || "").toString().trim();
}

export function renderChart(chart, { summaryEl, housesEl }) {
  const m = chart.meta || {};
  // "Loại tứ hoá" có 2 chế độ: Khí Tiết (solarterm) và Âm Lịch (lunar).
  // YÊU CẦU: KHÔNG đổi khối "TỨ HOÁ" và "SAO TỨ HOÁ" (giữ như code cũ),
  // chỉ riêng 4 sao LƯU TỨ HOÁ sẽ lọc theo chế độ:
  //   - solarterm => chỉ hiện (tiết)
  //   - lunar     => chỉ hiện (năm)
  const hoaMode = m?.tuHoa?.mode || "solarterm";
  const hoaSrcWanted = hoaMode === "lunar" ? "năm" : "tiết";

  // 1) Hoa summary + stats (giống web tứ hoá)
  const hoaSummaryEl = document.getElementById("hoaSummary");
  if (hoaSummaryEl) {
    const canNam = m?.luu?.viewYearStem || "";
    const mode = m?.tuHoa?.mode || "solarterm";
    const label2 = m?.tuHoa?.label2 || (mode === "lunar" ? "âm" : "tiết");
    const canMonth = m?.tuHoa?.canMonth || (mode === "lunar" ? (m?.tuHoa?.canAmThang || "") : (m?.tuHoa?.canTiet || ""));
    const monthCanChi = m?.tuHoa?.monthCanChi || (mode === "lunar" ? (m?.tuHoa?.lunarMonthCanChi || "") : (m?.tuHoa?.solarMonthCanChi || ""));
    const dayIndex = m?.tuHoa?.dayIndex;
    const dayHousePos = m?.tuHoa?.dayHousePos;
    let dayHouseInfo = "";
    if (dayHousePos && Number(dayHousePos) >= 1 && Number(dayHousePos) <= 12 && Array.isArray(chart?.houses)) {
      const hh = chart.houses[Number(dayHousePos) - 1];
      if (hh) {
        const z = (hh.zodiac || "").toString().trim();
        const mc = (hh.viewMonthCanChi || "").toString().trim();
        // user muốn thấy "ô ngày: cung ..." (kèm Can-Chi nếu có)
        dayHouseInfo = z ? ` (cung ${z}${mc ? ": " + mc : ""})` : "";
      }
    }
    const dayInfo = (dayIndex && Number(dayIndex) > 0) ? `| Ô ngày (${label2}): ${dayIndex}${dayHouseInfo}` : "";
    const kt = m?.tuHoa?.nearestSolarTerm;
    const ktInfo = kt
      ? `| Khí tiết: ${kt.term_name_vi || kt.term_name || kt.term_key} (${fmtMDY_HM(kt.datetime_local)})`
      : "";
    const modeLabel = mode === "lunar" ? "Âm Lịch" : "Khí Tiết";
    hoaSummaryEl.textContent = `Tứ hoá: ${modeLabel} | Can năm: ${canNam} | Can ${label2}: ${canMonth} | Tháng ${label2}: ${monthCanChi} ${dayInfo} ${ktInfo}`.trim();
  }

  // Debug JSON (giữ lại để bạn dễ đối chiếu)
  if (summaryEl) {
    const summary = {
      input: chart.input,
      lunar: m.lunar,
      viewLunar: m.viewLunar,
      ageAm: m.ageAm,
      menhIndex: m.menhIndex,
      thanIndex: m.thanIndex,
      cuc: m.cuc,
      cuc_name: m.cuc_name,
      luu: m.luu,
      tuHoa: m.tuHoa,
      daiVanByPos: m.daiVanByPos,
      tieuVan: m.tieuVan,
    };
    summaryEl.textContent = JSON.stringify(summary, null, 2);
  }

  // 2) Render 12 houses
  housesEl.innerHTML = "";

  for (const h of chart.houses) {
    const box = document.createElement("div");
    box.className = "house";

    // (A) Title
    const title = document.createElement("div");
    title.className = "house-title";
    const left = document.createElement("div");
    left.innerHTML = `<span>${h.zodiac}</span> <span class="muted">(${h.pos})</span>`;
    const right = document.createElement("div");
    if (h.func) right.appendChild(makeBadge(h.func, "", { small: true }));
    title.appendChild(left);
    title.appendChild(right);

    // (B) Labels div (meta + tứ hoá + sao tứ hoá + ghi chú)
    const labelsDiv = document.createElement("div");
    labelsDiv.className = "house-labels";

    // Thông tin
    const infoBlock = makeBlock("Thông tin");
    if (h.daiVan) infoBlock.appendChild(makeBadge(`ĐV: ${h.daiVan}`, "", { small: true }));
    if (h.tieuVan) infoBlock.appendChild(makeBadge(`${h.tieuVan}`, "", { small: true }));
    if (h.luuFunc) infoBlock.appendChild(makeBadge(`${h.luuFunc}`, "", { small: true }));
    if (h.viewMonthCanChi) infoBlock.appendChild(makeBadge(`Tháng: ${h.viewMonthCanChi}`, "", { small: true }));
    labelsDiv.appendChild(infoBlock);

    // Tứ hoá (giữ nguyên như code cũ): hiển thị tất cả badge Hóa... và Ô ngày.
    // (KHÔNG lọc theo "tiết"/"năm" ở đây; chỉ lọc cho 4 sao LƯU TỨ HOÁ ở phần Stars bên dưới)
    const hoaBadges = (h.badges || []).filter(
      (b) => (b || "").startsWith("Hóa ") || (b || "").startsWith("Ô ngày")
    );
    if (hoaBadges.length) {
      const hoaBlock = makeBlock("Tứ hoá");
      for (const b of hoaBadges) {
        const cls = (b || "").startsWith("Ô ngày") ? "dayhouse" : hoaTypeToClass(b);
        hoaBlock.appendChild(makeBadge(b, cls, { small: true }));
      }
      labelsDiv.appendChild(hoaBlock);
    }

    // Sao tứ hoá (giữ nguyên như code cũ): hiển thị tất cả sao tứ hoá.
    const hoaStars = (h.hoaStars || []).filter(Boolean);
    if (hoaStars.length) {
      const hsBlock = makeBlock("Sao tứ hoá");
      for (const it of hoaStars) {
        const cls = hoaTypeToClass(it.hoaType);
        const rawStar = normStarKey(it.star);
        const starName = rawStar.toUpperCase();
        const txt = `${starName} · ${it.hoaType.replace("Hóa ","")} (${it.src}, ${it.rel})`;
        const sp = makeBadge(txt, cls + " star-click", { small: true });
        // IMPORTANT: dataset.star must use canonical casing to match star_texts.json keys.
        sp.dataset.star = rawStar;
        sp.dataset.house = h.zodiac;
        sp.dataset.hoa = it.hoaType;
        sp.setAttribute("role", "button");
        sp.setAttribute("tabindex", "0");
        hsBlock.appendChild(sp);
      }
      labelsDiv.appendChild(hsBlock);
    }

    // Ghi chú khác (nếu có)
    const otherBadges = (h.badges || []).filter(b => !(b || "").startsWith("Hóa ") && !(b || "").startsWith("Ô ngày"));
    if (otherBadges.length) {
      const noteBlock = makeBlock("Ghi chú");
      for (const b of otherBadges) noteBlock.appendChild(makeBadge(b, "", { small: true }));
      labelsDiv.appendChild(noteBlock);
    }

    // (C) Stars div (clickable)
    const starsDiv = document.createElement("div");
    starsDiv.className = "house-stars";
    const starsBlock = makeBlock("Sao");

    // Map: starName(norm upper) -> set of hoaType that are "tự" at this house
    const tuHoaCoreByStar = new Map();
    for (const it of (h.hoaStars || [])) {
      if (it.rel !== "tự") continue;
      const key = (it.star || "").toString().trim().toUpperCase();
      if (!key) continue;
      if (!tuHoaCoreByStar.has(key)) tuHoaCoreByStar.set(key, new Set());
      tuHoaCoreByStar.get(key).add(it.hoaType);
    }

    const list = (h.stars || [])
      // Lưu Tứ Hóa: chỉ hiển thị theo lựa chọn Loại tứ hoá (tiết vs năm)
      .filter((s) => {
        if (!s) return false;
        if ((s.type || "") !== "luu_tu_hoa") return true;
        // `scope` được gán ở engine: "tiết" | "năm"
        if (!s.scope) return true;
        return s.scope === hoaSrcWanted;
      });
    if (!list.length) {
      starsBlock.appendChild(document.createTextNode("(chưa có sao)"));
    } else {
      for (const s of list) {
        const rawStar = normStarKey(s?.name);
        // baseName dùng cho logic nội bộ (viền tứ hoá), tránh bị ảnh hưởng bởi suffix hiển thị
        const baseName = toUpperIfChinhTinh(s);
        // displayName cho phép hiển thị biến thể mà vẫn giữ key popup theo s.name
        const displayName = (s && s.displayName) ? s.displayName : baseName;
        const sp = makeBadge(displayName, "star-click");

        // dataset.star must be the canonical name (not uppercased), so modal can find star_texts.
        sp.dataset.star = rawStar;
        sp.dataset.house = h.zodiac;
        sp.setAttribute("role", "button");
        sp.setAttribute("tabindex", "0");

        // nếu sao này là sao tứ hoá gốc tại chính ô => outline theo loại
        const k = (baseName || "").toString().trim().toUpperCase();
        const types = tuHoaCoreByStar.get(k);
        if (types) {
          // ưu tiên nếu nhiều loại (hiếm) => add tất cả class
          for (const t of types) {
            const cls = hoaTypeToClass(t);
            if (cls) sp.classList.add(cls);
          }
        }

        starsBlock.appendChild(sp);
      }
    }
    starsDiv.appendChild(starsBlock);

    // 3 div direct children: title / labels / stars
    box.appendChild(title);
    box.appendChild(labelsDiv);
    box.appendChild(starsDiv);

    housesEl.appendChild(box);
  }
}
