let _cache = null;

function stripBOM(s) {
  return (s || "").replace(/^\uFEFF/, "");
}

function parseCSVLine(line) {
  // CSV trong project hiện tại không có dấu phẩy trong ngoặc kép.
  // Nếu sau này có, ta sẽ thay parser.
  return stripBOM(line).split(",");
}

async function tryFetch(path) {
  const res = await fetch(path);
  if (!res.ok) return null;
  return await res.text();
}

async function fetchTextWithFallback(paths) {
  for (const p of paths) {
    const t = await tryFetch(p);
    if (t) return t;
  }
  return null;
}

function parseAmlichCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = parseCSVLine(lines[0]).map((h) => stripBOM(h));
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));

  const byDuong = new Map(); // key: YYYY-MM-DD
  const byAmKey = new Map(); // key: am_key (d-m-y-leap)

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    const duong = cols[idx["duong"]];
    const am_key = cols[idx["am_key"]];
    if (duong) byDuong.set(duong, cols);
    if (am_key) byAmKey.set(am_key, cols);
  }

  return { header, idx, byDuong, byAmKey };
}

function parseTuHoaFromConditionCSV(text) {
  if (!text) return {};
  const lines = stripBOM(text).trim().split(/\r?\n/);
  const rows = lines.map((l) => parseCSVLine(l));

  let start = -1;
  for (let i = 0; i < rows.length; i++) {
    if (((rows[i][0] || "").trim()) === "Can") {
      start = i;
      break;
    }
  }
  if (start < 0) return {};

  const map = {};
  for (let i = start + 1; i < rows.length; i++) {
    const can = (rows[i][0] || "").trim();
    if (!can) break;
    map[can] = {
      "Hóa Lộc": (rows[i][1] || "").trim(),
      "Hóa Quyền": (rows[i][2] || "").trim(),
      "Hóa Khoa": (rows[i][3] || "").trim(),
      "Hóa Kỵ": (rows[i][4] || "").trim(),
    };
  }

  return map;
}

function parseSolarTermsCSV(text) {
  if (!text) return { solarTermsByTZ: {}, tzList: [] };

  const lines = stripBOM(text).trim().split(/\r?\n/);
  const header = parseCSVLine(lines[0]).map((h) => stripBOM(h));
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));

  const byTZ = {};
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    const tz = (cols[idx["timezone"]] || "").trim();
    if (!tz) continue;
    if (!byTZ[tz]) byTZ[tz] = [];

    const obj = {};
    for (const h of header) obj[h] = cols[idx[h]];
    byTZ[tz].push(obj);
  }

  for (const tz of Object.keys(byTZ)) {
    byTZ[tz].sort((a, b) => {
      const ta = (a["datetime_local"] || a["date_local"] || "").toString();
      const tb = (b["datetime_local"] || b["date_local"] || "").toString();
      return ta.localeCompare(tb);
    });
  }

  return { solarTermsByTZ: byTZ, tzList: Object.keys(byTZ).sort((a, b) => a.localeCompare(b)) };
}

export async function getRules() {
  if (_cache) return _cache;

  // 1) amlich_normalized.csv
  let text = await fetchTextWithFallback(["./data/amlich_normalized.csv", "./amlich_normalized.csv"]);
  if (!text) {
    throw new Error(
      "Không tìm thấy amlich_normalized.csv. Hãy đảm bảo file nằm ở ./data/amlich_normalized.csv (khuyến nghị) hoặc ./amlich_normalized.csv"
    );
  }
  const am = parseAmlichCSV(text);

  // 2) data_condition.csv (tứ hoá)
  const condText = await fetchTextWithFallback(["./data/data_condition.csv", "./data_condition.csv"]);
  const tuHoaByCan = parseTuHoaFromConditionCSV(condText || "");

  // 3) solar terms csv (tháng tiết khí)
  const solarText = await fetchTextWithFallback([
    "./data/solar_terms_4zones_2000_2100_with_utc.csv",
    "./solar_terms_4zones_2000_2100_with_utc.csv",
  ]);
  const { solarTermsByTZ, tzList } = parseSolarTermsCSV(solarText || "");

  _cache = {
    ...am,
    tuHoaByCan,
    solarTermsByTZ,
    tzList,
  };

  return _cache;
}
