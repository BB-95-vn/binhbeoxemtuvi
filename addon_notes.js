(() => {
  // ===== Global overlay notes (not tied to any person/chart/date) =====
  const NOTES_KEY = "tuvi_notes_v1";

  const HOA_TYPES = ["Hóa Lộc", "Hóa Quyền", "Hóa Khoa", "Hóa Kỵ"];
  const ZODIACS = ["Tý","Sửu","Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi"];

  // alias to keep keys consistent with the rest of the project
  const STAR_ALIASES = {
    "Quang Ân": "Ân Quang",
    "Tả Phụ": "Tả Phù",
  };

  const norm = (s) => (s ?? "").toString().trim().replace(/\s+/g, " ");

  function normalizeStarKey(raw) {
    let s = norm(raw);
    if (STAR_ALIASES[s]) s = STAR_ALIASES[s];
    return s;
  }

  function loadDB() {
    try {
      const parsed = JSON.parse(localStorage.getItem(NOTES_KEY) || "");
      if (parsed && typeof parsed === "object" && parsed.stars) return parsed;
    } catch {}
    return { version: 1, stars: {} };
  }

  function saveDB(db) {
    localStorage.setItem(NOTES_KEY, JSON.stringify(db));
    window.dispatchEvent(new CustomEvent("tuvi-notes-changed", { detail: { key: NOTES_KEY } }));
  }

  function ensureStar(db, starKey) {
    const k = normalizeStarKey(starKey);
    if (!db.stars[k]) db.stars[k] = { base: "", hoa: {}, cung: {} };
    if (!db.stars[k].hoa) db.stars[k].hoa = {};
    if (!db.stars[k].cung) db.stars[k].cung = {};
    return db.stars[k];
  }

  function getNoteText(starKey, section, sectionKey) {
    const db = loadDB();
    const s = ensureStar(db, starKey);
    if (section === "base") return s.base || "";
    if (section === "hoa") return (s.hoa || {})[sectionKey] || "";
    if (section === "cung") return (s.cung || {})[sectionKey] || "";
    return "";
  }

  function setNoteText(starKey, section, sectionKey, value) {
    const db = loadDB();
    const s = ensureStar(db, starKey);
    const v = (value ?? "").toString();
    if (section === "base") s.base = v;
    if (section === "hoa") s.hoa[sectionKey] = v;
    if (section === "cung") s.cung[sectionKey] = v;
    saveDB(db);
  }

  function deleteNote(starKey, section, sectionKey) {
    const db = loadDB();
    const k = normalizeStarKey(starKey);
    if (!db.stars[k]) return;
    if (section === "base") db.stars[k].base = "";
    if (section === "hoa" && db.stars[k].hoa) delete db.stars[k].hoa[sectionKey];
    if (section === "cung" && db.stars[k].cung) delete db.stars[k].cung[sectionKey];
    saveDB(db);
  }

  function countStarNotes(starEntry) {
    if (!starEntry) return 0;
    let c = 0;
    if ((starEntry.base || "").trim()) c++;
    for (const k of Object.keys(starEntry.hoa || {})) if ((starEntry.hoa[k] || "").trim()) c++;
    for (const k of Object.keys(starEntry.cung || {})) if ((starEntry.cung[k] || "").trim()) c++;
    return c;
  }

  function exportDB() {
    const db = loadDB();
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const ts = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const name = `tuvi_notes_backup_${ts.getFullYear()}${pad(ts.getMonth()+1)}${pad(ts.getDate())}_${pad(ts.getHours())}${pad(ts.getMinutes())}.json`;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function mergeImport(current, incoming) {
    const out = current || { version: 1, stars: {} };
    if (!out.stars) out.stars = {};
    const incStars = (incoming && incoming.stars) ? incoming.stars : {};
    for (const rawStar of Object.keys(incStars)) {
      const starKey = normalizeStarKey(rawStar);
      const entry = incStars[rawStar] || {};
      if (!out.stars[starKey]) out.stars[starKey] = { base: "", hoa: {}, cung: {} };
      if (typeof entry.base === "string" && entry.base.trim()) {
        // overwrite base if incoming non-empty
        out.stars[starKey].base = entry.base;
      }
      if (entry.hoa && typeof entry.hoa === "object") {
        out.stars[starKey].hoa = out.stars[starKey].hoa || {};
        for (const k of Object.keys(entry.hoa)) {
          if (typeof entry.hoa[k] === "string" && entry.hoa[k].trim()) out.stars[starKey].hoa[k] = entry.hoa[k];
        }
      }
      if (entry.cung && typeof entry.cung === "object") {
        out.stars[starKey].cung = out.stars[starKey].cung || {};
        for (const k of Object.keys(entry.cung)) {
          if (typeof entry.cung[k] === "string" && entry.cung[k].trim()) out.stars[starKey].cung[k] = entry.cung[k];
        }
      }
    }
    out.version = 1;
    return out;
  }

  async function importFromFile(file) {
    const text = await file.text();
    const incoming = JSON.parse(text);
    const current = loadDB();
    const merged = mergeImport(current, incoming);
    saveDB(merged);
  }

  // ===== Notebook UI =====
  let selectedStar = "";

  function escapeHtml(s) {
    return (s ?? "")
      .toString()
      .replaceAll("&","&amp;")
      .replaceAll("<","&lt;")
      .replaceAll(">","&gt;")
      .replaceAll('"',"&quot;")
      .replaceAll("'","&#039;");
  }

  function getAllStarsWithNotes(db) {
    const stars = [];
    for (const k of Object.keys(db.stars || {})) {
      const entry = db.stars[k];
      const cnt = countStarNotes(entry);
      if (cnt > 0) stars.push({ star: k, cnt });
    }
    stars.sort((a,b) => a.star.localeCompare(b.star, "vi"));
    return stars;
  }

  function searchMatches(starEntry, q) {
    const query = q.toLowerCase();
    if (!query) return true;
    const parts = [];
    if (starEntry.base) parts.push(starEntry.base);
    for (const k of Object.keys(starEntry.hoa || {})) parts.push(`${k}: ${starEntry.hoa[k]}`);
    for (const k of Object.keys(starEntry.cung || {})) parts.push(`${k}: ${starEntry.cung[k]}`);
    return parts.join("\n").toLowerCase().includes(query);
  }

  function renderNotesList() {
    const listEl = document.getElementById("notesList");
    if (!listEl) return;
    const q = norm(document.getElementById("notesSearch")?.value).toLowerCase();
    const db = loadDB();
    const all = getAllStarsWithNotes(db);

    const filtered = all.filter(({ star }) => {
      if (!q) return true;
      if (star.toLowerCase().includes(q)) return true;
      return searchMatches(db.stars[star], q);
    });

    if (!filtered.length) {
      listEl.innerHTML = `<div class="notes-item"><div class="notes-item-title">(Chưa có ghi chú)</div><div class="notes-item-meta">Hãy click sao trong lá số để thêm note.</div></div>`;
      return;
    }

    listEl.innerHTML = filtered.map(({ star, cnt }) => {
      const active = (normalizeStarKey(star) === normalizeStarKey(selectedStar)) ? "active" : "";
      return `
        <div class="notes-item ${active}" data-star="${escapeHtml(star)}">
          <div class="notes-item-title">${escapeHtml(star)}</div>
          <div class="notes-item-meta">${cnt} mục ghi chú</div>
        </div>
      `;
    }).join("");
  }

  function scopeKeyOptions(scope) {
    if (scope === "hoa") return HOA_TYPES;
    if (scope === "cung") return ZODIACS;
    return [""];
  }

  function renderScopeKeySelect() {
    const scope = document.getElementById("notesScope")?.value || "base";
    const sel = document.getElementById("notesScopeKey");
    if (!sel) return;
    const opts = scopeKeyOptions(scope);
    sel.innerHTML = opts.map(o => `<option value="${escapeHtml(o)}">${escapeHtml(o || "-")}</option>`).join("");
    sel.disabled = (scope === "base");
  }

  function updateEditor() {
    const titleEl = document.getElementById("notesEditorTitle");
    const textarea = document.getElementById("notesTextarea");
    if (!titleEl || !textarea) return;

    if (!selectedStar) {
      titleEl.textContent = "Chọn một sao để xem/sửa ghi chú";
      textarea.value = "";
      textarea.disabled = true;
      document.getElementById("btnNotesSave").disabled = true;
      document.getElementById("btnNotesDelete").disabled = true;
      return;
    }

    textarea.disabled = false;
    document.getElementById("btnNotesSave").disabled = false;
    document.getElementById("btnNotesDelete").disabled = false;

    const scope = document.getElementById("notesScope")?.value || "base";
    const scopeKey = document.getElementById("notesScopeKey")?.value || "";
    titleEl.textContent = `Ghi chú: ${selectedStar}`;
    textarea.value = getNoteText(selectedStar, scope, scopeKey);
  }

  function saveFromEditor() {
    if (!selectedStar) return;
    const scope = document.getElementById("notesScope")?.value || "base";
    const scopeKey = document.getElementById("notesScopeKey")?.value || "";
    const textarea = document.getElementById("notesTextarea");
    setNoteText(selectedStar, scope, scopeKey, textarea.value);
  }

  function deleteFromEditor() {
    if (!selectedStar) return;
    const scope = document.getElementById("notesScope")?.value || "base";
    const scopeKey = document.getElementById("notesScopeKey")?.value || "";
    deleteNote(selectedStar, scope, scopeKey);
    const textarea = document.getElementById("notesTextarea");
    textarea.value = "";
  }



  function openNotebookTo({ starKey, scope = "base", scopeKey = "" } = {}) {
    const sectionEl = document.getElementById("notesSection");
    if (!sectionEl) return;

    const sKey = normalizeStarKey(starKey || "");
    if (!sKey) return;

    // Put the star name into search to make it easy to find in the list
    const searchEl = document.getElementById("notesSearch");
    if (searchEl) {
      searchEl.value = sKey;
    }

    // Select star
    selectedStar = sKey;

    // Set scope
    const scopeSel = document.getElementById("notesScope");
    if (scopeSel) {
      scopeSel.value = scope || "base";
    }
    renderScopeKeySelect();

    // Set scope key if applicable
    const keySel = document.getElementById("notesScopeKey");
    if (keySel) {
      const wanted = (scopeKey || "");
      if (wanted) {
        // ensure option exists
        const opts = Array.from(keySel.options).map(o => o.value);
        if (opts.includes(wanted)) keySel.value = wanted;
      }
    }

    renderNotesList();
    updateEditor();

    // Scroll into view and focus editor
    sectionEl.scrollIntoView({ behavior: "smooth", block: "start" });
    requestAnimationFrame(() => {
      const ta = document.getElementById("notesTextarea");
      if (ta) {
        ta.focus({ preventScroll: true });
        // move caret to end
        const v = ta.value || "";
        try {
          ta.setSelectionRange(v.length, v.length);
        } catch (e) {}
      }
    });
  }
  function attachNotebookUI() {
    const listEl = document.getElementById("notesList");
    const searchEl = document.getElementById("notesSearch");

    searchEl?.addEventListener("input", () => {
      renderNotesList();
    });

    listEl?.addEventListener("click", (e) => {
      const item = e.target.closest(".notes-item");
      if (!item) return;
      const star = norm(item.dataset.star) || norm(item.textContent);
      if (!star || star.startsWith("(")) return;
      selectedStar = normalizeStarKey(star);
      renderNotesList();
      updateEditor();
    });

    document.getElementById("notesScope")?.addEventListener("change", () => {
      renderScopeKeySelect();
      updateEditor();
    });

    document.getElementById("notesScopeKey")?.addEventListener("change", () => {
      updateEditor();
    });

    // autosave on typing (debounced)
    let t = null;
    document.getElementById("notesTextarea")?.addEventListener("input", () => {
      if (!selectedStar) return;
      clearTimeout(t);
      t = setTimeout(saveFromEditor, 450);
    });

    document.getElementById("btnNotesSave")?.addEventListener("click", () => {
      saveFromEditor();
    });

    document.getElementById("btnNotesDelete")?.addEventListener("click", () => {
      deleteFromEditor();
      renderNotesList();
    });

    document.getElementById("btnNotesExport")?.addEventListener("click", exportDB);

    const fileInput = document.getElementById("notesImportFile");
    document.getElementById("btnNotesImport")?.addEventListener("click", () => fileInput?.click());
    fileInput?.addEventListener("change", async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      try {
        await importFromFile(f);
      } catch (e) {
        alert("Import thất bại: " + (e?.message || e));
      } finally {
        fileInput.value = "";
      }
    });

    window.addEventListener("tuvi-notes-changed", () => {
      renderNotesList();
      updateEditor();
    });

    renderScopeKeySelect();
    renderNotesList();
    updateEditor();
  }

  // Expose minimal API for star modal / others
  window.TuviNotes = {
    NOTES_KEY,
    HOA_TYPES,
    ZODIACS,
    normalizeStarKey,
    loadDB,
    getNoteText,
    setNoteText,
    deleteNote,
    exportDB,
    importFromFile,
    openNotebookTo,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", attachNotebookUI);
  } else {
    attachNotebookUI();
  }
})();
