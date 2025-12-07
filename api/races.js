const axios = require("axios");
const cheerio = require("cheerio");
const dayjs = require("dayjs");

const BASE = "https://www.tjk.org";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

function clean(t) {
  return (t || "").replace(/\s+/g, " ").trim();
}

// 1) Hipodrom linklerini çek
async function fetchCityLinks(dateObj) {
  const qDate = dayjs(dateObj).format("DD/MM/YYYY");

  const url =
    `${BASE}/TR/YarisSever/Info/Page/GunlukYarisProgrami?QueryParameter_Tarih=${encodeURIComponent(qDate)}&Era=today`;

  const { data: html } = await axios.get(url, { headers: { "User-Agent": UA } });
  const $ = cheerio.load(html);

  const result = [];

  $("ul.gunluk-tabs li a").each((_, a) => {
    const name = clean($(a).text());
    const href = $(a).attr("href");
    if (!name || !href) return;
    result.push({
      sehir: name,
      url: new URL(href, BASE).href,
    });
  });

  return result;
}

// 2) Tek hipodromdan yarış + at verisi çek
async function fetchCityProgram(url, sehir, dateLabel) {
  const { data: html } = await axios.get(url, { headers: { "User-Agent": UA } });
  const $ = cheerio.load(html);

  const races = [];

  $(".races-panes div[id]").each((_, pane) => {
    const raceId = $(pane).attr("id");
    if (!raceId || raceId === "all") return;

    const details = $(pane).find(".race-details").first();
    if (!details.length) return;

    const raceNo = clean(details.find("h3.race-no a").text());
    const configText = clean(details.find("h3.race-config").text());

    let raceTime = "";
    let raceName = raceNo;
    const match = raceNo.match(/(.*Koşu)\s*[: ]\s*(\d{2}\.\d{2})/);
    if (match) {
      raceName = clean(match[1]);
      raceTime = match[2];
    }

    let trackType = "-";
    if (/Kum/i.test(configText)) trackType = "Kum";
    else if (/Çim|Cim/i.test(configText)) trackType = "Çim";
    else if (/Sentetik/i.test(configText)) trackType = "Sentetik";

    const horses = [];

    $(pane)
      .find("table.tablesorter tbody tr")
      .each((__, row) => {
        const $r = $(row);

        const no = clean($r.find(".gunluk-GunlukYarisProgrami-SiraId").text());
        const ad = clean($r.find(".gunluk-GunlukYarisProgrami-AtAdi").text());

        if (!no && !ad) return;

        const son10 = clean($r.find(".gunluk-GunlukYarisProgrami-Son6Yaris").text());
        const gny = clean(
          $r.find(".gunluk-GunlukYarisProgrami-Gny span").text() ||
          $r.find(".gunluk-GunlukYarisProgrami-Gny").text()
        ).replace(",", ".");

        const agf = clean(
          $r.find(".gunluk-GunlukYarisProgrami-AGFORAN a").first().text() ||
          $r.find(".gunluk-GunlukYarisProgrami-AGFORAN").text()
        );

        const equipments = [];
        $r.find("sup.tooltipp span#aciklamaFancyShrt").each((_, e) => {
          const t = clean($(e).text());
          if (t) equipments.push(t);
        });

        horses.push({ no, ad, son10, gny, agf, equipments });
      });

    if (horses.length)
      races.push({ id: raceId, name: raceName, time: raceTime, trackType, details: configText, horses });
  });

  return { sehir, date: dateLabel, races };
}

// 3) Vercel Handler
module.exports = async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days || "7"), 1), 7);

    const tasks = [];

    for (let i = 0; i < days; i++) {
      const dateObj = dayjs().add(i, "day");
      const cityLinks = await fetchCityLinks(dateObj);

      const cityFetches = cityLinks.map((c) =>
        fetchCityProgram(c.url, c.sehir, dateObj.format("DD.MM.YYYY"))
      );

      tasks.push(Promise.all(cityFetches));
    }

    const allDays = await Promise.all(tasks);

    const final = [];
    allDays.forEach((cityList) => {
      cityList.forEach((c) => c && final.push(c));
    });

    res.status(200).json(final);
  } catch (err) {
    console.error("TJK API HATA:", err.message);
    res.status(500).json({ error: "Veri alınırken hata oluştu." });
  }
};
