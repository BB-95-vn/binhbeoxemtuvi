import { buildChart } from "./engine.js";
import { renderChart } from "./render.js";
import { getRules } from "./rules.js";

const $ = (id) => document.getElementById(id);

const PROFILE_KEY = "tuvi_profiles_v1";
const LAST_KEY = "tuvi_last_input_v1";

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function safeBind() {
  const statusEl = $("status");
  const summaryEl = $("summary");
  const housesEl = $("houses");

  const btnGenerate = $("btnGenerate");
  const btnReset = $("btnReset");
  const btnSaveProfile = $("btnSaveProfile");
  const btnDeleteProfile = $("btnDeleteProfile");
  const profileSelect = $("profileSelect");
  const profileSearch = $("profileSearch");

  const requiredIds = [
    "status",
    "summary",
    "houses",
    "btnGenerate",
    "btnReset",
    "btnSaveProfile",
    "btnDeleteProfile",
    "day",
    "month",
    "year",
    "viewDay",
    "viewMonth",
    "viewYear",
    "hour",
    "minute",
    "calendarType",
    "isLeapMonth",
    "solarCutoff13",
    "gender",
    "tz",
    "fullName",
    "profileSelect",
    "profileSearch",
    "tuhoaMode",
  ];

  const missing = requiredIds.filter((id) => !$(id));
  if (missing.length) {
    console.error("Missing DOM ids:", missing);
    if (statusEl) statusEl.textContent = "Thiếu element id: " + missing.join(", ");
    return;
  }

  const setStatus = (msg) => (statusEl.textContent = msg || "");

  const getInput = () => {
    const now = new Date();
    return {
      fullName: ($("fullName").value || "").trim(),
      day: Number($("day").value),
      month: Number($("month").value),
      year: Number($("year").value),
      viewDay: Number($("viewDay").value) || now.getDate(),
      viewMonth: Number($("viewMonth").value) || (now.getMonth() + 1),
      viewYear: Number($("viewYear").value) || now.getFullYear(),
      hour: Number($("hour").value),
      minute: Number($("minute").value),
      calendarType: $("calendarType").value || "solar",
      isLeapMonth: Boolean($("isLeapMonth").checked),
      solarCutoff13: Boolean($("solarCutoff13").checked),
      gender: $("gender").value || "male",
      tz: $("tz").value || "Asia/Seoul",
      tuhoaMode: $("tuhoaMode").value || "solarterm",
    };
  };

  const setInput = (p) => {
    if (!p) return;
    if (typeof p.fullName === "string") $("fullName").value = p.fullName;
    if (Number.isFinite(p.day)) $("day").value = String(p.day);
    if (Number.isFinite(p.month)) $("month").value = String(p.month);
    if (Number.isFinite(p.year)) $("year").value = String(p.year);
    if (Number.isFinite(p.hour)) $("hour").value = String(p.hour);
    if (Number.isFinite(p.minute)) $("minute").value = String(p.minute);
    if (Number.isFinite(p.viewDay)) $("viewDay").value = String(p.viewDay);
    if (Number.isFinite(p.viewMonth)) $("viewMonth").value = String(p.viewMonth);
    if (Number.isFinite(p.viewYear)) $("viewYear").value = String(p.viewYear);
    if (p.calendarType) $("calendarType").value = p.calendarType;
    $("isLeapMonth").checked = Boolean(p.isLeapMonth);
    if (typeof p.solarCutoff13 !== "undefined") $("solarCutoff13").checked = Boolean(p.solarCutoff13);
    if (p.gender) $("gender").value = p.gender;
    if (p.tz) $("tz").value = p.tz;
    if (p.tuhoaMode) $("tuhoaMode").value = p.tuhoaMode;
  };

  const validate = (input) => {
    if (!Number.isFinite(input.day) || input.day < 1 || input.day > 31) return "Ngày không hợp lệ";
    if (!Number.isFinite(input.month) || input.month < 1 || input.month > 12) return "Tháng không hợp lệ";
    if (!Number.isFinite(input.year) || input.year < 1800 || input.year > 2200) return "Năm không hợp lệ";
    if (!Number.isFinite(input.viewDay) || input.viewDay < 1 || input.viewDay > 31) return "Ngày xem không hợp lệ";
    if (!Number.isFinite(input.viewMonth) || input.viewMonth < 1 || input.viewMonth > 12) return "Tháng xem không hợp lệ";
    if (!Number.isFinite(input.viewYear) || input.viewYear < 1800 || input.viewYear > 2200) return "Năm xem không hợp lệ";
    if (!Number.isFinite(input.hour) || input.hour < 0 || input.hour > 23) return "Giờ không hợp lệ";
    if (!Number.isFinite(input.minute) || input.minute < 0 || input.minute > 59) return "Phút không hợp lệ";
    if (input.calendarType !== "solar" && input.calendarType !== "lunar") return "Âm/Dương lịch không hợp lệ";
    if (input.gender !== "male" && input.gender !== "female") return "Giới tính không hợp lệ";
    if (!input.tz) return "Timezone không hợp lệ";
    if (input.tuhoaMode !== "solarterm" && input.tuhoaMode !== "lunar") return "Loại tứ hoá không hợp lệ";
    return null;
  };

  const loadProfiles = () => {
    const arr = loadJSON(PROFILE_KEY, []);
    return Array.isArray(arr) ? arr : [];
  };

  const upsertProfile = (profile) => {
    const profiles = loadProfiles();
    const nameKey = (profile.fullName || "").trim();
    if (!nameKey) return { ok: false, message: "Vui lòng nhập Họ tên để lưu hồ sơ." };

    const idx = profiles.findIndex((p) => (p.fullName || "").trim().toLowerCase() === nameKey.toLowerCase());
    if (idx >= 0) profiles[idx] = profile;
    else profiles.push(profile);

    profiles.sort((a, b) => (a.fullName || "").localeCompare(b.fullName || "", "vi"));
    saveJSON(PROFILE_KEY, profiles);
    return { ok: true, profiles };
  };

  const deleteProfileByName = (fullName) => {
    const nameKey = (fullName || "").trim();
    if (!nameKey) return { ok: false, message: "Chọn hồ sơ cần xóa." };
    const profiles = loadProfiles().filter((p) => (p.fullName || "").trim().toLowerCase() !== nameKey.toLowerCase());
    saveJSON(PROFILE_KEY, profiles);
    return { ok: true, profiles };
  };

  const renderProfileSelect = (profiles, selectedName = "", filterText = "") => {
    const current = (selectedName || "").trim();
    const q = (filterText || "").trim().toLowerCase();
    profileSelect.innerHTML = "";

    const opt0 = document.createElement("option");
    opt0.value = "";
    opt0.textContent = "— Chọn người đã lưu —";
    profileSelect.appendChild(opt0);

    const list = (Array.isArray(profiles) ? profiles : [])
      .filter((p) => {
        if (!q) return true;
        return ((p.fullName || "").toString().trim().toLowerCase().includes(q));
      });

    for (const p of list) {
      const opt = document.createElement("option");
      opt.value = (p.fullName || "").trim();
      opt.textContent = (p.fullName || "").trim();
      if (current && opt.value.toLowerCase() === current.toLowerCase()) opt.selected = true;
      profileSelect.appendChild(opt);
    }
  };

  const applyProfile = (p) => {
    if (!p) return;
    $("fullName").value = p.fullName || "";
    $("day").value = p.day ?? "";
    $("month").value = p.month ?? "";
    $("year").value = p.year ?? "";
    $("hour").value = p.hour ?? "";
    $("minute").value = p.minute ?? "";
    $("calendarType").value = p.calendarType || "solar";
    $("isLeapMonth").checked = Boolean(p.isLeapMonth);
    $("gender").value = p.gender || "male";
    if (p.tz) $("tz").value = p.tz;
    if (p.viewDay) $("viewDay").value = p.viewDay;
    if (p.viewMonth) $("viewMonth").value = p.viewMonth;
    if (p.viewYear) $("viewYear").value = p.viewYear;
    if (p.tuhoaMode) $("tuhoaMode").value = p.tuhoaMode;
  };

  // populate timezone select từ data tiết khí
  (async () => {
    try {
      const rules = await getRules();
      const tzEl = $("tz");
      const tzList = rules.tzList && rules.tzList.length ? rules.tzList : ["Asia/Seoul", "Asia/Ho_Chi_Minh", "Asia/Tokyo", "Asia/Shanghai", "UTC"];

      tzEl.innerHTML = "";
      for (const tz of tzList) {
        const opt = document.createElement("option");
        opt.value = tz;
        opt.textContent = tz;
        tzEl.appendChild(opt);
      }
      // giữ lại tz đã set trước đó (từ hồ sơ hoặc lần nhập gần nhất) nếu có
      const currentTz = tzEl.value;
      if (currentTz && tzList.includes(currentTz)) {
        tzEl.value = currentTz;
      } else {
        tzEl.value = tzList.includes("Asia/Seoul") ? "Asia/Seoul" : (tzList[0] || "Asia/Seoul");
      }
    } catch (e) {
      // ignore
    }
  })();

  // default ngày xem = hôm nay
  {
    const now = new Date();
    $("viewDay").value = $("viewDay").value || String(now.getDate());
    $("viewMonth").value = $("viewMonth").value || String(now.getMonth() + 1);
    $("viewYear").value = $("viewYear").value || String(now.getFullYear());
  }

  // nạp hồ sơ đã lưu + lần nhập gần nhất
  {
    const profiles = loadProfiles();
    renderProfileSelect(profiles, "", "");

    const last = loadJSON(LAST_KEY, null);
    if (last) applyProfile(last);
  }

  // chọn hồ sơ
  if (profileSelect) {
    profileSelect.addEventListener("change", () => {
      const nameKey = (profileSelect.value || "").trim();
      if (!nameKey) return;
      const profiles = loadProfiles();
      const p = profiles.find((x) => (x.fullName || "").trim().toLowerCase() === nameKey.toLowerCase());
      if (p) {
        applyProfile(p);
        setStatus("Đã nạp hồ sơ: " + (p.fullName || nameKey));
      }
    });
  }

  // tìm hồ sơ (lọc danh sách)
  if (profileSearch) {
    profileSearch.addEventListener("input", () => {
      const profiles = loadProfiles();
      renderProfileSelect(profiles, (profileSelect?.value || "").trim(), profileSearch.value || "");
    });
  }

  // lưu hồ sơ
  if (btnSaveProfile) {
    btnSaveProfile.addEventListener("click", () => {
      const input = getInput();
      if (!input.fullName) return setStatus("Nhập Họ tên để lưu hồ sơ.");

      const res = upsertProfile(input);
      if (!res.ok) return setStatus(res.message || "Không thể lưu hồ sơ.");
      const profiles = res.profiles || [];
      renderProfileSelect(profiles, input.fullName, profileSearch?.value || "");
      if (profileSelect) profileSelect.value = input.fullName.trim();
      setStatus("Đã lưu hồ sơ: " + input.fullName);
    });
  }

  // xoá hồ sơ
  if (btnDeleteProfile) {
    btnDeleteProfile.addEventListener("click", () => {
      const current = (profileSelect?.value || "").trim();
      if (!current) return setStatus("Chọn một hồ sơ để xoá.");

      const res = deleteProfileByName(current);
      if (!res.ok) return setStatus(res.message || "Không thể xoá hồ sơ.");
      const profiles = res.profiles || [];
      renderProfileSelect(profiles, "", profileSearch?.value || "");
      if (profileSelect) profileSelect.value = "";
      setStatus("Đã xoá hồ sơ: " + current);
    });
  }

  btnGenerate.addEventListener("click", async () => {
    setStatus("Đang lập lá số...");
    summaryEl.textContent = "";
    housesEl.innerHTML = "";

    const input = getInput();
    const err = validate(input);
    if (err) return setStatus(err);

    try {
      const chart = await buildChart(input);
      renderChart(chart, { summaryEl, housesEl });
      // lưu lần nhập gần nhất
      saveJSON(LAST_KEY, input);
      setStatus("Xong.");
    } catch (e) {
      console.error(e);
      setStatus("Lỗi: " + (e?.message || String(e)));
    }
  });

  btnReset.addEventListener("click", () => {
    $("fullName").value = "";
    if (profileSelect) profileSelect.value = "";
    if (profileSearch) profileSearch.value = "";
    ["day", "month", "year", "viewDay", "viewMonth", "viewYear", "hour", "minute"].forEach((id) => {
      $(id).value = "";
    });
    {
      const now = new Date();
      $("viewDay").value = String(now.getDate());
      $("viewMonth").value = String(now.getMonth() + 1);
      $("viewYear").value = String(now.getFullYear());
    }
    $("calendarType").value = "solar";
    $("isLeapMonth").checked = false;
    $("solarCutoff13").checked = true;
    $("gender").value = "male";
    if ($("tz")) $("tz").value = "Asia/Seoul";
    if ($("tuhoaMode")) $("tuhoaMode").value = "solarterm";

    summaryEl.textContent = "";
    housesEl.innerHTML = "";
    setStatus("");
  });
}

document.addEventListener("DOMContentLoaded", safeBind);
