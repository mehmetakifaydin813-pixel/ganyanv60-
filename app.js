// app.js – GANYAN V60 • V-MASTER PRO MAX (STABLE AI REVIZE)

// =========================
//  GLOBAL STATE & CONFIG
// =========================

let allData = [];
let currentCityIndex = 0;
let currentRaceIndex = 0;
let isFetching = false;
let lastAiContext = null;

// İleride ChatGPT tekrar açmak istersen bu bayrak üzerinden yönetebiliriz
const ENABLE_CHATGPT_AI = false; // Şimdilik kapalı (quota hatası vs.)

// ===============
//  INIT
// ===============

document.addEventListener("DOMContentLoaded", () => {
  fetchData(true);

  const refreshBtn = document.getElementById("refreshBtn");
  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => {
      fetchData(true);
    });
  }

  // 2 dakikada bir sessiz yenileme (ekranda flicker yapmadan)
  setInterval(() => {
    fetchData(false);
  }, 2 * 60 * 1000);
});

// =========================
//  HELPER: FETCH WITH RETRY
// =========================

async function fetchWithRetry(url, options = {}, retries = 2) {
  let lastError = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, options);
      if (!res.ok) {
        throw new Error(`İstek başarısız (HTTP ${res.status})`);
      }
      return res;
    } catch (err) {
      lastError = err;
      console.warn(`İstek hatası (${i + 1}. deneme):`, err.message);
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 500)); // kısa bekleme
      }
    }
  }
  throw lastError;
}

// =========================
//  DATA FETCH
// =========================

async function fetchData(showLoading = true) {
  if (isFetching) return;
  isFetching = true;

  const loadingEl = document.getElementById("loadingState");
  const errorEl = document.getElementById("errorState");

  try {
    if (showLoading && loadingEl) loadingEl.style.display = "block";
    if (errorEl) {
      errorEl.style.display = "none";
      errorEl.textContent = "";
    }

    // /api/races çağrısında retry devrede
    const res = await fetchWithRetry("/api/races?days=7", {}, 2);
    const json = await res.json();

    if (!Array.isArray(json) || json.length === 0) {
      throw new Error("Hiç yarış verisi bulunamadı.");
    }

    allData = json;

    if (showLoading) {
      currentCityIndex = 0;
      currentRaceIndex = 0;
      initCitySelect();
    } else {
      // sessiz yenileme
      renderCityAndRace();
    }
  } catch (err) {
    console.error("Veri çekme hatası:", err);
    if (errorEl) {
      errorEl.textContent = err.message || "Veriler alınırken hata oluştu.";
      errorEl.style.display = "block";
    } else {
      alert(err.message || "Veriler alınırken hata oluştu.");
    }
  } finally {
    if (loadingEl) loadingEl.style.display = "none";
    isFetching = false;
  }
}

// =========================
//  CITY SELECT
// =========================

function initCitySelect() {
  const citySelect = document.getElementById("citySelect");
  if (!citySelect) return;

  citySelect.innerHTML = "";

  allData.forEach((cityBlock, index) => {
    const opt = document.createElement("option");
    const label = `${cityBlock.sehir || "?"} • ${cityBlock.date || ""}`;
    opt.value = String(index);
    opt.textContent = label;
    citySelect.appendChild(opt);
  });

  citySelect.value = String(currentCityIndex);

  citySelect.onchange = () => {
    currentCityIndex = Number(citySelect.value) || 0;
    currentRaceIndex = 0;
    renderCityAndRace();
  };

  renderCityAndRace();
}

// =========================
//  RACE LIST + DETAIL
// =========================

function renderCityAndRace() {
  const cityBlock = allData[currentCityIndex];
  if (!cityBlock) return;

  const races = Array.isArray(cityBlock.races) ? cityBlock.races : [];
  if (!races.length) {
    renderRaceList([]);
    renderRaceDetail(null, null);
    return;
  }

  if (currentRaceIndex >= races.length) currentRaceIndex = 0;

  renderRaceList(races);
  renderRaceDetail(races[currentRaceIndex], cityBlock);
}

function renderRaceList(races) {
  const raceListEl = document.getElementById("raceList");
  if (!raceListEl) return;

  raceListEl.innerHTML = "";

  races.forEach((race, idx) => {
    const btn = document.createElement("button");
    btn.className =
      "race-item" + (idx === currentRaceIndex ? " race-item--active" : "");
    btn.type = "button";

    const time = race.time || "";
    const name = race.name || "";
    const code = race.id || "";

    btn.innerHTML = `
      <div class="race-item-main">${name}</div>
      <div class="race-item-time">${time}</div>
      <div class="race-meta">${code}</div>
    `;

    btn.addEventListener("click", () => {
      currentRaceIndex = idx;
      renderCityAndRace();
    });

    raceListEl.appendChild(btn);
  });
}

function renderRaceDetail(race, cityBlock) {
  const headerTitleEl = document.getElementById("raceTitle");
  const headerMetaEl = document.getElementById("raceMeta");
  const tbody = document.querySelector("#horseTable tbody");

  if (!tbody) return;

  if (!race || !cityBlock) {
    if (headerTitleEl) headerTitleEl.textContent = "Yarış seçilmedi";
    if (headerMetaEl) headerMetaEl.textContent = "";
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="empty-row">Bu koşu için veri bulunamadı.</td>
      </tr>
    `;
    renderAiSummary(null);
    return;
  }

  if (headerTitleEl) {
    headerTitleEl.textContent = `${cityBlock.sehir || ""} • ${
      race.name || ""
    }`;
  }

  if (headerMetaEl) {
    const parts = [];
    if (race.time) parts.push(`Saat: ${race.time}`);
    if (cityBlock.date) parts.push(`Tarih: ${cityBlock.date}`);
    if (race.trackType) parts.push(`Pist: ${race.trackType}`);
    if (race.distance) parts.push(`${race.distance}m`);
    headerMetaEl.textContent = parts.join(" • ");
  }

  const horses = Array.isArray(race.horses) ? race.horses : [];
  tbody.innerHTML = "";

  // REVİZE OFFLINE AI HESAPLAMA
  const aiResult = evaluateRaceAi(race, cityBlock);
  lastAiContext = aiResult;

  horses.forEach((h) => {
    const tr = document.createElement("tr");

    const aiRole = aiResult && aiResult.roles ? aiResult.roles[h.no] : null;

    // ekipman string
    let ekipText = "-";
    if (Array.isArray(h.equipments) && h.equipments.length) {
      ekipText = h.equipments.join(", ");
    } else if (h.ekipman) {
      ekipText = String(h.ekipman);
    }

    tr.innerHTML = `
      <td>${h.no ?? "-"}</td>
      <td>${h.ad || ""}</td>
      <td>${ekipText}</td>
      <td>${h.son10 || "-"}</td>
      <td>${h.gny || "-"}</td>
      <td>${h.agf || "-"}</td>
      <td class="ai-role-cell">
        ${
          aiRole
            ? `<span class="ai-tag ai-tag--${aiRole.toLowerCase()}">${aiRole}</span>`
            : "-"
        }
      </td>
    `;

    if (aiRole === "BANKO") tr.classList.add("row-banko");
    if (aiRole === "FAVORİ") tr.classList.add("row-favori");
    if (aiRole === "SÜRPRİZ") tr.classList.add("row-surpriz");
    if (aiRole === "BOMBA") tr.classList.add("row-bomba");

    tbody.appendChild(tr);
  });

  renderAiSummary(aiResult);

  // İLERİDE ChatGPT özetini tekrar eklemek istersen,
  // burada ENABLE_CHATGPT_AI true ise /api/ai çağıracak bir fonksiyon da tetikleyebiliriz.
}

// =========================
//  REVIZE AI HESAP (BANKO/FAVORI/SURPRIZ/BOMBA)
// =========================

function evaluateRaceAi(race, cityBlock) {
  const horses = Array.isArray(race.horses) ? race.horses : [];
  if (!horses.length) return null;

  const scores = {};
  const roles = {};
  const factors = {};

  horses.forEach((h) => {
    const no = h.no ?? "?";

    // AGF (yüzde)
    let agfVal = 0;
    if (h.agf) {
      const clean = String(h.agf).replace("%", "").replace(",", ".").trim();
      const parsed = parseFloat(clean);
      if (!Number.isNaN(parsed)) agfVal = parsed;
    }

    // Ganyan
    let gnyVal = 0;
    if (h.gny) {
      const parsed = parseFloat(String(h.gny).replace(",", "."));
      if (!Number.isNaN(parsed)) gnyVal = parsed;
    }

    // Son10 form
    let formBonus = 0;
    let avgPos = 6;
    if (h.son10) {
      const nums = String(h.son10)
        .split(/[^0-9]/)
        .filter(Boolean)
        .map((n) => parseInt(n, 10))
        .filter((n) => !Number.isNaN(n));

      if (nums.length) {
        avgPos =
          nums.reduce((sum, v) => sum + v, 0) / Math.max(nums.length, 1);
        const base = Math.max(0, 10 - avgPos);
        formBonus = base * 1.8;
      }
    }

    // Ekipman bonusu
    let equipBonus = 0;
    if (Array.isArray(h.equipments) && h.equipments.length) {
      equipBonus = Math.min(h.equipments.length * 0.4, 2);
    }

    // AGF katkısı (daha yumuşak)
    let agfScore = 0;
    if (agfVal >= 40) agfScore = agfVal * 1.1;
    else if (agfVal >= 25) agfScore = agfVal * 0.9;
    else if (agfVal >= 12) agfScore = agfVal * 0.6;
    else agfScore = agfVal * 0.3;

    // Ganyan cezası / ödülü
    let gnyScore = 0;
    if (gnyVal > 0) {
      if (gnyVal <= 4) gnyScore = -gnyVal * 0.7;
      else if (gnyVal <= 8) gnyScore = -gnyVal * 0.45;
      else if (gnyVal <= 15) gnyScore = -gnyVal * 0.25;
      else gnyScore = -gnyVal * 0.15;
    }

    const baseScore = agfScore + formBonus + equipBonus + gnyScore;

    scores[no] = baseScore;
    factors[no] = {
      agfVal,
      gnyVal,
      formBonus,
      equipBonus,
      avgPos,
    };
  });

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (!sorted.length) return null;

  const horsesCount = horses.length;
  const top1No = sorted[0][0];
  const top1Score = sorted[0][1];
  const top2No = sorted[1] ? sorted[1][0] : null;
  const top2Score = sorted[1] ? sorted[1][1] : top1Score;
  const minScore = sorted[sorted.length - 1][1];

  const spread = top1Score - minScore || 1;
  const gapTop = top1Score - top2Score;
  const confidenceRatio = Math.max(0, Math.min(1, gapTop / spread));

  const top1F = factors[top1No];

  // BANKO için daha sıkı şartlar
  let isStrongBanko = false;
  if (top1F) {
    const condAgf =
      top1F.agfVal >= 30 || (top1F.agfVal >= 20 && top1F.gnyVal <= 4);
    const condForm = top1F.formBonus >= 4 && top1F.avgPos <= 3.5;
    const condGap = confidenceRatio >= 0.5;
    const condField = horsesCount <= 12;

    isStrongBanko = condAgf && condForm && condGap && condField;
  }

  let confidenceLabel = "Orta";
  if (confidenceRatio >= 0.65 && isStrongBanko) confidenceLabel = "Yüksek";
  else if (confidenceRatio <= 0.35) confidenceLabel = "Düşük";

  let banko = null;
  let favori = null;
  let surprizNo = null;
  let bombaNo = null;

  if (isStrongBanko) {
    roles[top1No] = "BANKO";
    banko = top1No;
  } else {
    roles[top1No] = "FAVORİ";
    favori = top1No;
  }

  if (top2No && top2No !== banko) {
    const f2 = factors[top2No];
    if (f2) {
      const okForm = f2.formBonus >= 2 || f2.avgPos <= 4.5;
      const okAgf = f2.agfVal >= 15;
      if (okForm || okAgf) {
        if (!roles[top2No]) roles[top2No] = "FAVORİ";
        if (!favori) favori = top2No;
      }
    }
  }

  // SÜRPRİZ
  for (let i = 0; i < sorted.length; i++) {
    const [no] = sorted[i];
    const f = factors[no];
    if (!f || roles[no]) continue;

    const goodForm = f.formBonus >= 3 || f.avgPos <= 4;
    const lowAgf = f.agfVal <= 18;
    const midGny = f.gnyVal >= 5 && f.gnyVal <= 18;

    if (goodForm && lowAgf && midGny) {
      surprizNo = no;
      roles[no] = "SÜRPRİZ";
      break;
    }
  }

  // BOMBA
  for (let i = sorted.length - 1; i >= 0; i--) {
    const [no] = sorted[i];
    const f = factors[no];
    if (!f || roles[no]) continue;

    const highGny = f.gnyVal >= 12;
    const veryLowAgf = f.agfVal <= 8;
    const notDeadForm = f.formBonus >= 1.5;

    if (highGny && veryLowAgf && notDeadForm) {
      bombaNo = no;
      roles[no] = "BOMBA";
      break;
    }
  }

  return {
    city: cityBlock,
    race,
    scores,
    roles,
    factors,
    banko,
    favori,
    surpriz: surprizNo || null,
    bomba: bombaNo || null,
    meta: {
      confidenceLabel,
      confidenceRatio,
      top1Score,
      top2Score,
      minScore,
      spread,
      horsesCount,
      hasStrongBanko: isStrongBanko,
    },
  };
}

// =========================
//  AI SUMMARY (AÇIKLAMA)
// =========================

function renderAiSummary(aiResult) {
  const listEl = document.getElementById("aiSummaryList");
  if (!listEl) return;

  if (!aiResult) {
    listEl.innerHTML = `<li>AI henüz bu koşu için analiz yapmadı.</li>`;
    return;
  }

  const { race, factors, meta } = aiResult;
  const horses = Array.isArray(race.horses) ? race.horses : [];

  function findHorse(no) {
    return horses.find((h) => h.no === no) || null;
  }

  function formatHorse(h) {
    if (!h) return "";
    const jokey = h.jokey || h.jockey || h.jokeyAdi || null;
    if (jokey) return `${h.ad || ""} – ${jokey}`;
    return h.ad || "";
  }

  function buildReason(role, f) {
    if (!f) return "";

    const parts = [];

    if (f.agfVal >= 30) parts.push("AGF desteği çok güçlü");
    else if (f.agfVal >= 18) parts.push("AGF desteği iyi seviyede");
    else if (f.agfVal <= 8) parts.push("AGF desteği sınırlı");

    if (f.gnyVal > 0) {
      if (f.gnyVal <= 4) parts.push("ganyan oranı net favori seviyesinde");
      else if (f.gnyVal <= 8)
        parts.push("ganyan oranı kontrollü sürpriz aralığında");
      else if (f.gnyVal >= 12)
        parts.push("yüksek ganyanla riskli bir profil");
    }

    if (f.formBonus >= 6) parts.push("son yarışlardaki formu çok parlak");
    else if (f.formBonus >= 3) parts.push("formu istikrarlı");
    else if (f.formBonus <= 1) parts.push("form grafiği soru işareti");

    if (f.equipBonus >= 1.5) parts.push("ekipman avantajı dikkat çekiyor");

    let base = "";
    switch (role) {
      case "BANKO":
        base = "Koşunun ana taşıyıcısı olarak öne çıkıyor çünkü ";
        break;
      case "FAVORİ":
        base = "Bankonun en ciddi rakiplerinden biri; ";
        break;
      case "SÜRPRİZ":
        base = "Doğru senaryoda tabloyu bozabilecek bir isim; ";
        break;
      case "BOMBA":
        base = "Tamamen yüksek risk-yüksek kazanç profiliyle öne çıkıyor; ";
        break;
      default:
        base = "";
    }

    if (!parts.length) {
      if (role === "BANKO")
        return "formu, oranları ve rakiplerine göre genel avantajı nedeniyle banko/ana aday olarak öne çıkıyor.";
      if (role === "FAVORİ")
        return "formu ve oranlarıyla üst sıralarda yer alıyor.";
      if (role === "SÜRPRİZ")
        return "form ve oran kombinasyonu sürpriz potansiyeli gösteriyor.";
      if (role === "BOMBA")
        return "yüksek risk–yüksek kazanç profiline sahip bir isim.";
      return "";
    }

    return base + parts.join(", ") + ".";
  }

  const bankoH = aiResult.banko ? findHorse(aiResult.banko) : null;
  const favoriH = aiResult.favori ? findHorse(aiResult.favori) : null;
  const surprizH = aiResult.surpriz ? findHorse(aiResult.surpriz) : null;
  const bombaH = aiResult.bomba ? findHorse(aiResult.bomba) : null;

  const bankoF = aiResult.banko ? factors[aiResult.banko] : null;
  const favoriF = aiResult.favori ? factors[aiResult.favori] : null;
  const surprizF = aiResult.surpriz ? factors[aiResult.surpriz] : null;
  const bombaF = aiResult.bomba ? factors[aiResult.bomba] : null;

  let riskHint = "";
  if (meta) {
    if (!meta.hasStrongBanko) {
      riskHint =
        "Bu koşuda AI net bir banko bulamadı; favori konumdaki at(lar) güçlü olsa da hata payı yüksek, kuponu şişirmeden seçim yapmak önemli.";
    } else if (meta.confidenceLabel === "Yüksek") {
      riskHint =
        "AI güven seviyesi yüksek; bankonun ayak yıkma ihtimali görece düşük, tek/az atla geçmek düşünülebilir.";
    } else if (meta.confidenceLabel === "Orta") {
      riskHint =
        "Genel güven seviyesi orta; banko güçlü olsa da ufak bir yan at eklemek kuponu dengeleyebilir.";
    } else {
      riskHint =
        "Belirsizlik yüksek; sürpriz ve bomba ihtimali artıyor, maliyeti abartmadan alternatif senaryoları düşünmekte fayda var.";
    }
  }

  listEl.innerHTML = `
    <li>
      <strong>BANKO:</strong>
      <div class="ai-line">
        <div class="ai-horse">
          ${
            bankoH
              ? formatHorse(bankoH)
              : "Bu koşu için net banko vermek riskli; güvenli tek çıkmadı."
          }
        </div>
        ${
          bankoH && bankoF
            ? `<div class="ai-reason">${buildReason("BANKO", bankoF)}</div>`
            : ""
        }
      </div>
    </li>

    <li>
      <strong>FAVORİ:</strong>
      <div class="ai-line">
        <div class="ai-horse">
          ${
            favoriH
              ? formatHorse(favoriH)
              : "Favori adayı net değil."
          }
        </div>
        ${
          favoriH && favoriF
            ? `<div class="ai-reason">${buildReason("FAVORİ", favoriF)}</div>`
            : ""
        }
      </div>
    </li>

    <li>
      <strong>SÜRPRİZ:</strong>
      <div class="ai-line">
        <div class="ai-horse">
          ${
            surprizH
              ? formatHorse(surprizH)
              : "Bu koşu için öne çıkan net bir sürpriz adayı bulunamadı."
          }
        </div>
        ${
          surprizH && surprizF
            ? `<div class="ai-reason">${buildReason("SÜRPRİZ", surprizF)}</div>`
            : ""
        }
      </div>
    </li>

    <li>
      <strong>BOMBA:</strong>
      <div class="ai-line">
        <div class="ai-horse">
          ${
            bombaH
              ? formatHorse(bombaH)
              : "Bomba adayı, risk gereği özellikle seçilmedi."
          }
        </div>
        ${
          bombaH && bombaF
            ? `<div class="ai-reason">${buildReason("BOMBA", bombaF)}</div>`
            : ""
        }
      </div>
    </li>

    <li>
      <strong>GENEL RİSK / STRATEJİ:</strong>
      <div class="ai-line">
        <div class="ai-reason">
          ${
            riskHint ||
            "Bu koşu için risk seviyesi nötr görünüyor; at seçiminde oran–form dengesine dikkat edilmesi önerilir."
          }
        </div>
      </div>
    </li>
  `;
}
