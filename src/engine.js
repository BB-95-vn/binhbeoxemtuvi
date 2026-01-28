import { getRules } from "./rules.js";

// ======================
// TỨ HÓA + THÁNG TIẾT KHÍ (port từ web tuhoá)
// ======================

// Các tiết khí khởi tháng (Dần -> Sửu)
// NOTE: term_key phải khớp với data/solar_terms_4zones_2000_2100_with_utc.csv
const SOLAR_MONTH_START_TERMS = [
  { key: "start_of_spring",       branch: "Dần" },
  // Dataset keys used in solar_terms_4zones_2000_2100_with_utc.csv
  // Kinh Trập = awakening_of_insects; Thanh Minh = pure_brightness
  { key: "awakening_of_insects", branch: "Mão" },
  { key: "pure_brightness",      branch: "Thìn" },
  { key: "start_of_summer",      branch: "Tỵ" },
  { key: "grain_in_ear",      branch: "Ngọ" },
  { key: "minor_heat",        branch: "Mùi" },
  { key: "start_of_autumn",      branch: "Thân" },
  { key: "white_dew",         branch: "Dậu" },
  { key: "cold_dew",          branch: "Tuất" },
  { key: "start_of_winter",      branch: "Hợi" },
  { key: "major_snow",        branch: "Tý" },
  { key: "minor_cold",        branch: "Sửu" },
];

// Map term_key -> tên Việt (24 tiết khí)
const TERM_VI_MAP = {
  start_of_spring: "Lập Xuân",
  spring_showers: "Vũ Thủy",
  // Some datasets use awakening_of_insects instead of insects_awaken
  insects_awaken: "Kinh Trập",
  awakening_of_insects: "Kinh Trập",
  vernal_equinox: "Xuân Phân",
  // Some datasets use pure_brightness instead of bright_clear
  bright_clear: "Thanh Minh",
  pure_brightness: "Thanh Minh",
  grain_rain: "Cốc Vũ",
  start_of_summer: "Lập Hạ",
  grain_buds: "Tiểu Mãn",
  grain_in_ear: "Mang Chủng",
  summer_solstice: "Hạ Chí",
  minor_heat: "Tiểu Thử",
  major_heat: "Đại Thử",
  start_of_autumn: "Lập Thu",
  limit_of_heat: "Xử Thử",
  white_dew: "Bạch Lộ",
  autumn_equinox: "Thu Phân",
  cold_dew: "Hàn Lộ",
  frost: "Sương Giáng",
  start_of_winter: "Lập Đông",
  minor_snow: "Tiểu Tuyết",
  major_snow: "Đại Tuyết",
  winter_solstice: "Đông Chí",
  minor_cold: "Tiểu Hàn",
  major_cold: "Đại Hàn",
};

function parseDateTimeLocal(datetimeLocal) {
  // datetime_local: "YYYY-MM-DD HH:MM:SS" (theo múi giờ của file)
  const s = (datetimeLocal || "").trim();
  if (!s) return null;
  // JS Date parse tốt hơn với dạng ISO
  return new Date(s.replace(" ", "T"));
}

function getNearestSolarTerm(rules, tz, isoViewDate) {
  // Danh sách tiết khí theo timezone
  const list = (rules && rules.solarTermsByTZ && rules.solarTermsByTZ[tz]) || [];
  if (!list.length) return null;
  // lấy cuối ngày để không bị lệch khi tiết khí xảy ra trong ngày
  const viewEnd = new Date(`${isoViewDate}T23:59:59`);
  let bestRow = null;
  let bestTime = -Infinity;
  for (const row of list) {
    const dt = parseDateTimeLocal(row.datetime_local);
    if (!dt) continue;
    const t = dt.getTime();
    if (t <= viewEnd.getTime() && t > bestTime) {
      bestTime = t;
      bestRow = row;
    }
  }
  if (!bestRow) return null;
  const viName = TERM_VI_MAP[bestRow.term_key] || bestRow.term_name || bestRow.term_key;
  return {
    term_key: bestRow.term_key,
    term_name: bestRow.term_name,
    term_name_vi: viName,
    datetime_local: bestRow.datetime_local,
    tz,
  };
}
const SOLAR_MONTH_START_KEYS = new Set(SOLAR_MONTH_START_TERMS.map(x => x.key));

const BRANCHES_SOLAR_MONTH = ["Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu"];

// Đối / Nhị hợp / Tam hợp (theo Địa Chi)
const DOI_CUNG = {
  "Tý":"Ngọ","Sửu":"Mùi","Dần":"Thân","Mão":"Dậu","Thìn":"Tuất","Tỵ":"Hợi",
  "Ngọ":"Tý","Mùi":"Sửu","Thân":"Dần","Dậu":"Mão","Tuất":"Thìn","Hợi":"Tỵ"
};
const NHI_HOP = {
  "Tý":"Sửu","Sửu":"Tý","Dần":"Hợi","Hợi":"Dần","Mão":"Tuất","Tuất":"Mão",
  "Thìn":"Dậu","Dậu":"Thìn","Tỵ":"Thân","Thân":"Tỵ","Ngọ":"Mùi","Mùi":"Ngọ"
};
const TAM_HOP = {
  "Tý":["Thân","Thìn"],
  "Sửu":["Tỵ","Dậu"],
  "Dần":["Ngọ","Tuất"],
  "Mão":["Hợi","Mùi"],
  "Thìn":["Tý","Thân"],
  "Tỵ":["Sửu","Dậu"],
  "Ngọ":["Dần","Tuất"],
  "Mùi":["Mão","Hợi"],
  "Thân":["Tý","Thìn"],
  "Dậu":["Sửu","Tỵ"],
  "Tuất":["Dần","Ngọ"],
  "Hợi":["Mão","Mùi"]
};

function normStarName(s) {
  return (s || "")
    .toString()
    .trim()
    .toUpperCase();
}

// Quy ước tháng tiết khí: nếu tiết xảy ra sau một "giờ cắt" (mặc định 13:00)
// thì tính sang ngày hôm sau. Nếu cutoffHour >= 24 hoặc null/undefined: KHÔNG dịch ngày.
function parseLocalStartDateWithCutoff(row, cutoffHour = 13) {
  // Hỗ trợ cả:
  // - row object: { datetime_local, date_local } (cũ)
  // - row object: { start_iso_local, startISO, datetime, startISO } (mới)
  // - string ISO/datetime được truyền trực tiếp
  const isStringInput = (typeof row === 'string');
  const dtStr = (
    isStringInput
      ? row
      : (row?.datetime_local || row?.start_iso_local || row?.startISO || row?.datetime || "")
  ).toString().trim();
  const dStr = (
    isStringInput ? "" : (row?.date_local || row?.date || "")
  ).toString().trim();
  let dt = null;

  if (dtStr) {
    dt = new Date(dtStr);
    if (isNaN(dt)) {
      const m = dtStr.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/);
      if (m) dt = new Date(`${m[1]}T${m[2]}:${m[3]}:00`);
    }
  }

  if (!dt || isNaN(dt)) {
    if (!dStr) return null;
    dt = new Date(dStr + "T00:00:00");
    if (isNaN(dt)) return null;
  }

  // Không áp dụng quy ước dịch ngày
  if (cutoffHour == null || cutoffHour >= 24) {
    dt.setHours(0, 0, 0, 0);
    return dt;
  }

  const hour = dt.getHours();
  if (hour >= cutoffHour) {
    const shifted = new Date(dt);
    shifted.setDate(shifted.getDate() + 1);
    shifted.setHours(0, 0, 0, 0);
    return shifted;
  }

  dt.setHours(0, 0, 0, 0);
  return dt;
}


/**
 * Compute YEAR heavenly stem/earthly branch by *solar-term year* (starts at Lập Xuân),
 * which matches the app's "xét theo khí tiết" convention.
 */
function getSolarYearCanChiByLapXuan(rules, tz, year, month, day, cutoffHour = 13) {
  const iso = `${year}-${pad2(month)}-${pad2(day)}`;
  const viewDate = new Date(`${iso}T00:00:00`);

  const terms = (rules && rules.solarTermsByTZ && rules.solarTermsByTZ[tz]) || [];
  const lapKeys = new Set(["start_spring", "start_of_spring"]);

  let lap = terms.find(r => r && r.year === year && lapKeys.has(r.term_key));
  if (!lap) {
    lap = terms.find(r => r && r.year === year && (r.term_vi === "Lập Xuân" || r.term_en === "Start of Spring"));
  }

  let effectiveYear = year;
  if (lap && lap.start_iso_local) {
    const lapStart = parseLocalStartDateWithCutoff(lap.start_iso_local, cutoffHour);
    if (viewDate < lapStart) effectiveYear = year - 1;
  } else {
    // Fallback: approximate Lập Xuân around Feb 4
    const approxLap = new Date(`${year}-02-04T00:00:00`);
    if (viewDate < approxLap) effectiveYear = year - 1;
  }

  // 1984 is Giáp Tý (start point in the 60-year cycle)
  const baseYear = 1984;
  const delta = effectiveYear - baseYear;
  const stemIdx0 = ((delta % 10) + 10) % 10; // 0..9
  const chiIdx0  = ((delta % 12) + 12) % 12; // 0..11

  const stem = STEMS_ORDER[stemIdx0 + 1];
  const chi  = CHI_NAMES[chiIdx0];

  return { stem, chi, effectiveYear };
}

/**
 * Compute YEAR heavenly stem/earthly branch by *Gregorian year number only* (NO Lập Xuân cutoff).
 * This is used for “năm xem hạn” when the user explicitly chooses a year like 2025 (Ất Tỵ),
 * regardless of which date (day/month) they are looking at.
 */
function getYearCanChiByNumber(year) {
  const baseYear = 1984; // Giáp Tý
  const delta = year - baseYear;
  const stemIdx0 = ((delta % 10) + 10) % 10;
  const chiIdx0 = ((delta % 12) + 12) % 12;
  return {
    stem: STEM_NAMES[stemIdx0],
    chi: CHI_NAMES[chiIdx0],
    effectiveYear: year,
  };
}

function parseISODateUTC(iso) {
  const m = /^\s*(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return null;
  const y = parseInt(m[1], 10);
  const mo = parseInt(m[2], 10);
  const d = parseInt(m[3], 10);
  return new Date(Date.UTC(y, mo - 1, d));
}

function getActiveSolarMonth(rules, tz, isoDate, applyCutoff13 = true) {
  // Compare by ISO date (YYYY-MM-DD) to avoid timezone & browser Date parsing quirks.
  const viewISO = String(isoDate || "").slice(0, 10);
  const dUTC = parseISODateUTC(viewISO);
  if (!dUTC) throw new Error("Ngày không hợp lệ.");

  const year = dUTC.getUTCFullYear();
  const rows = (rules.solarTermsByTZ && rules.solarTermsByTZ[tz]) ? rules.solarTermsByTZ[tz] : [];
  if (!rows.length) throw new Error("Không có dữ liệu tiết khí cho timezone này.");

  const candidates = rows
    .filter(r => {
      const y = parseInt(r.year, 10);
      if (!(y === year || y === year - 1)) return false;
      return SOLAR_MONTH_START_KEYS.has((r.term_key || "").toString().trim());
    })
    .map(r => {
      const dt = parseLocalStartDateWithCutoff(r, applyCutoff13 ? 13 : 24);
      const startISO = dt ? toISODateString(dt) : null;
      return { r, dt, startISO };
    })
    .filter(x => x.startISO);

  // Sort by start date (string sort is safe for YYYY-MM-DD)
  candidates.sort((a, b) => (a.startISO < b.startISO ? -1 : a.startISO > b.startISO ? 1 : 0));

  let active = null;
  for (const c of candidates) {
    if (c.startISO <= viewISO) active = c;
    else break;
  }
  if (!active) active = candidates[candidates.length - 1] || null;
  if (!active) throw new Error("Không tìm thấy tiết khí khởi tháng.");

  const startUTC = parseISODateUTC(active.startISO);
  const dayIndex = startUTC ? Math.floor((dUTC - startUTC) / (24 * 3600 * 1000)) + 1 : 1;
  const def = SOLAR_MONTH_START_TERMS.find(x => x.key === (active.r.term_key || "").toString().trim());
  const monthBranch = def?.branch || null;

  return {
    year,
    startISO: active.startISO,
    dayIndexInSolarMonth: dayIndex,
    monthBranch,
    termKey: (active.r.term_key || "").toString().trim(),
  };
}

function toISODateString(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function buildSolarMonthsCanChi(yearStem) {
  // Can tháng Dần suy từ can năm
  const danStem = danMonthStemFromYearStem(yearStem);
  const danStemIdx = STEM_TO_INDEX[danStem];
  const out = [];
  for (let k = 0; k < 12; k++) {
    const stemIdx = ((danStemIdx - 1 + k) % 10) + 1;
    out.push(`${STEMS_ORDER[stemIdx]} ${BRANCHES_SOLAR_MONTH[k]}`);
  }
  return out;
}

function getSolarMonthCanChiForDate(activeSolarMonth, months12) {
  const idx = BRANCHES_SOLAR_MONTH.indexOf(activeSolarMonth.monthBranch);
  if (idx < 0) throw new Error("Không xác định được chi tháng tiết khí từ tiết khí.");
  return months12[idx];
}

function getStemFromCanChiMonth(canChi) {
  return (canChi || "").toString().trim().split(/\s+/)[0] || "";
}

function computeHoaCoreDetailedByCan(rules, can, houses) {
  const map = rules.tuHoaByCan?.[can];
  if (!map) throw new Error(`Không có dữ liệu tứ hoá cho can ${can}`);

  const out = {};
  for (const [hoaType, starName] of Object.entries(map)) {
    const target = normStarName(starName);
    const hit = [];
    for (let pos = 1; pos <= 12; pos++) {
      const list = houses[pos]?.stars || [];
      if (list.some(s => normStarName(s.name) === target)) hit.push(pos);
    }
    out[hoaType] = { star: (starName || "").toString().trim(), corePos: hit };
  }
  return out;
}

// Tính danh sách 4 sao Lưu Hóa (Lưu Hóa Lộc/Quyền/Khoa/Kỵ) theo CAN năm
// để debug/đối chiếu. Hàm này KHÔNG thay đổi (mutate) houses.
function computeLuuTuHoaStarsPreview(rules, can, houses) {
  if (!rules || !can || !houses) return [];
  let core;
  try {
    core = computeHoaCoreDetailedByCan(rules, can, houses);
  } catch {
    return [];
  }
  const out = [];
  const MAP = {
    loc: "L. Hóa Lộc",
    quyen: "L. Hóa Quyền",
    khoa: "L. Hóa Khoa",
    ky: "L. Hóa Kỵ",
  };
  for (const [hoaType, info] of Object.entries(core)) {
    const label = MAP[hoaType] || `L. ${hoaType}`;
    const corePos = info?.corePos || [];
    for (const pos of corePos) {
      out.push({
        name: label,
        type: "luu_tu_hoa",
        pos,
        shortLabel: label,
        isLuu: true,
        hoaType,
        baseStar: info?.star || "",
      });
    }
  }
  return out;
}

function propagateHoaByDiaChiPosDetailed(hoaCoreDetailed) {
  const out = {};
  for (const [hoaType, coreObj] of Object.entries(hoaCoreDetailed)) {
    const corePos = coreObj?.corePos || [];
    const coreSet = new Set(corePos);
    const doiSet = new Set();
    const nhiSet = new Set();
    const tamSet = new Set();

    for (const pos of coreSet) {
      const chi = ZODIAC_HOUSE[pos];
      const doi = DOI_CUNG[chi];
      if (doi) doiSet.add(chiToHouseIndex(doi));
      const nhi = NHI_HOP[chi];
      if (nhi) nhiSet.add(chiToHouseIndex(nhi));
      const tam = TAM_HOP[chi] || [];
      for (const t of tam) tamSet.add(chiToHouseIndex(t));
    }

    out[hoaType] = { star: coreObj?.star || "", core: coreSet, doi: doiSet, nhi: nhiSet, tam: tamSet };
  }
  return out;
}

function buildHoaStarsByPos(spread, srcLabel) {
  const byPos = {};
  for (let pos = 1; pos <= 12; pos++) byPos[pos] = [];

  const add = (p, hoaType, rel, star) => {
    byPos[p].push({ hoaType, src: srcLabel, rel, star: (star || "").toString().trim() });
  };

  for (const [hoaType, src] of Object.entries(spread || {})) {
    const star = src?.star || "";
    for (const p of (src.core || [])) add(p, hoaType, "tự", star);
    for (const p of (src.doi || [])) add(p, hoaType, "đối", star);
    for (const p of (src.nhi || [])) add(p, hoaType, "nhị", star);
    for (const p of (src.tam || [])) add(p, hoaType, "tam", star);
  }
  return byPos;
}

function buildBadgesByPos(spreadNam, spread2, label2 = "tiết") {
  const badges = {};
  for (let pos = 1; pos <= 12; pos++) badges[pos] = [];

  function add(spread, srcLabel) {
    for (const [hoaType, src] of Object.entries(spread)) {
      for (const p of src.core) badges[p].push(`${hoaType} (${srcLabel}, tự)`);
      for (const p of src.doi)  badges[p].push(`${hoaType} (${srcLabel}, đối)`);
      for (const p of src.nhi)  badges[p].push(`${hoaType} (${srcLabel}, nhị)`);
      for (const p of src.tam)  badges[p].push(`${hoaType} (${srcLabel}, tam)`);
    }
  }

  add(spreadNam, "năm");
  if (spread2) add(spread2, label2);
  return badges;
}

// Quy ước lá số của user: index 1 = cung Dần (góc trái dưới)
const ZODIAC_HOUSE = [
  null,
  "Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu"
];

// 0-based mapping: index 0..11 corresponds to positions 1..12 (Dần..Sửu)
// Used by some "lưu" star rules that compute (pos-1 + offset) % 12.
const POS_TO_BRANCH = ZODIAC_HOUSE.slice(1);

// Theo bacot.js: F[1..12] tên 12 cung chức năng
const FUNC_HOUSE = [
  null,
  "MỆNH","PHỤ MẪU","PHÚC ĐỨC","ĐIỀN TRẠCH","QUAN LỘC","GIAO HỮU",
  "THIÊN DI","TẬT ÁCH","TÀI BẠCH","TỬ NỮ","PHU THÊ","HUYNH ĐỆ"
];

// 12 cung Lưu (viết tắt theo yêu cầu: L.Mệnh, L.Phụ Mẫu, ...)
const LUU_HOUSE = [
  null,
  "L.Mệnh","L.Phụ Mẫu","L.Phúc Đức","L.Điền Trạch","L.Quan Lộc","L.Giao Hữu",
  "L.Thiên Di","L.Tật Ách","L.Tài Bạch","L.Tử Nữ","L.Phu Thê","L.Huynh Đệ"
];

// Địa Chi chuẩn hóa (index 0 = Tý ... 11 = Hợi)
const CHI_NAMES = ["Tý","Sửu","Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi"];

// Quy ước nhanh Địa Chi của năm (đang dùng NĂM ÂM lịch):
// kiểm tra: 2000 -> Canh Thìn, 2025 -> Ất Tỵ
function yearToChiName(year) {
  const idx = (year + 8) % 12; // 0=Tý
  return CHI_NAMES[idx];
}


const STEM_TO_INDEX = {
  "Giáp": 1, "Ất": 2, "Bính": 3, "Đinh": 4, "Mậu": 5,
  "Kỷ": 6, "Canh": 7, "Tân": 8, "Nhâm": 9, "Quý": 10
};

const STEMS_ORDER = [null, "Giáp","Ất","Bính","Đinh","Mậu","Kỷ","Canh","Tân","Nhâm","Quý"];

const CUC_NAME = {
  2: "Thủy Nhị Cục",
  3: "Mộc Tam Cục",
  4: "Kim Tứ Cục",
  5: "Thổ Ngũ Cục",
  6: "Hỏa Lục Cục",
};

function mod12_1based(x) {
  let r = x % 12;
  if (r <= 0) r += 12;
  return r;
}

// Wrap cung theo chuan 1..12 (1=Dan ... 12=Suu)
// Mot so doan code dung wrapHouseIndex1 nen can khai bao helper nay.
function wrapHouseIndex1(x) {
  return mod12_1based(x);
}


// Giờ Tý bắt đầu 23:00 (user chốt)
function hourToChiIndex(hour, minute = 0) {
  const h = hour + (minute || 0) / 60;

  if (h >= 23 || h < 1) return 1; // Tý
  if (h < 3) return 2;            // Sửu
  if (h < 5) return 3;            // Dần
  if (h < 7) return 4;            // Mão
  if (h < 9) return 5;            // Thìn
  if (h < 11) return 6;           // Tỵ
  if (h < 13) return 7;           // Ngọ
  if (h < 15) return 8;           // Mùi
  if (h < 17) return 9;           // Thân
  if (h < 19) return 10;          // Dậu
  if (h < 21) return 11;          // Tuất
  return 12;                      // Hợi
}

function pad2(n) { return String(n).padStart(2, "0"); }
function toISODate(y, m, d) { return `${y}-${pad2(m)}-${pad2(d)}`; }

function rowToLunar(rules, row) {
  const { idx } = rules;
  return {
    am_day: Number(row[idx["am_day"]]),
    am_month: Number(row[idx["am_month"]]),
    am_year: Number(row[idx["am_year"]]),
    am_leap: String(row[idx["am_leap"]]) === "1",
    duong: row[idx["duong"]],
    nam_can: row[idx["nam_can"]],
    nam_chi: row[idx["nam_chi"]],
    thang_can: row[idx["thang_can"]],
    thang_chi: row[idx["thang_chi"]],
    ngay_can: row[idx["ngay_can"]],
    ngay_chi: row[idx["ngay_chi"]],
  };
}

function stemIndexFromCSV(nam_can) {
  const key = (nam_can || "").trim();
  const idx = STEM_TO_INDEX[key];
  if (!idx) throw new Error(`Không map được nam_can="${nam_can}" sang index 1..10`);
  return idx;
}

// ===== CỤC (theo quy luật user chốt) =====
// Can dùng để tính Cục KHÔNG phải can năm trực tiếp.
// Quy trình:
// 1) lấy can năm âm (lunar.nam_can)
// 2) suy ra can THÁNG DẦN (tháng 1) của năm đó
// 3) từ can tháng Dần, tiến 1 can mỗi tháng để lấy can của "tháng ứng với cung Mệnh"
//    (vì quy ước nhà: 1=Dần tương ứng tháng 1, 2=Mão tương ứng tháng 2, ...)
// 4) dùng canIndex đó + menhIndex để tính cục bằng bảng timcuc

function danMonthStemFromYearStem(yearStem) {
  const s = (yearStem || "").trim();
  // Giáp/Kỷ -> Bính; Ất/Canh -> Mậu; Bính/Tân -> Canh; Đinh/Nhâm -> Nhâm; Mậu/Quý -> Giáp
  if (s === "Giáp" || s === "Kỷ") return "Bính";
  if (s === "Ất"  || s === "Canh") return "Mậu";
  if (s === "Bính"|| s === "Tân")  return "Canh";
  if (s === "Đinh"|| s === "Nhâm") return "Nhâm";
  if (s === "Mậu" || s === "Quý")  return "Giáp";
  throw new Error(`Không xác định được can tháng Dần từ can năm: ${yearStem}`);
}

function monthStemAtMenh(yearStem, menhIndex /* 1..12, 1=Dần */) {
  const danStem = danMonthStemFromYearStem(yearStem);
  const danIdx = STEM_TO_INDEX[danStem]; // 1..10
  const offset = Number(menhIndex) - 1;  // Dần=0 bước
  const idx = ((danIdx - 1 + offset) % 10) + 1;
  // trả về tên can
  return STEMS_ORDER[idx];
}

function canIndexForCuc(lunar, menhIndex) {
  const stem = monthStemAtMenh(lunar.nam_can, menhIndex);
  const idx = STEM_TO_INDEX[stem];
  if (!idx) throw new Error(`Không map được can dùng tính cục: ${stem}`);
  return { stem, idx };
}

// timcuc(l,t): l=canIndex(1..10) của "tháng ứng với cung Mệnh", t=menhIndex(1..12, 1=Dần)
function timCuc(canIndex, menhIndex) {
  let e;
  // Nhóm e đã xoay theo quy ước 1=Dần (không phải 1=Tý)
  // e=0: {11,12,5,6} ; e=1: {1,2,7,8} ; e=2: {3,4,9,10}
  if ([11, 12, 5, 6].includes(menhIndex)) e = 0;
  else if ([1, 2, 7, 8].includes(menhIndex)) e = 1;
  else e = 2;

  let i;
  if ([1, 2].includes(canIndex)) i = 1;
  else if ([3, 4].includes(canIndex)) i = 2;
  else if ([5, 6].includes(canIndex)) i = 3;
  else if ([7, 8].includes(canIndex)) i = 4;
  else i = 5;

  let n = e + i;
  if (n > 5) n -= 5;

  if (n === 1) return 4;
  if (n === 2) return 2;
  if (n === 3) return 6;
  if (n === 4) return 5;
  return 3;
}

// Il(cuc) trong bacot.js, nhưng viết lại clean: dùng lunarDay thay biến global n
function tuViPosFromDay(lunarDay, cuc) {
  let t = cuc - (lunarDay % cuc);
  if (lunarDay % cuc === 0) t = 0;

  const i = (lunarDay + t) / cuc;
  let e;
  if (t % 2 === 0) e = i + t;
  else e = i - t;

  if (e > 12) e -= 12;
  if (e < 1) e = mod12_1based(e + 12);
  return e;
}

function assign12FunctionalHouses(al, fl) {
  const result = Array(13).fill("");
  let rl = al;
  for (let O = 1; O <= 12; O++) {
    if (rl > 12) rl = 1;
    let name = FUNC_HOUSE[O];
    if (rl === fl) name = name + "-THÂN";
    result[rl] = name;
    rl++;
  }
  return result;
}


function assignLuuFunctionalHouses(startPos) {
  const result = Array(13).fill("");
  let rl = startPos;
  for (let O = 1; O <= 12; O++) {
    if (rl > 12) rl = 1;
    result[rl] = LUU_HOUSE[O];
    rl++;
  }
  return result;
}

// ===== THÁNG CAN-CHI THEO NĂM XÉT (Lưu niên) =====
// Quy luật user chốt:
// - Lấy "tháng Dần" của năm xét (can tháng Dần suy từ can năm xét)
// - Tính offset từ cung Mệnh -> cung Dần (theo chiều thuận như các lần trước)
// - Áp offset đó từ cung Lưu Mệnh để ra cung của tháng Dần
// - Các tháng tiếp theo đi thuận 1 cung mỗi tháng
const MONTH_BRANCHES = ["Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu"];

function assignViewYearMonthsCanChi(houses, menhIndex, luuMenhIndex, viewYearStem) {
  const offset = (1 - Number(menhIndex) + 12) % 12; // số bước từ Mệnh -> Dần (1)
  const danHouse = mod12_1based(Number(luuMenhIndex) + offset);

  const danStem = danMonthStemFromYearStem(viewYearStem);
  const danStemIdx = STEM_TO_INDEX[danStem];

  const byPos = {};
  for (let k = 0; k < 12; k++) {
    const pos = mod12_1based(danHouse + k);
    const branch = MONTH_BRANCHES[k];
    const stemIdx = ((danStemIdx - 1 + k) % 10) + 1;
    const stem = STEMS_ORDER[stemIdx];
    const label = `${stem} ${branch}`;

    // gắn vào từng cung (để render dễ)
    houses[pos].viewMonthCanChi = label;
    byPos[pos] = label;
  }

  return { offsetFromMenhToDan: offset, danHouse, danStem, byPos };
}

// ===== DAI VAN =====
// Tu cung Menh, moi cung 1 dai van:
// - Duong Nam, Am Nu: di THUAN
// - Am Nam, Duong Nu: di NGHICH
// Moi dai van la khoang: (cuc + 10*k) den (cuc + 10*k + 9)
function assignDaiVan(houses, menhIndex, cuc, dir) {
  const map = {};
  for (let k = 0; k < 12; k++) {
    const pos = mod12_1based(menhIndex + dir * k);
    const start = cuc + 10 * k;
    const end = start + 9;
    const label = String(start) + "-" + String(end);
    map[pos] = { start, end, label };
    if (houses[pos]) {
      houses[pos].daiVan = label;
      houses[pos].daiVanRange = { start, end };
    }
  }
  return map;
}

// ===== TIEU VAN =====
// Tuoi am = nam am xem - nam am sinh + 1
// Tim cung Dai Van co chua tuoi am.
// Nam dau tien cua Dai Van dong tai CHINH cung Dai Van.
// Sau do nhay theo offset (theo quy luật user):
// - Âm Nam, Dương Nữ: [0,18,19,18,17,16,15,14,13,12]
// - Dương Nam, Âm Nữ: [0,18,17,18,19,20,21,22,23,24]
function assignTieuVan(houses, daiVanByPos, ageAm, vongDir) {
  if (!Number.isFinite(ageAm)) return { ageAm };

  // tìm cung Đại Vận chứa tuổi
  let dvPos = null;
  let dvStart = null;
  let dvEnd = null;
  for (let pos = 1; pos <= 12; pos++) {
    const dv = daiVanByPos[pos];
    if (!dv) continue;
    if (ageAm >= dv.start && ageAm <= dv.end) {
      dvPos = pos;
      dvStart = dv.start;
      dvEnd = dv.end;
      break;
    }
  }
  if (!dvPos) return { ageAm, dvPos: null };

  const yearIndex = ageAm - dvStart + 1; // 1..10
  const groupDuongNamAmNu = (vongDir === +1);
  const offsets = groupDuongNamAmNu
    ? [0, 18, 17, 18, 19, 20, 21, 22, 23, 24]
    : [0, 18, 19, 18, 17, 16, 15, 14, 13, 12];

  const off = offsets[Math.min(Math.max(yearIndex, 1), 10) - 1] || 0;
  const tvPos = mod12_1based(dvPos + off);

  if (houses[tvPos]) {
    houses[tvPos].tieuVan = `T.Vận (${ageAm})`;
  }
  return { ageAm, dvPos, dvStart, dvEnd, yearIndex, tieuVanPos: tvPos };
}

// Bảng M/V/B/H/N đúng như bacot.js (1..12)
const RATE = {
  TU_VI:       ["", "M","V","B","V","M","M","V","B","N","V","B","M"],
  LIEM_TRINH:  ["", "M","N","V","H","B","M","M","B","V","H","B","V"],

  THIEN_DONG:  ["", "N","M","B","M","H","H","V","B","B","M","V","H"],
  VU_KHUC:     ["", "N","H","M","B","V","M","B","V","M","B","V","M"],
  THAI_DUONG:  ["", "V","M","V","V","M","B","N","N","H","H","H","H"],
  THIEN_CO:    ["", "V","V","M","B","M","H","B","V","M","B","M","H"],

  THIEN_PHU:   ["", "M","B","M","B","V","M","B","B","M","V","M","M"],
  THAI_AM:     ["", "N","H","N","H","H","B","B","V","V","M","M","M"],
  THAM_LANG:   ["", "B","B","M","H","V","M","B","B","M","H","V","M"],
  CU_MON:      ["", "M","M","B","B","V","H","M","M","H","V","V","H"],
  THIEN_TUONG: ["", "M","H","V","B","V","N","M","H","N","B","M","M"],
  THIEN_LUONG: ["", "M","M","V","H","M","V","H","B","V","H","M","V"],
  THAT_SAT:    ["", "M","H","V","B","V","V","M","N","M","B","V","M"],
  PHA_QUAN:    ["", "H","V","V","N","M","M","H","H","V","B","M","V"],
};

function addStar(houses, pos, name, rateKey) {
  houses[pos].stars.push({
    name,
    type: "chinh_tinh",
    rate: RATE[rateKey]?.[pos] || ""
  });
}

function addAuxStar(houses, pos, name) {
  houses[pos].stars.push({
    name,
    type: "phu_tinh",
    rate: ""
  });
}

// ===== PHỤ TINH =====

// Phụ tinh an theo GIỜ sinh (quy luật user, quy ước cung 1=Dần)
// - Văn Xương: từ Tuất là giờ Tý, đi NGƯỢC kim đồng hồ tới giờ sinh
// - Văn Khúc:  từ Thìn là giờ Tý, đi THUẬN kim đồng hồ tới giờ sinh
// - Thai Phụ:  từ Ngọ  là giờ Tý, đi THUẬN kim đồng hồ tới giờ sinh
// - Phong Cáo: từ Dần  là giờ Tý, đi THUẬN kim đồng hồ tới giờ sinh
// - Địa Kiếp:  từ Hợi  là giờ Tý, đi THUẬN kim đồng hồ tới giờ sinh
// - Địa Không: từ Hợi  là giờ Tý, đi NGƯỢC kim đồng hồ tới giờ sinh
//
// [Chưa xác minh về UI chiều kim đồng hồ]: hiện tại quy ước "thuận" = tăng index cung,
// "ngược" = giảm index cung. Nếu UI của bạn định nghĩa ngược lại, đổi dấu dir.
function posFromBaseByHour(basePos, hourChiIndex, dir) {
  const steps = hourChiIndex - 1; // Tý=0 bước
  return mod12_1based(basePos + dir * steps);
}

function anPhuTinhTheoGio(houses, hourChiIndex) {
  const TUAT = 9;
  const THIN = 3;
  const NGO = 5;
  const DAN = 1;
  const HOI = 10;

  const vanXuongPos = posFromBaseByHour(TUAT, hourChiIndex, -1);
  const vanKhucPos  = posFromBaseByHour(THIN, hourChiIndex, +1);
  const thaiPhuPos  = posFromBaseByHour(NGO,  hourChiIndex, +1);
  const phongCaoPos = posFromBaseByHour(DAN,  hourChiIndex, +1);
  const diaKiepPos  = posFromBaseByHour(HOI,  hourChiIndex, +1);
  const diaKhongPos = posFromBaseByHour(HOI,  hourChiIndex, -1);

  addAuxStar(houses, vanXuongPos, "Văn Xương");
  addAuxStar(houses, vanKhucPos,  "Văn Khúc");
  addAuxStar(houses, thaiPhuPos,  "Thai Phụ");
  addAuxStar(houses, phongCaoPos, "Phong Cáo");
  addAuxStar(houses, diaKiepPos,  "Địa Kiếp");
  addAuxStar(houses, diaKhongPos, "Địa Không");

  return {
    van_xuong: vanXuongPos,
    van_khuc: vanKhucPos,
    thai_phu: thaiPhuPos,
    phong_cao: phongCaoPos,
    dia_kiep: diaKiepPos,
    dia_khong: diaKhongPos,
  };
}

// Tả Phù / Hữu Bật an theo THÁNG sinh (quy luật user, quy ước cung 1=Dần)
// + Tả Phù:  từ cung Thìn là tháng 1, đi THUẬN kim đồng hồ tới tháng sinh
// + Hữu Bật: từ cung Tuất là tháng 1, đi NGƯỢC kim đồng hồ tới tháng sinh
//
// [Chưa xác minh về UI chiều kim đồng hồ]: hiện tại quy ước "thuận" = tăng index cung,
// "ngược" = giảm index cung. Nếu UI của bạn định nghĩa ngược lại, đổi dấu.
function anTaPhuHuuBat(houses, lunarMonth) {
  const THIN = 3;
  const TUAT = 9;
  const steps = lunarMonth - 1; // tháng 1 = 0 bước

  const taPhuPos = mod12_1based(THIN + steps);
  const huuBatPos = mod12_1based(TUAT - steps);

  addAuxStar(houses, taPhuPos, "Tả Phù");
  addAuxStar(houses, huuBatPos, "Hữu Bật");

  return { ta_phu: taPhuPos, huu_bat: huuBatPos };
}

// ===== HỎA TINH / LINH TINH (an theo GIỜ sinh, phụ thuộc âm/dương + giới tính) =====
// Quy ước âm/dương theo Thiên Can: Dương = Giáp,Bính,Mậu,Canh,Nhâm (canIndex 1,3,5,7,9) ; Âm = Ất,Đinh,Kỷ,Tân,Quý
function isYangStem(canIndex){
  return canIndex === 1 || canIndex === 3 || canIndex === 5 || canIndex === 7 || canIndex === 9;
}

function hoaLinhBaseByYearChi(namChi){
  const chi = (namChi || "").trim();
  // Nhóm tam hợp theo Địa Chi năm
  const group1 = new Set(["Dần","Ngọ","Tuất"]);
  const group2 = new Set(["Thân","Tý","Thìn"]);
  const group3 = new Set(["Tỵ","Dậu","Sửu"]);
  const group4 = new Set(["Hợi","Mão","Mùi"]);

  // base theo quy ước cung #1 = Dần
  // Hỏa Tinh base: group1->Sửu(12), group2->Dần(1), group3->Mão(2), group4->Dậu(8)
  let hoaBase = 1;
  if (group1.has(chi)) hoaBase = 12;
  else if (group2.has(chi)) hoaBase = 1;
  else if (group3.has(chi)) hoaBase = 2;
  else if (group4.has(chi)) hoaBase = 8;

  // Linh Tinh base: group1->Mão(2), còn lại -> Tuất(9) theo quy luật bạn đưa
  let linhBase = 9;
  if (group1.has(chi)) linhBase = 2;
  else linhBase = 9;

  return { hoaBase, linhBase, chiGroup: chi };
}

function anHoaLinhTinh(houses, hourChiIndex, namChi, canIndex, gender){
  const yang = isYangStem(canIndex);
  const isMale = (gender === "male");

  // Dương Nam – Âm Nữ: Hỏa thuận, Linh ngược
  // Âm Nam – Dương Nữ: Hỏa ngược, Linh thuận
  const isDuongNam = isMale && yang;
  const isAmNu = (!isMale) && (!yang);
  const hoaDir = (isDuongNam || isAmNu) ? +1 : -1;
  const linhDir = -hoaDir;

  const { hoaBase, linhBase } = hoaLinhBaseByYearChi(namChi);

  const hoaPos = posFromBaseByHour(hoaBase, hourChiIndex, hoaDir);
  const linhPos = posFromBaseByHour(linhBase, hourChiIndex, linhDir);

  addAuxStar(houses, hoaPos, "Hỏa Tinh");
  addAuxStar(houses, linhPos, "Linh Tinh");

  return { hoa_tinh: hoaPos, linh_tinh: linhPos, hoa_dir: hoaDir, linh_dir: linhDir, hoa_base: hoaBase, linh_base: linhBase };
}

// ===== Sao an theo NGÀY sinh (phụ thuộc vị trí sao khác) =====
// + Tam Thai: từ vị trí Tả Phù là ngày 1, đi THUẬN tới ngày sinh
// + Bát Tọa: từ vị trí Hữu Bật là ngày 1, đi NGƯỢC tới ngày sinh
// + Thiên Quý: từ vị trí Văn Khúc là ngày 1, đi NGƯỢC tới ngày sinh, rồi "trừ 1"
//   Quy ước user: "trừ 1" = đi 1 bước theo CHIỀU NGƯỢC LẠI với chiều đang đi
//   (đang NGƯỢC => trừ 1 = đi THUẬN 1 bước)
//   => Thiên Quý = Văn Khúc - (ngày - 1) + 1 = Văn Khúc - (ngày - 2)
// + Ân Quang: từ vị trí Văn Xương là ngày 1, đi THUẬN tới ngày sinh, rồi "trừ 1"
//   (đang THUẬN => trừ 1 = đi NGƯỢC 1 bước)
//   => Ân Quang = Văn Xương + (ngày - 1) - 1 = Văn Xương + (ngày - 2)
function anPhuTinhTheoNgay(houses, lunarDay, deps){
  const d = Number(lunarDay);
  const steps = d - 1;
  const stepsMinus2 = d - 2; // dùng cho các sao có "trừ 1" theo quy ước đảo chiều

  const tamThaiPos = mod12_1based(deps.ta_phu + steps);
  const batToaPos  = mod12_1based(deps.huu_bat - steps);
  const thienQuyPos = mod12_1based(deps.van_khuc - stepsMinus2);
  const anQuangPos  = mod12_1based(deps.van_xuong + stepsMinus2);

  addAuxStar(houses, tamThaiPos, "Tam Thai");
  addAuxStar(houses, batToaPos, "Bát Tọa");
  addAuxStar(houses, thienQuyPos, "Thiên Quý");
  addAuxStar(houses, anQuangPos, "Ân Quang");

  return { tam_thai: tamThaiPos, bat_toa: batToaPos, thien_quy: thienQuyPos, an_quang: anQuangPos };
}


// ===== BẢNG SAO THEO CAN / CHI NĂM (user cung cấp) =====
// Lưu ý: bảng là "vị trí đặt sao" (theo cung Địa Chi), không phải tứ hoá.

// 10 can theo thứ tự canIndex 1..10
const CAN_ORDER = ["Giáp","Ất","Bính","Đinh","Mậu","Kỷ","Canh","Tân","Nhâm","Quý"];
// 12 chi theo thứ tự (dùng để tra bảng theo chi năm)
const CHI_ORDER = ["Tý","Sửu","Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi"];

// --- Normalizers (Vietnamese accent-insensitive) ---
// Some UI inputs / derived strings may differ by accents/case.
// We normalize to canonical keys so lookups stay stable.
function _foldVN(str) {
  return String(str ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

const _CAN_KEY_MAP = new Map(CAN_ORDER.map((c) => [_foldVN(c), c]));
const _CHI_KEY_MAP = new Map(CHI_ORDER.map((c) => [_foldVN(c), c]));

function normalizeCanKey(can) {
  const folded = _foldVN(can);
  return _CAN_KEY_MAP.get(folded) || String(can ?? "").trim();
}

function normalizeChiKey(chi) {
  const folded = _foldVN(chi);
  return _CHI_KEY_MAP.get(folded) || String(chi ?? "").trim();
}

// Bảng sao theo CAN năm: mỗi mảng có 10 phần tử ứng với CAN_ORDER
const SAO_THEO_CAN_NAM = {
  "Lộc Tồn":    ["Dần","Mão","Tỵ","Ngọ","Tỵ","Ngọ","Thân","Dậu","Hợi","Tý"],
  "Kình Dương": ["Mão","Thìn","Ngọ","Mùi","Ngọ","Mùi","Dậu","Tuất","Tý","Sửu"],
  "Đà La":     ["Sửu","Dần","Thìn","Tỵ","Thìn","Tỵ","Mùi","Thân","Tuất","Hợi"],
  // Quang Ân và Ân Quang là một sao; thống nhất tên hiển thị là "Ân Quang".
  "Ân Quang" :  ["Tuất","Hợi","Sửu","Dần","Sửu","Dần","Thìn","Tỵ","Mùi","Thân"],
  "Đường Phù": ["Mùi","Thân","Tuất","Hợi","Tuất","Hợi","Sửu","Dần","Thìn","Tỵ"],
  "Thiên Khôi": ["Sửu","Tý","Hợi","Hợi","Sửu","Tý","Ngọ","Ngọ","Mão","Mão"],
  "Thiên Việt": ["Mùi","Thân","Dậu","Dần","Mùi","Thân","Dần","Dần","Tỵ","Tỵ"],
  "Thiên Quang": ["Mùi","Thìn","Tỵ","Dần","Mão","Dậu","Hợi","Dậu","Tuất","Ngọ"],
  "Thiên Phúc": ["Dậu","Thân","Tý","Hợi","Mão","Dần","Ngọ","Tỵ","Ngọ","Tỵ"],
  "Lưu Hà":    ["Dậu","Tuất","Mùi","Thìn","Tỵ","Ngọ","Thân","Mão","Hợi","Dần"],
  "Thiên Trù": ["Tỵ","Ngọ","Tý","Tỵ","Ngọ","Thân","Dần","Ngọ","Dậu","Tuất"],
};

// Bảng Tứ Hóa theo CAN năm (chỉ trả về meta để dùng sau)
const TU_HOA_THEO_CAN = {
  hoa_loc:   ["Liêm Trinh","Thiên Cơ","Thiên Đồng","Nguyệt Đức","Tham Lang","Vũ Khúc","Thái Dương","Cự Môn","Thiên Lương","Phá Quân"],
  hoa_quyen: ["Phá Quân","Thiên Lương","Thiên Cơ","Thiên Đồng","Nguyệt Đức","Tham Lang","Vũ Khúc","Thái Dương","Tử Vi","Cự Môn"],
  hoa_khoa:  ["Vũ Khúc","Tử Vi","Văn Xương","Thiên Cơ","Hữu Bật","Thiên Lương","Thiên Đồng","Văn Khúc","Tả Phù","Nguyệt Đức"],
  hoa_ky:    ["Thái Dương","Nguyệt Đức","Liêm Trinh","Cự Môn","Thiên Cơ","Văn Khúc","Nguyệt Đức","Văn Xương","Vũ Khúc","Tham Lang"],
};

function anSaoTheoCanNam(houses, canIndex) {
  const placed = {};
  for (const [star, arr] of Object.entries(SAO_THEO_CAN_NAM)) {
    const chi = arr[canIndex - 1];
    const pos = chiToHouseIndex(chi);
    addAuxStar(houses, pos, star);
    placed[
      star
        .toLowerCase()
        .replace(/\s+/g, "_")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
    ] = pos;
  }

  // meta tứ hoá
  placed.tu_hoa = {
    hoa_loc: TU_HOA_THEO_CAN.hoa_loc[canIndex - 1],
    hoa_quyen: TU_HOA_THEO_CAN.hoa_quyen[canIndex - 1],
    hoa_khoa: TU_HOA_THEO_CAN.hoa_khoa[canIndex - 1],
    hoa_ky: TU_HOA_THEO_CAN.hoa_ky[canIndex - 1],
  };

  return placed;
}

// Bảng sao theo CHI năm: mỗi mảng có 12 phần tử ứng với CHI_ORDER
const SAO_THEO_CHI_NAM = {
  "Long Trì":   ["Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu","Dần","Mão"],
  "Phượng Các": ["Tuất","Dậu","Thân","Mùi","Ngọ","Tỵ","Thìn","Mão","Dần","Sửu","Tý","Hợi"],
  "Giải Thần":  ["Tuất","Dậu","Thân","Mùi","Ngọ","Tỵ","Thìn","Mão","Dần","Sửu","Tý","Hợi"],
  "Thiên Khốc": ["Ngọ","Tỵ","Thìn","Mão","Dần","Sửu","Tý","Hợi","Tuất","Dậu","Thân","Mùi"],
  "Thiên Hư":   ["Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu","Dần","Mão","Thìn","Tỵ"],
  "Thiên Đức":  ["Dậu","Tuất","Hợi","Tý","Sửu","Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân"],
  "Nguyệt Đức": ["Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý","Sửu","Dần","Mão","Thìn"],
  "Hồng Loan":  ["Mão","Dần","Sửu","Tý","Hợi","Tuất","Dậu","Thân","Mùi","Ngọ","Tỵ","Thìn"],
  "Thiên Hỷ":   ["Dậu","Thân","Mùi","Ngọ","Tỵ","Thìn","Mão","Dần","Sửu","Tý","Hợi","Tuất"],
  "Cô Thần":    ["Dần","Dần","Tỵ","Tỵ","Tỵ","Thân","Thân","Thân","Hợi","Hợi","Hợi","Dần"],
  "Quả Tú":     ["Tuất","Tuất","Sửu","Sửu","Sửu","Thìn","Thìn","Thìn","Mùi","Mùi","Mùi","Tuất"],
  "Đào Hoa":    ["Dậu","Ngọ","Mão","Tý","Dậu","Ngọ","Mão","Tý","Dậu","Ngọ","Mão","Tý"],
  "Thiên Mã":   ["Dần","Hợi","Thân","Tỵ","Dần","Hợi","Thân","Tỵ","Dần","Hợi","Thân","Tỵ"],
  "Kiếp Sát":   ["Tỵ","Dần","Hợi","Thân","Tỵ","Dần","Hợi","Thân","Tỵ","Dần","Hợi","Thân"],
  "Hoa cái":    ["Thìn","Sửu","Tuất","Mùi","Thìn","Sửu","Tuất","Mùi","Thìn","Sửu","Tuất","Mùi"],
  "Phá Toái":   ["Tỵ","Sửu","Dậu","Tỵ","Sửu","Dậu","Tỵ","Sửu","Dậu","Tỵ","Sửu","Dậu"],
  "Thiên Không": ["Sửu","Dần","Mão","Thìn","Tỵ","Ngọ","Mùi","Thân","Dậu","Tuất","Hợi","Tý"],
};

function chiIndexFromName(chiName) {
  // Accept: string ("Tỵ"), number (index), or object like {chi:"Tỵ"} / {name:"Tỵ"}
  if (chiName == null) return -1;
  if (typeof chiName === "number" && Number.isFinite(chiName)) {
    return ((Math.round(chiName) % 12) + 12) % 12;
  }
  if (typeof chiName === "object") {
    if (typeof chiName.chi === "string") chiName = chiName.chi;
    else if (typeof chiName.branch === "string") chiName = chiName.branch;
    else if (typeof chiName.branchName === "string") chiName = chiName.branchName;
    else if (typeof chiName.name === "string") chiName = chiName.name;
  }
  const raw = String(chiName ?? "").trim().toLowerCase();
  const map = {
    "ty": 0, "tý": 0,
    "suu": 1, "sửu": 1,
    "dan": 2, "dần": 2,
    "mao": 3, "mão": 3,
    "thin": 4, "thìn": 4,
    "ti": 5, "tỵ": 5, "tị": 5, "tỵ̀": 5,
    "ngo": 6, "ngọ": 6,
    "mui": 7, "mùi": 7,
    "than": 8, "thân": 8,
    "dau": 9, "dậu": 9,
    "tuat": 10, "tuất": 10,
    "hoi": 11, "hợi": 11
  };
  return (raw in map) ? map[raw] : -1;
}


function anSaoTheoChiNam(houses, namChi) {
  const chiIdx = chiIndexFromName(namChi);
  const placed = {};
  for (const [star, arr] of Object.entries(SAO_THEO_CHI_NAM)) {
    const chi = arr[chiIdx];
    const pos = chiToHouseIndex(chi);
    addAuxStar(houses, pos, star);
    placed[
      star
        .toLowerCase()
        .replace(/\s+/g, "_")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
    ] = pos;
  }
  placed.sao_chi_start = CHI_ORDER[chiIdx];
  return placed;
}

// ===== Helpers: map Địa Chi -> index cung (quy ước 1=Dần) =====
function chiToHouseIndex(chiName) {
  const raw = String(chiName ?? "").trim();
  // Chuẩn hoá một số biến thể dấu
  const chi = raw.replace("Tị", "Tỵ");
  const map = {
    "Dần": 1,
    "Mão": 2,
    "Thìn": 3,
    "Tỵ": 4,
    "Ngọ": 5,
    "Mùi": 6,
    "Thân": 7,
    "Dậu": 8,
    "Tuất": 9,
    "Hợi": 10,
    "Tý": 11,
    "Sửu": 12,
  };
  const pos = map[chi];
  if (!pos) throw new Error(`Không map được Địa Chi="${chiName}" sang cung (1..12)`);
  return pos;
}

// ===== VÒNG THÁI TUẾ =====
// Vòng Thái Tuế gồm 12 sao:
// Thái Tuế, Thiếu Dương, Tang Môn, Thiếu Âm, Quan Phù, Tử Phù,
// Tuế Phá, Long Đức, Bạch Hổ, Phúc Đức, Điếu Khách, Trực Phù.
// Quy luật user:
// - An Thái Tuế tại cung của Địa Chi năm sinh
// - Sau đó đi THUẬN chiều kim đồng hồ (quy ước hiện tại: +1 index cung) cho tới hết.
function anVongThaiTue(houses, namChi) {
  const start = chiToHouseIndex(namChi);
  const order = [
    "Thái Tuế",
    "Thiếu Dương",
    "Tang Môn",
    "Thiếu Âm",
    "Quan Phù",
    "Tử Phù",
    "Tuế Phá",
    "Long Đức",
    "Bạch Hổ",
    "Phúc Đức",
    "Điếu Khách",
    "Trực Phù",
  ];

  const placed = {};
  for (let k = 0; k < order.length; k++) {
    const name = order[k];
    const pos = mod12_1based(start + k);
    addAuxStar(houses, pos, name);
    // key snake_case (bỏ dấu) để debug
    placed[
      name
        .toLowerCase()
        .replace(/\s+/g, "_")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
    ] = pos;
  }
  placed.thai_tue_start = start;
  return placed;
}

// ===== VÒNG LỘC TỒN =====
// Vòng Lộc Tồn gồm 13 sao:
// Lộc Tồn, Bác Sỹ, Lực Sỹ, Thanh Long, Tiểu Hao, Tướng Quân,
// Tấu Thư, Phi Liêm, Hỷ Thần, Bệnh Phù, Đại Hao, Phục Binh, Quan Phủ.
// Quy luật user:
// - "Lộc Tồn ở đâu, Bác Sỹ ở đó" (cùng 1 cung)
// - Dương nam, Âm nữ: các sao tiếp theo đi THUẬN
// - Âm nam, Dương nữ: các sao tiếp theo đi NGƯỢC
function anVongLocTon(houses, locTonPos, dir) {
  if (!locTonPos) return { vong_loc_ton_dir: dir };

  // Bác Sỹ cùng cung với Lộc Tồn
  addAuxStar(houses, locTonPos, "Bác Sỹ");

  const order = [
    "Lực Sỹ",
    "Thanh Long",
    "Tiểu Hao",
    "Tướng Quân",
    "Tấu Thư",
    "Phi Liêm",
    "Hỷ Thần",
    "Bệnh Phù",
    "Đại Hao",
    "Phục Binh",
    "Quan Phủ",
  ];

  const placed = {
    bac_sy: locTonPos,
    vong_loc_ton_dir: dir,
    vong_loc_ton_start: locTonPos,
  };

  for (let i = 0; i < order.length; i++) {
    const name = order[i];
    const pos = mod12_1based(locTonPos + dir * (i + 1));
    addAuxStar(houses, pos, name);
    placed[
      name
        .toLowerCase()
        .replace(/\s+/g, "_")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
    ] = pos;
  }
  return placed;
}

// =====================
// SAO LƯU ĐỘNG (9 sao)
// =====================
// Ghi chú:
// - Sao lưu được an theo NĂM XEM (viewYear), độc lập với sao tĩnh.
// - Các sao lưu có "tính chất như sao tĩnh" => chỉ khác ở vị trí an.
// - Rule (theo user gửi):
//   1) Lưu Thái Tuế: ở cung có tên năm (Địa Chi) của năm hạn
//   2) Lưu Tang Môn: thuận +2 cung từ Lưu Thái Tuế
//   3) Lưu Bạch Hổ: xung chiếu với Lưu Tang Môn
//   4) Lưu Thiên Khốc / Lưu Thiên Hư: khởi Ngọ ứng năm Tý, Khốc đếm nghịch, Hư đếm thuận đến cung tên năm
//   5) Lưu Lộc Tồn: theo THẬP CAN năm hạn (bảng mapping)
//      - Lưu Kình Dương: trước Lưu Lộc Tồn (-1)
//      - Lưu Đà La: sau Lưu Lộc Tồn (+1)
//   6) Lưu Thiên Mã: theo nhóm tam hợp năm (Tỵ-Dậu-Sửu; Hợi-Mão-Mùi; Dần-Ngọ-Tuất; Thân-Tý-Thìn)
//
function stripDiacritics(str) {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function normKey(str) {
  return stripDiacritics(String(str || "")).toLowerCase().trim();
}

function normalizeChiName(chiName) {
  if (chiName == null) return "";
  if (typeof chiName === "number" && Number.isFinite(chiName)) {
    return CHI_ORDER[((Math.round(chiName) % 12) + 12) % 12];
  }
  if (typeof chiName === "object") {
    if (typeof chiName.chi === "string") chiName = chiName.chi;
    else if (typeof chiName.branch === "string") chiName = chiName.branch;
    else if (typeof chiName.branchName === "string") chiName = chiName.branchName;
    else if (typeof chiName.name === "string") chiName = chiName.name;
  }
  const raw = String(chiName ?? "").trim().toLowerCase();
  const idx = chiIndexFromName(raw);
  return idx >= 0 ? CHI_ORDER[idx] : String(chiName ?? "");
}


function normalizeStemKey(can) {
  // Chuẩn hoá Thiên Can để tra bảng tứ hoá (data_condition.csv)
  // Chấp nhận cả có dấu/không dấu, viết hoa/thường.
  const s = (can ?? '').toString().trim();
  if (!s) return '';
  const k = normKey(s);

  // Một số người gõ thiếu dấu hoặc sai kiểu (Ki/Ky, Nam/Nham, Quy/Quy, At/Ât...)
  if (k in {giap:1, giáp:1}) return 'Giáp';
  if (k in {at:1, 'ât':1, 'ât':1}) return 'Ất';
  if (k=='binh') return 'Bính';
  if (k=='dinh') return 'Đinh';
  if (k=='mau') return 'Mậu';
  if (k in {ky:1, ki:1, 'kỵ':1}) return 'Kỷ';
  if (k=='canh') return 'Canh';
  if (k=='tan') return 'Tân';
  if (k in {nham:1, nam:1}) return 'Nhâm';
  if (k in {quy:1, qui:1}) return 'Quý';

  // fallback: nếu đã là 1 trong 10 can (có dấu) thì trả lại
  const CAN_STD = ['Giáp','Ất','Bính','Đinh','Mậu','Kỷ','Canh','Tân','Nhâm','Quý'];
  const hit = CAN_STD.find(x => normKey(x)===k);
  return hit || s;
}

// Chuẩn hoá tên sao để so khớp khóa trong star_texts / điều kiện tứ hoá.
// Ví dụ: "Thái Âm" -> "thaiam", "Vũ Khúc" -> "vukhuc".
function normalizeStarName(name) {
  const s = (name ?? '').toString().trim();
  if (!s) return '';
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '');
}

// Tìm cung (pos 0..11) đang chứa 1 sao theo tên.
// So khớp theo normalizeStarName để tránh lỗi dấu/space.
// Trả về null nếu không tìm thấy.
function findHousePosByStarName(houses, starName) {
  const key = normalizeStarName(starName);
  if (!key) return null;
  for (let pos = 0; pos < (houses?.length || 0); pos++) {
    const list = houses[pos]?.stars || [];
    for (const st of list) {
      const stKey = normalizeStarName(st?.name);
      if (stKey && stKey === key) return pos;
    }
  }
  return null;
}

function chiIndex0(chi) {
  const c = normalizeChiName(chi);
  const idx = CHI_NAMES.findIndex((x) => normKey(x) === normKey(c));
  return idx >= 0 ? idx : 0;
}

// Shift a branch (Địa Chi) by N steps around the 12-branch cycle.
// steps > 0: forward (thuận)  |  steps < 0: backward (nghịch)
// Used by several "sao lưu" placement rules.
function shiftBranch(branch, steps) {
  const b = normalizeChiName(branch);
  const idx = CHI_NAMES.findIndex((x) => normKey(x) === normKey(b));
  if (idx < 0) return b;
  const n = CHI_NAMES.length;
  const s = ((steps % n) + n) % n;
  return CHI_NAMES[(idx + s) % n];
}

// Lưu Thiên Mã: an theo nhóm tam hợp của ĐỊA CHI năm
// - Tỵ, Dậu, Sửu  -> Hợi
// - Hợi, Mão, Mùi -> Tỵ
// - Dần, Ngọ, Tuất -> Thân
// - Thân, Tý, Thìn -> Dần
function getThienMaChiForYearChi(yearChi) {
  const c = normalizeChiName(yearChi);
  const k = normKey(c);

  if (k === normKey('Tỵ') || k === normKey('Dậu') || k === normKey('Sửu')) return 'Hợi';
  if (k === normKey('Hợi') || k === normKey('Mão') || k === normKey('Mùi')) return 'Tỵ';
  if (k === normKey('Dần') || k === normKey('Ngọ') || k === normKey('Tuất')) return 'Thân';
  if (k === normKey('Thân') || k === normKey('Tý') || k === normKey('Thìn')) return 'Dần';

  // fallback an toàn (không nên xảy ra)
  return 'Dần';
}

function addLuuStar(houses, pos, name) {
  if (!pos || pos < 1 || pos > 12) return;
  // tránh lặp nếu rerender nhiều lần
  const exists = houses[pos].stars.some((s) => s.name === name);
  if (!exists) houses[pos].stars.push({ name, type: "phu_tinh" });
}

function anSaoLuuDong(houses, viewYearChi, viewYearStem, rules, vongDir = +1) {
  // An 9 sao Lưu theo NĂM XEM HẠN (năm khí tiết hoặc năm âm, tùy chế độ xem)
  // Lưu ý: TÍNH TRÊN VÒNG 12 ĐỊA CHI (Tý→Hợi), sau đó map sang vị trí cung trên lá số.

  const chiList = CHI_NAMES;

  const chiIndex = (chi) => {
    const norm = normalizeChiName(chi);
    const idx = chiList.indexOf(norm);
    if (idx < 0) throw new Error(`Unknown chi: ${chi}`);
    return idx;
  };

  const chiShift = (chi, steps) => {
    const idx = chiIndex(chi);
    const n = chiList.length;
    const j = ((idx + steps) % n + n) % n;
    return chiList[j];
  };

  const addLuuStar = (name, chi) => {
    const pos = chiToHouseIndex(chi);
    addAuxStar(houses, pos, name, { type: 'phu_tinh', group: 'Lưu động' });
    return pos;
  };

  // 1) Lưu Thái Tuế: ở ngay cung mang địa chi của năm hạn
  const thaiTuePos = addLuuStar('Lưu Thái Tuế', viewYearChi);

  // 2) Lưu Tang Môn: theo Lưu Thái Tuế đi THUẬN 2 cung
  const tangChi = chiShift(viewYearChi, +2);
  const tangPos = addLuuStar('Lưu Tang Môn', tangChi);

  // 3) Lưu Bạch Hổ: xung chiếu với Lưu Tang Môn
  const bachHoChi = chiShift(tangChi, +6);
  const bachHoPos = addLuuStar('Lưu Bạch Hổ', bachHoChi);

  // 4) Lưu Thiên Khốc / Lưu Thiên Hư
  // Quy ước: "Ngọ là năm Tý", từ đó:
  // - Lưu Thiên Khốc: đếm NGHỊCH đến địa chi năm hạn
  // - Lưu Thiên Hư  : đếm THUẬN  đến địa chi năm hạn
  const stepsFromTy = chiIndex(viewYearChi);
  const thienKhocChi = chiShift('Ngọ', -stepsFromTy);
  const thienHuChi = chiShift('Ngọ', +stepsFromTy);
  const thienKhocPos = addLuuStar('Lưu Thiên Khốc', thienKhocChi);
  const thienHuPos = addLuuStar('Lưu Thiên Hư', thienHuChi);

  // 5) Lưu Lộc Tồn / Lưu Kình Dương / Lưu Đà La (an theo thiên can năm)
  // FIX: normalizeStemKey / locTonByStem were referenced but never defined.
  // We already have a canonical table SAO_THEO_CAN_NAM for (Lộc Tồn, Kình Dương, Đà La).
  const stemKey = normalizeCanKey(viewYearStem);
  const stemIdx = CAN_ORDER.indexOf(stemKey);
  if (stemIdx < 0) throw new Error(`Unknown stem for Lưu Lộc Tồn: ${viewYearStem} (${stemKey})`);

  const locTonChi = SAO_THEO_CAN_NAM['Lộc Tồn'][stemIdx];
  const locTonPos = addLuuStar('Lưu Lộc Tồn', locTonChi);

  // Theo rule bạn đã chốt: Kình ở cung TRƯỚC (nghịch 1) Lộc Tồn; Đà ở cung SAU (thuận 1) Lộc Tồn.
  // (Nếu về sau bạn muốn toggle theo trường phái, mình sẽ tách thành option.)
  const kinhDuongChi = SAO_THEO_CAN_NAM['Kình Dương'][stemIdx];
  const daLaChi = SAO_THEO_CAN_NAM['Đà La'][stemIdx];
  const kinhDuongPos = addLuuStar('Lưu Kình Dương', kinhDuongChi);
  const daLaPos = addLuuStar('Lưu Đà La', daLaChi);

  // 6) Lưu Thiên Mã
  const thienMaChi = getThienMaChiForYearChi(viewYearChi);
  const thienMaPos = addLuuStar('Lưu Thiên Mã', thienMaChi);

  // 6b) (MỚI) Lưu Hồng Loan
  // Quy tắc (theo bạn): lấy cung Mão làm mốc "Tý".
  // Tính số bước từ Tý -> địa chi năm xem (theo thứ tự Tý,Sửu,...,Hợi),
  // rồi LÙI (nghịch chiều kim đồng hồ) đúng bấy nhiêu bước từ cung Mão.
  // "Cung" trong lá số đánh số 1=Dần, 2=Mão, ... (khác với CHI_ORDER bắt đầu từ Tý).
  // Vì vậy KHÔNG shift theo địa chi trực tiếp. Ta lùi theo *chỉ số cung*.
  // Quy tắc (theo bạn):
  // - Tính từ Tý tới địa chi năm xem được bao nhiêu bước (0..11).
  // - Lấy vị trí cung Mão (index=2) lùi ngược chiều kim đồng hồ đúng bằng số bước đó.
  const stepsTyToViewYear = chiIndexFromName(viewYearChi); // Tý=0, Sửu=1, ...
  const maoHouseIndex = 2; // 1=Dần, 2=Mão
  const hongLoanHouseIndex = wrapHouseIndex1(maoHouseIndex - stepsTyToViewYear);
  // hongLoanHouseIndex đã là *cung* (1..12) theo quy ước 1=Dần, nên gắn trực tiếp theo cung
  addAuxStar(houses, hongLoanHouseIndex, 'Lưu Hồng Loan');
// 6c) (MỚI) Lưu Đào Hoa
  // Quy tắc: an theo địa chi của năm xem (lưu tính), theo 4 nhóm tam hợp:
  // - Thân - Tý - Thìn => Đậu
  // - Dần - Ngọ - Tuất => Mão
  // - Tỵ - Dậu - Sửu => Ngọ
  // - Hợi - Mão - Mùi => Tý
  const getLuuDaoHoaChiForYearChi = (chi) => {
    const c = (chi || '').trim();
    if (['Thân', 'Tý', 'Thìn'].includes(c)) return 'Dậu';
    if (['Dần', 'Ngọ', 'Tuất'].includes(c)) return 'Mão';
    if (['Tỵ', 'Dậu', 'Sửu'].includes(c)) return 'Ngọ';
    if (['Hợi', 'Mão', 'Mùi'].includes(c)) return 'Tý';
    return null;
  };
  const luuDaoHoaChi = getLuuDaoHoaChiForYearChi(viewYearChi);
  if (luuDaoHoaChi) {
    const pos = chiToHouseIndex(luuDaoHoaChi);
    addAuxStar(houses, pos, 'Lưu Đào Hoa');
    const hs = houses[pos];
    const s = hs?.stars?.[hs.stars.length - 1];
    if (s) {
      s.type = 'luu';
      s.group = 'Sao lưu';
      s.isLuu = true;
    }
  }

  // 6d) (MỚI) Lưu Long Đức
  // Quy tắc (theo bạn chốt):
  // - Bắt đầu từ CUNG có "Lưu Thái Tuế" là ô số 1
  // - Đếm THUẬN chiều kim đồng hồ đến ô số 8 thì an "Lưu Long Đức"
  // => dịch +7 cung từ vị trí Lưu Thái Tuế.
  //
  // Lưu ý: thaiTuePos là "CUNG" (1..12) do addLuuStar() trả về.
  const longDucPos = ((thaiTuePos - 1 + 7) % 12) + 1;
  addAuxStar(houses, longDucPos, 'Lưu Long Đức');
  const _hsLong = houses[longDucPos];
  const _sLong = _hsLong?.stars?.[_hsLong.stars.length - 1];
  if (_sLong) {
    _sLong.type = 'luu';
    _sLong.group = 'Sao lưu';
    _sLong.isLuu = true;
  }

// 6e) (MỚI) Lưu Hỷ Thần
  // Quy tắc (theo bạn chốt):
  // - Bắt đầu từ CUNG có "Lưu Lộc Tồn" là ô số 1
  // - Âm nam / Dương nữ: đi NGHỊCH; Dương nam / Âm nữ: đi THUẬN  (vongDir đã tính từ NĂM SINH + giới tính)
  // - Đếm đến ô số 8 thì an "Lưu Hỷ Thần"  => dịch 7 cung từ vị trí Lưu Lộc Tồn theo vongDir
  //
  // Lưu ý quan trọng:
  // - locTonPos ở đây là "CUNG" (1..12) vì addLuuStar() trả về pos (house index), KHÔNG phải 0..11.
  // - Vì vậy phải đặt sao theo CUNG trực tiếp, không map qua Địa Chi lần nữa.

  if (Number.isInteger(locTonPos) && locTonPos >= 1 && locTonPos <= 12) {
    const hyThanHouse = mod12_1based(locTonPos + vongDir * 7); // 1..12
    addAuxStar(houses, hyThanHouse, 'Lưu Hỷ Thần');
    const hs = houses[hyThanHouse];
    const s = hs?.stars?.[hs.stars.length - 1];
    if (s) {
      s.type = 'luu';
      s.group = 'Sao lưu';
      s.isLuu = true;
    }
  }


// 7) Lưu Tứ Hóa: Lưu Hóa Lộc / Lưu Hóa Quyền / Lưu Hóa Khoa / Lưu Hóa Kỵ
  // An theo Thiên Can của năm xem (năm khí tiết nếu đang xem theo Lập Xuân).
  // Cách an: 4 sao lưu đóng ngay tại cung của chính tinh bị "Hóa" theo Thiên Can.
  // Dùng cùng bảng tuHoaByCan trong rules (giống cơ chế tứ hóa năm), chỉ khác là hiển thị dưới dạng sao lưu.
  let luuTuHoa = [];
  if (rules && viewYearStem) {
    try {
      const hoaInfo = computeHoaCoreDetailedByCan(rules, viewYearStem, houses);
      // corePos: [{hoa: 'Hóa Lộc'|'Hóa Quyền'|'Hóa Khoa'|'Hóa Kỵ', pos: 1..12}]
      luuTuHoa = (hoaInfo?.corePos || []).map(({ hoa, pos }) => {
        const name = `Lưu ${hoa}`;
        addAuxStar(houses, pos, name);
        // gắn metadata để UI có thể phân nhóm/định dạng riêng nếu muốn
        const h = houses[pos];
        const s = h?.stars?.[h.stars.length - 1];
        if (s) {
          s.type = 'luu_tu_hoa';
          s.group = 'Lưu Tứ Hóa';
          s.isLuu = true;
        }
        return { name, pos, hoa };
      });
    } catch (e) {
      // Không chặn render nếu thiếu dữ liệu tứ hóa
      luuTuHoa = [];
    }
  }

  return {
    thaiTuePos,
    tangPos,
    bachHoPos,
    thienKhocPos,
    thienHuPos,
    locTonPos,
    kinhDuongPos,
    daLaPos,
    thienMaPos,
    luuTuHoa
  };
}

function assignChinhTinh(houses, lunarDay, cuc) {
  const tuViPos = tuViPosFromDay(lunarDay, cuc);

  // Nhóm Tử Vi (offset đúng bacot.js)
  addStar(houses, tuViPos,                  "Tử Vi",        "TU_VI");
  addStar(houses, mod12_1based(tuViPos + 4), "Liêm Trinh",  "LIEM_TRINH");
  addStar(houses, mod12_1based(tuViPos + 7), "Thiên Đồng",  "THIEN_DONG");
  addStar(houses, mod12_1based(tuViPos + 8), "Vũ Khúc",     "VU_KHUC");
  addStar(houses, mod12_1based(tuViPos + 9), "Thái Dương",  "THAI_DUONG");
  addStar(houses, mod12_1based(tuViPos + 11),"Thiên Cơ",    "THIEN_CO");

  // Nhóm Thiên Phủ bắt đầu từ Hl = check(14 - Il)
  const start = mod12_1based(14 - tuViPos);
  addStar(houses, start,                    "Thiên Phủ",   "THIEN_PHU");
  addStar(houses, mod12_1based(start + 1),  "Thái Âm",     "THAI_AM");
  addStar(houses, mod12_1based(start + 2),  "Tham Lang",   "THAM_LANG");
  addStar(houses, mod12_1based(start + 3),  "Cự Môn",      "CU_MON");
  addStar(houses, mod12_1based(start + 4),  "Thiên Tướng", "THIEN_TUONG");
  addStar(houses, mod12_1based(start + 5),  "Thiên Lương", "THIEN_LUONG");
  addStar(houses, mod12_1based(start + 6),  "Thất Sát",    "THAT_SAT");
  addStar(houses, mod12_1based(start + 10), "Phá Quân",    "PHA_QUAN");

  return { tuViPos, thienPhuStart: start };
}

export async function buildChart(input) {
  const rules = await getRules();

  const getLunarBySolar = (y, m, d) => {
    const key = toISODate(y, m, d);
    const r = rules.byDuong.get(key) || null;
    if (!r) throw new Error(`Không tìm thấy dương lịch trong CSV: ${key}`);
    return rowToLunar(rules, r);
  };

  // 1) tra bảng âm/dương trong CSV (ngày sinh)
  let row = null;
  if (input.calendarType === "solar") {
    const key = toISODate(input.year, input.month, input.day);
    row = rules.byDuong.get(key) || null;
    if (!row) throw new Error(`Không tìm thấy dương lịch trong CSV: ${key}`);
  } else {
    const amKey = `${input.day}-${input.month}-${input.year}-${input.isLeapMonth ? 1 : 0}`;
    row = rules.byAmKey.get(amKey) || null;
    if (!row) throw new Error(`Không tìm thấy âm lịch trong CSV: ${amKey}`);
  }

  const lunar = rowToLunar(rules, row);

  const tz = (input.tz || "Asia/Seoul").toString().trim();

  // 1b) ngày xem (mặc định: today) -> lấy NĂM ÂM để tính tuổi + lưu
  // Hiện tại: ngày xem luôn hiểu là DƯƠNG lịch (sau này nếu cần có thể thêm toggle)
  const viewLunar = getLunarBySolar(input.viewYear, input.viewMonth, input.viewDay);

  // 2) tính giờ Chi c (1..12) và Mệnh/Thân theo bacot.js
  const c = hourToChiIndex(input.hour, input.minute);
  const i = lunar.am_month;
  const al = mod12_1based(12 + i + 1 - c); // Mệnh index cung (1=Dần)
  const fl = mod12_1based(i + c - 1);      // Thân index cung (1=Dần)

  // 3) gắn 12 cung chức năng
  const funcByPos = assign12FunctionalHouses(al, fl);
// 3b) An sao Lưu theo **NĂM XEM HẠN**.
// Năm xem hạn: sẽ khác nhau theo chế độ xem (Khí Tiết dùng mốc Lập Xuân; Âm Lịch dùng năm âm).
// Năm xem hạn (cho sao lưu): tùy chế độ xem
// - solarterm (khí tiết): lấy Can-Chi theo mốc Lập Xuân của *ngày đang xem*
// - lunar (âm lịch): lấy Can-Chi theo năm âm lịch của *ngày đang xem*
const tuhoaMode = (input.tuhoaMode || "solarterm").toString();

	// Can/Chi năm xem hạn (dùng cho sao lưu).
	// Lưu ý: tránh normalize ở đây vì "Tý" và "Tỵ" có thể bị mơ hồ nếu dữ liệu
	// bị mất dấu ("Ty"). Ta ưu tiên tính trực tiếp từ năm số để luôn ra Can/Chi chuẩn.
let viewYearStem = "";
let viewYearChiFromYear = "";

if (tuhoaMode === "lunar") {
  // Ưu tiên dùng trực tiếp Can/Chi năm âm từ bảng dữ liệu (amlich_normalized.csv)
  // để đảm bảo đồng nhất với dữ liệu âm lịch đã chuẩn hoá.
	  const lunarCan = (viewLunar?.nam_can || "").trim();
	  const lunarChiRaw = (viewLunar?.nam_chi || "").trim();
	  const lunarChi = lunarChiRaw; // keep original (with diacritics if present)

	  if (lunarCan && lunarChi) {
    viewYearStem = lunarCan;
    viewYearChiFromYear = lunarChi;
  } else {
    // Fallback: suy ra Can/Chi từ năm âm nếu dữ liệu thiếu
    const yy = Number(viewLunar?.am_year ?? input.viewYear);
    const out = getYearCanChiByNumber(yy);
    viewYearStem = out.stem;
	    viewYearChiFromYear = out.chi;
  }
} else {
  // khí tiết: suy Can/Chi năm theo mốc Lập Xuân của *ngày đang xem*
  const out = getSolarYearCanChiByLapXuan(rules, tz, input.viewYear, input.viewMonth, input.viewDay, 13);
  viewYearStem = out.stem;
	  viewYearChiFromYear = out.chi;
}

	// If chi got de-accented somewhere (e.g. "Ty"), enforce a canonical value from the
	// numeric year so that Tý/Tỵ are never confused.
	if (!CHI_NAMES.includes(viewYearChiFromYear)) {
	  const canonical = getYearCanChiByNumber(Number(input.viewYear)).chi;
	  viewYearChiFromYear = canonical;
	}

const luuMenhIndex = chiToHouseIndex(viewYearChiFromYear);
const luuByPos = assignLuuFunctionalHouses(luuMenhIndex);

  // 4) dựng 12 cung lá số
  const houses = Array.from({ length: 13 }, () => ({ stars: [] }));
  for (let pos = 1; pos <= 12; pos++) {
    houses[pos] = {
      pos,
      zodiac: ZODIAC_HOUSE[pos],
      func: funcByPos[pos] || "",
      luuFunc: luuByPos[pos] || "",
      viewMonthCanChi: "",
      stars: [],
    };
  }

  // 3c) gắn tháng Can-Chi của NĂM XEM vào từng cung (theo quy luật offset Mệnh->Dần áp sang Lưu Mệnh)
  const viewYearMonths = assignViewYearMonthsCanChi(houses, al, luuMenhIndex, viewYearStem);

  // 5) an Cục và an 14 chính tinh
  // yearCanIndex: can năm (dùng cho Âm/Dương năm, Hỏa/Linh, sao theo can năm...)
  const yearCanIndex = stemIndexFromCSV(lunar.nam_can);
  // Các biến LIÊN QUAN ĐẾN TÍNH CỤC dùng quy luật mới:
  // - canCucStem / canCucIndex được suy ra từ can năm + cung Mệnh (tháng ứng với cung Mệnh)
  const { stem: canCucStem, idx: canCucIndex } = canIndexForCuc(lunar, al);
  const cuc = timCuc(canCucIndex, al);
  const ct = assignChinhTinh(houses, lunar.am_day, cuc);

  // 5b) an phụ tinh (theo quy luật user + một phần theo bacot.js)
  const auxHour = anPhuTinhTheoGio(houses, c);
  const auxMonth = anTaPhuHuuBat(houses, lunar.am_month);
  const auxDay = anPhuTinhTheoNgay(houses, lunar.am_day, {
    ta_phu: auxMonth.ta_phu,
    huu_bat: auxMonth.huu_bat,
    van_xuong: auxHour.van_xuong,
    van_khuc: auxHour.van_khuc,
  });
  const auxHoaLinh = anHoaLinhTinh(houses, c, (lunar.nam_chi || "").trim(), yearCanIndex, input.gender);

  const aux = {
    ...auxHour,
    ...auxMonth,
    ...auxHoaLinh,
    ...auxDay,
    ...anSaoTheoCanNam(houses, yearCanIndex),
    ...anSaoTheoChiNam(houses, (lunar.nam_chi || "").trim()),
  };

  // 5c) an các vòng sao (Thái Tuế, Lộc Tồn)
  const yang = isYangStem(yearCanIndex);
  const isMale = (input.gender === "male");
  // Dương Nam – Âm Nữ => thuận ; Âm Nam – Dương Nữ => ngược
  const vongDir = (isMale && yang) || (!isMale && !yang) ? +1 : -1;

  // 5d) an Đại Vận
  const daiVanByPos = assignDaiVan(houses, al, cuc, vongDir);

  // 5e) an Tiểu Vận (ô cung của tuổi xem)
  const ageAm = Number(viewLunar.am_year) - Number(lunar.am_year) + 1;
  const tieuVan = assignTieuVan(houses, daiVanByPos, ageAm, vongDir);

  const vongThaiTue = anVongThaiTue(houses, (lunar.nam_chi || "").trim());
  const vongLocTon = anVongLocTon(houses, aux.loc_ton, vongDir);

  Object.assign(aux, vongThaiTue, vongLocTon);

  // 5f) an 9 sao LƯU ĐỘNG theo NĂM XEM (tính từ "ô Lưu Mệnh" = chi của năm xem)
  // (Thái Tuế, Tang Môn, Bạch Hổ, Thiên Khốc, Thiên Hư, Lộc Tồn, Kình Dương, Đà La, Thiên Mã)
  const luuDong = anSaoLuuDong(houses, viewYearChiFromYear, viewYearStem, rules, vongDir);
  Object.assign(aux, luuDong);

  // ===== TỨ HÓA + Ô NGÀY (chọn: Khí Tiết / Âm Lịch) =====
  // Timezone mặc định: Asia/Seoul (đúng môi trường của bạn). Có thể đổi ở UI.
  // (tuhoaMode đã được xác định ở phía trên, dùng lại ở đây)


  let activeSolarMonth = null;
  let nearestSolarTerm = null;

  // Solarterm params
  let solarMonthCanChi = "";
  let dayIndexInSolarMonth = null;
  let canTiet = "";

  // Lunar params
  let lunarMonthCanChi = "";
  let canAmThang = "";

  // Active selection
  let monthCanChi = "";
  let canMonth = "";
  let label2 = (tuhoaMode === "lunar") ? "âm" : "tiết";
  let dayIndex = null;
  let dayHousePos = null;
  let spreadNam = null;
  let spread2 = null;

  try {
    const isoView = toISODate(input.viewYear, input.viewMonth, input.viewDay);
    // luôn lấy khí tiết gần nhất để hiển thị tóm tắt
    nearestSolarTerm = getNearestSolarTerm(rules, tz, isoView);

    // chuẩn bị tháng can chi theo NĂM (12 tháng Dần..Sửu)
    const months12 = buildSolarMonthsCanChi(viewYearStem);

    // (A) tháng TIẾT KHÍ
    activeSolarMonth = getActiveSolarMonth(rules, tz, isoView, input?.solarCutoff13 !== false);
    dayIndexInSolarMonth = activeSolarMonth.dayIndexInSolarMonth;
    solarMonthCanChi = getSolarMonthCanChiForDate(activeSolarMonth, months12);
    canTiet = getStemFromCanChiMonth(solarMonthCanChi);

    // (B) tháng ÂM LỊCH
    // Quy ước: tháng 1 = Dần ... tháng 12 = Sửu (giống bảng tháng Can Chi truyền thống)
    const mAm = Number(viewLunar.am_month);
    if (Number.isFinite(mAm) && mAm >= 1 && mAm <= 12) {
      lunarMonthCanChi = months12[mAm - 1] || "";
      canAmThang = getStemFromCanChiMonth(lunarMonthCanChi);
    }

    // chọn mode
    if (tuhoaMode === "lunar") {
      monthCanChi = lunarMonthCanChi;
      canMonth = canAmThang;
      dayIndex = Number(viewLunar.am_day);
    } else {
      monthCanChi = solarMonthCanChi;
      canMonth = canTiet;
      dayIndex = Number(dayIndexInSolarMonth);
    }

    // Tìm "cung của tháng" trong 12 cung theo nhãn đã gắn (viewMonthCanChi)
    let startPos = null;
    for (let pos = 1; pos <= 12; pos++) {
      if ((houses[pos].viewMonthCanChi || "") === (monthCanChi || "")) {
        startPos = pos;
        break;
      }
    }
    if (startPos && Number.isFinite(dayIndex) && dayIndex >= 1) {
      dayHousePos = mod12_1based(startPos + (dayIndex - 1));
      houses[dayHousePos].badges = houses[dayHousePos].badges || [];
      houses[dayHousePos].badges.push(`Ô ngày (${label2}): ngày ${dayIndex}`);
    }

    // Tứ hoá theo can NĂM và theo can THÁNG (tiết/âm tuỳ mode)
    const coreNam = computeHoaCoreDetailedByCan(rules, viewYearStem, houses);
    const core2 = computeHoaCoreDetailedByCan(rules, canMonth, houses);
    spreadNam = propagateHoaByDiaChiPosDetailed(coreNam);
    spread2 = propagateHoaByDiaChiPosDetailed(core2);

    // 1) Badges theo ô
    const badgesByPos = buildBadgesByPos(spreadNam, spread2, label2);
    for (let pos = 1; pos <= 12; pos++) {
      houses[pos].badges = houses[pos].badges || [];
      houses[pos].badges.push(...(badgesByPos[pos] || []));
    }

    // 2) Sao tứ hoá theo ô
    const hoaStarsNam = buildHoaStarsByPos(spreadNam, "năm");
    const hoaStars2 = buildHoaStarsByPos(spread2, label2);
    for (let pos = 1; pos <= 12; pos++) {
      houses[pos].hoaStars = (houses[pos].hoaStars || []).concat(hoaStarsNam[pos] || [], hoaStars2[pos] || []);
    }
  } catch (e) {
    // Không fail chart nếu thiếu data tứ hoá/tiết khí; chỉ ghi meta để debug.
  }

  // Năm khí tiết (tính theo lập xuân) – dùng cho debug và cho phần Lưu Tứ Hóa.
  // Trước đây code tham chiếu biến `solarYearCanChi` nhưng chưa khai báo, gây ReferenceError.
  const solarYearCanChi = getSolarYearCanChiByLapXuan(
    rules,
    tz,
    input.viewYear,
    input.viewMonth,
    input.viewDay,
    input.viewHour,
    input.viewMinute,
    input.viewSecond
  );

  // --- Gắn Lưu Tứ Hóa vào từng cung như một "sao" clickable (hiển thị ở mục SAO) ---
  // Hiển thị song song cả 2 cách tính:
  //   - (tiết): theo năm khí tiết (lập xuân)
  //   - (năm): theo năm âm lịch (data âm lịch đã có)
  // Lưu ý: popup tra theo `name` ("L. Hóa Lộc", "L. Hóa Quyền", "L. Hóa Khoa", "L. Hóa Kỵ"),
  // nên giữ `name` nguyên gốc; chỉ thêm `displayName` để phân biệt khi hiển thị.
  const luuTuHoaStarsSolarTerm = solarYearCanChi?.stem
    ? computeLuuTuHoaStarsPreview(rules, solarYearCanChi.stem, houses)
    : [];
  const luuTuHoaStarsLunar = viewLunar?.nam_can
    ? computeLuuTuHoaStarsPreview(rules, viewLunar.nam_can, houses)
    : [];

  function applyLuuTuHoaStarsToHouses(stars, scopeLabel) {
    for (const st of stars || []) {
      if (!st || typeof st.pos !== "number" || st.pos < 1 || st.pos > 12) continue;
      const house = houses[st.pos];
      if (!house) continue;
      const exists = (house.stars || []).some(
        (s) => s && s.type === "luu_tu_hoa" && s.hoaType === st.hoaType && s.scope === scopeLabel
      );
      if (exists) continue;
      house.stars = house.stars || [];
      house.stars.push({
        ...st,
        isLuu: true,
        scope: scopeLabel,
        // Dùng để hiện chữ trên pill, nhưng dataset.star vẫn dựa trên `name`
        displayName: `${st.shortLabel || st.name} (${scopeLabel})`,
      });
    }
  }
  applyLuuTuHoaStarsToHouses(luuTuHoaStarsSolarTerm, "tiết");
  applyLuuTuHoaStarsToHouses(luuTuHoaStarsLunar, "năm");

  // 5.b) 4 sao HOÁ (không phải sao Lưu): Hóa Lộc / Hóa Quyền / Hóa Khoa / Hóa Kỵ
  //      An theo THIÊN CAN NĂM SINH và đóng tại cung có sao tứ hoá tương ứng.
  //      Yêu cầu UI: hiển thị như *block sao* (giống sao phụ tinh), KHÔNG đổi
  //      khối "TỨ HÓA" hiện tại.
  const natalHoa = {
    stemBirth: lunar?.nam_can || "",
    mapByCan:
      rules?.tuHoaByCan && lunar?.nam_can && rules.tuHoaByCan[lunar.nam_can]
        ? { ...rules.tuHoaByCan[lunar.nam_can] }
        : null,
    starsApplied: [],
  };

  if (natalHoa.mapByCan) {
    // tuHoaByCan được parse từ condition CSV và đang dùng key tiếng Việt.
    // Tuy nhiên để tương thích ngược, vẫn thử cả key dạng latinh (loc/quyen/khoa/ky)
    const defs = [
      { keys: ["Hóa Lộc", "loc"], hoaType: "Hóa Lộc" },
      { keys: ["Hóa Quyền", "quyen"], hoaType: "Hóa Quyền" },
      { keys: ["Hóa Khoa", "khoa"], hoaType: "Hóa Khoa" },
      { keys: ["Hóa Kỵ", "ky", "Hóa Kị"], hoaType: "Hóa Kỵ" },
    ];

    const pickFromMap = (mapObj, keys) => {
      if (!mapObj) return "";
      // 1) thử key trực tiếp
      for (const k of keys) {
        if (k in mapObj) return mapObj[k] || "";
      }
      // 2) fallback: so khớp key theo dạng normalize (bỏ dấu, lower)
      const normKey = (s) => normalizeStarName(String(s || ""));
      const wanted = new Set(keys.map((k) => normKey(k)));
      for (const mk of Object.keys(mapObj)) {
        if (wanted.has(normKey(mk))) return mapObj[mk] || "";
      }
      return "";
    };

    const norm = (s) => normalizeStarName(s || "");
    const findPosByBaseStar = (baseStarName) => {
      const target = norm(baseStarName);
      if (!target) return null;
      for (let pos = 1; pos <= 12; pos++) {
        const hs = houses[pos];
        if (!hs || !Array.isArray(hs.stars)) continue;
        for (const st of hs.stars) {
          if (norm(st?.name) === target) return pos;
        }
      }
      return null;
    };

    for (const d of defs) {
      const baseStar = pickFromMap(natalHoa.mapByCan, d.keys);
      const pos = findPosByBaseStar(baseStar);
      natalHoa.starsApplied.push({ hoaType: d.hoaType, baseStar: baseStar || "", pos });
      // pos có thể = 0 (cung Dần) => không được dùng !pos
      if (pos === null) continue;

      const exists = (houses[pos].stars || []).some(
        (s) => (s?.subType === "hoa_nam_sinh" || s?.origin === "natal") && s?.hoaType === d.hoaType
      );
      if (exists) continue;

      // Thêm như *sao phụ tinh* để hiển thị ở khối "SAO" (giống các sao phụ tinh khác)
      addAuxStar(houses, pos, d.hoaType, {
        shortLabel: d.hoaType,
        isHoa: true,
        hoaType: d.hoaType,
        baseStar: baseStar || "",
        origin: "natal",
        subType: "hoa_nam_sinh",
      });
    }
  }

  // 6) trả về chart
  return {
    input,
    meta: {
      lunar,
      viewLunar,
      ageAm,
      hourChiIndex: c,
      menhIndex: al,
      thanIndex: fl,
      yearCanIndex,
      canCucStem,
      canCucIndex,
      cuc,
      cuc_name: CUC_NAME[cuc] || "",
      tuViPos: ct.tuViPos,
      thienPhuStart: ct.thienPhuStart,
      aux,
      luu: {
        // Mode người dùng đang chọn: "solarterm" (khí tiết/lập xuân) hoặc "lunar" (âm lịch)
        mode: tuhoaMode,

        viewYearChiFromYear,
        viewYearStem,
        luuMenhIndex,
        viewSolar: {
          day: input.viewDay,
          month: input.viewMonth,
          year: input.viewYear,
        },

        // Debug/đối chiếu: can-chi năm theo cả 2 hệ tính
        yearCanChi: {
          // Năm khí tiết (lập xuân, có quy ước cutoff 13:00 như phần tiết khí)
          solarterm: getSolarYearCanChiByLapXuan(
            rules,
            tz,
            input.viewYear,
            input.viewMonth,
            input.viewDay
          ),
          // Năm âm lịch từ data amlich_normalized.csv
          lunar: {
            year: viewLunar?.am_year,
            stem: viewLunar?.nam_can,
            chi: viewLunar?.nam_chi,
          },
        },

        // Debug/hiển thị: 4 sao Lưu Tứ Hóa (an theo can năm đang áp dụng)
        // Lưu ý: vị trí là cung chứa sao gốc tương ứng (kích hoạt theo sao),
        // không phải an theo địa chi cố định.
        luuTuHoa: {
          stemApplied: viewYearStem,
          mapByCan: rules?.tuHoaByCan ? rules.tuHoaByCan[viewYearStem] : null,
          starsApplied: luuDong?.luu_tu_hoa || [],

          // Tính sẵn để đối chiếu song song (KHÔNG add lên lá số):
          // - Theo khí tiết (solarterm): dùng can năm tính theo lập xuân
          // - Theo âm lịch (lunar): dùng can năm âm lịch từ data amlich
          starsSolarTerm: luuTuHoaStarsSolarTerm,
          starsLunar: luuTuHoaStarsLunar,
        },
      },
      tuHoa: {
        mode: tuhoaMode,
        label2,
        tz,
        activeSolarMonth,
        nearestSolarTerm,
        solarMonthCanChi,
        canTiet,
        lunarMonthCanChi,
        canAmThang,
        monthCanChi,
        canMonth,
        natalHoa,
        dayIndex,
        dayHousePos,
      },
      viewYearMonths,
      daiVanByPos,
      tieuVan,
    },
    houses: houses.slice(1)
  };
}


// === PATCH: Lưu Long Đức (rule fixed) ===
// Rule: Ô số 1 = cung có Lưu Thái Tuế, đếm THUẬN 7 bước (tới ô số 8)
if (typeof thaiTueHouse === "number" && thaiTueHouse >= 1 && thaiTueHouse <= 12) {
  const longDucHouse = ((thaiTueHouse - 1 + 7) % 12) + 1;
  addAuxStar(houses, longDucHouse, "Lưu Long Đức", { type: "phu_tinh", group: "Lưu", isLuu: true });
}
// === END PATCH ===
