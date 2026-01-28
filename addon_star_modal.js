(() => {
  // ===== Config =====
  const STAR_TEXTS_URL = "./data/star_texts.json";
  const CONDITION_URL  = "./data/data_condition.csv";

  const HOA_TYPES = ["Hóa Lộc", "Hóa Quyền", "Hóa Khoa", "Hóa Kỵ"];

  let starTexts = {};
  let starHoaCaps = {};

  const norm = (s) => (s ?? "").toString().trim();

  function getNotesApi() {
    return window.TuviNotes || null;
  }

  const ZODIACS = ["Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu"];
  function extractZodiac(s) {
    const str = norm(s);
    for (const z of ZODIACS) {
      if (str.includes(z)) return z;
    }
    return "";
  }

  // Chuyển đổi Markdown đơn giản sang HTML
  function renderRichText(s) {
    if (!s) return "";
    let html = s.toString();

    // Escape HTML cơ bản
    html = html.replace(/&/g, "&amp;")
               .replace(/</g, "&lt;")
               .replace(/>/g, "&gt;");

    // Tiêu đề
    html = html.replace(/^### (.*$)/gim, '<h3 class="md-h3">$1</h3>');
    html = html.replace(/^#### (.*$)/gim, '<h4 class="md-h4">$1</h4>');
    
    // Chữ đậm
    html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    
    // Dấu chấm đầu dòng
    html = html.replace(/^\* (.*$)/gim, '<div class="md-li">• $1</div>');
    html = html.replace(/^• (.*$)/gim, '<div class="md-li">• $1</div>');

    // Xuống dòng
    html = html.replace(/\n/g, "<br>");

    return html;
  }

  function escapeHtml(s) {
    return (s ?? "").toString()
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;")
      .replace(/\n/g, "<br>");
  }

  function renderNoteBlock({ title, starKey, section, sectionKey, text }) {
    const has = (text || "").trim().length > 0;
    const safeTitle = title; 
    const safeText = has ? escapeHtml(text) : `<span class="note-block-empty">(chưa có ghi chú)</span>`;
    return `
      <div class="note-block" data-note-block="1" data-star="${starKey}" data-section="${section}" data-section-key="${sectionKey || ""}">
        <div class="note-block-head">
          <div class="note-block-title">${safeTitle}</div>
          <button class="note-edit-btn" type="button">Sửa</button>
        </div>
        <div class="note-block-body">${safeText}</div>
      </div>
    `;
  }

  async function fetchText(url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Không tải được: " + url);
    return await res.text();
  }

  async function fetchJSON(url) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Không tải được: " + url);
    return await res.json();
  }

  function detectKeys(row) {
    const keys = Object.keys(row || {});
    const lower = (k) => k.toLowerCase();
    const canKey = keys.find(k => lower(k).includes("can")) || keys[0];
    const locKey = keys.find(k => lower(k).includes("lộc") || lower(k).includes("loc"));
    const quyenKey = keys.find(k => lower(k).includes("quyền") || lower(k).includes("quyen"));
    const khoaKey = keys.find(k => lower(k).includes("khoa"));
    const kyKey = keys.find(k => lower(k).includes("kỵ") || lower(k).includes("ky"));
    return { canKey, locKey, quyenKey, khoaKey, kyKey };
  }

  function buildCapsFromConditionRows(rows) {
    if (!rows || !rows.length) return {};
    const { locKey, quyenKey, khoaKey, kyKey } = detectKeys(rows[0]);
    const caps = {};
    const add = (star, hoaType) => {
      const s = norm(star);
      if (!s) return;
      if (!caps[s]) caps[s] = new Set();
      caps[s].add(hoaType);
    };
    for (const r of rows) {
      if (locKey) add(r[locKey], "Hóa Lộc");
      if (quyenKey) add(r[quyenKey], "Hóa Quyền");
      if (khoaKey) add(r[khoaKey], "Hóa Khoa");
      if (kyKey) add(r[kyKey], "Hóa Kỵ");
    }
    return caps;
  }

  function closeModal() {
    const modal = document.getElementById("starModal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
  }

  function openModal(star, house, hoaTypesInHouse) {
    const modal = document.getElementById("starModal");
    const title = document.getElementById("modalTitle");
    const body = document.getElementById("modalBody");
    if (!modal || !title || !body) return;

    const s = norm(star);
    const h = norm(house);
    title.textContent = `${s} — Cung ${h}`;

    const info = starTexts?.[s] || {};
    const base = info.base || "(Chưa có nội dung tổng quan)";
    const hoaMap = info.hoa || {};
    const cungMap = info.cung || {};
    const houseZ = extractZodiac(h);
    const cungTxt = (houseZ && cungMap[houseZ]) ? cungMap[houseZ] : "";

    const notesApi = getNotesApi();
    const starKey = notesApi ? notesApi.normalizeStarKey(s) : s;
    const noteBase = notesApi ? notesApi.getNoteText(starKey, "base", "") : "";
    const noteCung = notesApi && houseZ ? notesApi.getNoteText(starKey, "cung", houseZ) : "";

    const allowedSet = starHoaCaps?.[s] ? starHoaCaps[s] : new Set(Object.keys(hoaMap || {}));
    const finalHoa = (hoaTypesInHouse || []).filter(ht => allowedSet.has(ht));

    let html = "";

    // 1. Cung vị
    if (cungTxt) {
      html += `
        <div class="modal-section">
          <h3>Cung vị tại ${houseZ || h}</h3>
          <div class="rich-content">${renderRichText(cungTxt)}</div>
        </div>
        ${renderNoteBlock({
          title: `Ghi chú Cung vị (${houseZ || h})`,
          starKey, section: "cung", sectionKey: houseZ || "", text: noteCung
        })}
      `;
    }

    // 2. Tứ hóa
    if (finalHoa.length > 0) {
      html += `<div class="modal-section"><h3>Tứ hóa tại cung</h3><div>`;
      finalHoa.forEach(ht => {
        html += `<span class="modal-chip">${ht}</span>`;
      });
      html += `</div></div>`;

      for (const ht of HOA_TYPES) {
        if (!finalHoa.includes(ht)) continue;
        const txt = hoaMap?.[ht] || `(Chưa có nội dung ${ht})`;
        const noteHoa = notesApi ? notesApi.getNoteText(starKey, "hoa", ht) : "";
        html += `
          <div class="modal-section">
            <h3>${ht}</h3>
            <div class="rich-content">${renderRichText(txt)}</div>
          </div>
          ${renderNoteBlock({
            title: `Ghi chú — ${ht}`,
            starKey, section: "hoa", sectionKey: ht, text: noteHoa
          })}
        `;
      }
    }

    // 3. Tổng quan
    html += `
      <div class="modal-section">
        <h3>Tổng quan</h3>
        <div class="rich-content">${renderRichText(base)}</div>
      </div>
      ${renderNoteBlock({
        title: `Ghi chú Tổng quan`,
        starKey, section: "base", sectionKey: "", text: noteBase
      })}
    `;

    body.innerHTML = html;

    const btnNB = document.getElementById("btnOpenNotebook");
    if (btnNB) {
      btnNB.dataset.star = starKey;
      btnNB.dataset.houseZ = houseZ || "";
      btnNB.dataset.hoa = (finalHoa && finalHoa.length) ? finalHoa[0] : "";
    }

    modal.classList.remove("hidden");
    modal.setAttribute("aria-hidden", "false");
  }

  function getHouseFromBox(box) {
    const t = box.querySelector(".house-title");
    return norm(t?.textContent);
  }

  function getHoaTypesFromBox(box) {
    const divs = box.querySelectorAll(":scope > div");
    if (divs.length < 2) return [];
    const labelsDiv = divs[1];
    const spans = labelsDiv.querySelectorAll("span.badge");
    const types = new Set();
    for (const sp of spans) {
      const txt = norm(sp.textContent);
      for (const ht of HOA_TYPES) {
        if (txt.startsWith(ht)) { types.add(ht); break; }
      }
    }
    return Array.from(types);
  }

  function decorateChartOnce() {
    const chart = document.getElementById("houses");
    if (!chart) return;
    const boxes = chart.querySelectorAll(".house");
    boxes.forEach(box => {
      const house = getHouseFromBox(box);
      const divs = box.querySelectorAll(":scope > div");
      if (divs.length < 3) return;
      const starsDiv = divs[2];
      const starSpans = starsDiv.querySelectorAll("span.badge");
      starSpans.forEach(sp => {
        if (sp.classList.contains("star-click")) return;
        const star = norm(sp.textContent);
        if (!star || star.startsWith("(")) return;
        sp.classList.add("star-click");
        sp.dataset.star = star;
        sp.dataset.house = house;
      });
    });
  }

  function attachChartListeners() {
    const chart = document.getElementById("houses");
    if (!chart) return;
    chart.addEventListener("click", (e) => {
      const el = e.target.closest(".star-click");
      if (!el) return;
      const star = el.dataset.star;
      const house = el.dataset.house;
      const box = el.closest(".house");
      const hoaTypes = getHoaTypesFromBox(box);
      openModal(star, house, hoaTypes);
    });
  }

  function attachModalListeners() {
    document.getElementById("modalClose")?.addEventListener("click", closeModal);
    document.getElementById("modalX")?.addEventListener("click", closeModal);
    
    document.getElementById("btnOpenNotebook")?.addEventListener("click", () => {
      const api = getNotesApi();
      const btn = document.getElementById("btnOpenNotebook");
      if (!api || !btn) return;
      const starKey = btn.dataset.star;
      const houseZ = btn.dataset.houseZ;
      const hoaHint = btn.dataset.hoa;
      let scope = "base", scopeKey = "";
      if (HOA_TYPES.includes(hoaHint)) { scope = "hoa"; scopeKey = hoaHint; }
      else if (houseZ) { scope = "cung"; scopeKey = houseZ; }
      api.openNotebookTo({ starKey, scope, scopeKey });
      closeModal();
    });

    document.getElementById("modalBody")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".note-edit-btn");
      const saveBtn = e.target.closest(".note-save-btn");
      const cancelBtn = e.target.closest(".note-cancel-btn");
      if (!btn && !saveBtn && !cancelBtn) return;
      const block = e.target.closest(".note-block");
      const starKey = block.dataset.star;
      const section = block.dataset.section;
      const sectionKey = block.dataset.sectionKey;
      const body = block.querySelector(".note-block-body");
      const api = getNotesApi();

      if (btn) {
        const current = api ? api.getNoteText(starKey, section, sectionKey) : "";
        body.innerHTML = `
          <textarea class="note-edit-area" rows="5">${current}</textarea>
          <div class="note-edit-actions">
            <button class="note-save-btn primary">Lưu</button>
            <button class="note-cancel-btn ghost">Hủy</button>
          </div>
        `;
      } else if (cancelBtn) {
        const current = api ? api.getNoteText(starKey, section, sectionKey) : "";
        body.innerHTML = current ? escapeHtml(current) : `<span class="note-block-empty">(chưa có ghi chú)</span>`;
      } else if (saveBtn) {
        const val = block.querySelector("textarea").value;
        if (api) api.setNoteText(starKey, section, sectionKey, val);
        body.innerHTML = val ? escapeHtml(val) : `<span class="note-block-empty">(chưa có ghi chú)</span>`;
      }
    });
  }

  async function initData() {
    try { starTexts = await fetchJSON(STAR_TEXTS_URL); } catch (e) { starTexts = {}; }
    try {
      const csv = await fetchText(CONDITION_URL);
      const lines = csv.trim().split(/\r?\n/);
      const header = lines[0].split(",").map(s => s.trim());
      const rows = lines.slice(1).map(l => {
        const cols = l.split(",");
        const obj = {};
        header.forEach((h, i) => obj[h] = cols[i]?.trim());
        return obj;
      });
      starHoaCaps = buildCapsFromConditionRows(rows);
    } catch (e) { starHoaCaps = {}; }
  }

  async function boot() {
    await initData();
    decorateChartOnce();
    attachChartListeners();
    attachModalListeners();
    new MutationObserver(() => decorateChartOnce()).observe(document.getElementById("houses"), { childList: true, subtree: true });
  }

  boot();
})();
