// api/ai.js
// Vercel Serverless Function – ChatGPT/OpenAI'den yarış yorumu alır

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Sadece POST isteği kabul ediliyor." });
      return;
    }

    if (!process.env.OPENAI_API_KEY) {
      res.status(500).json({
        error: "OPENAI_API_KEY tanımlı değil. Vercel Environment Variables kısmına ekle."
      });
      return;
    }

    const body = req.body || {};
    const { city, race, picks, factors } = body;

    if (!race || !Array.isArray(race.horses)) {
      res.status(400).json({ error: "Geçersiz istek: race.horses eksik." });
      return;
    }

    // At listesini kısa formatta hazırla
    const horseLines = race.horses.map((h) => {
      const no = h.no ?? "?";
      const name = h.ad || h.name || "";
      const agf = h.agf || "-";
      const gny = h.gny || "-";
      const son10 = h.son10 || "-";
      return `No ${no} - ${name} | AGF: ${agf} | Ganyan: ${gny} | Son10: ${son10}`;
    });

    const bankoNo = picks?.banko ?? null;
    const favoriNo = picks?.favori ?? null;
    const surprizNo = picks?.surpriz ?? null;
    const bombaNo = picks?.bomba ?? null;

    const prompt = `
Şu at yarışı için profesyonel bir analiz yap:

Şehir: ${city?.sehir || city?.name || "-"}
Tarih: ${city?.date || "-"}
Koşu: ${race.name || "-"}
Saat: ${race.time || "-"}
Mesafe: ${race.distance || race.mesafe || "-"}
Pist: ${race.trackType || race.pist || "-"}

Atlar:
${horseLines.join("\n")}

Modelin ön analizi aşağıdaki atları seçti:
- BANKO: No ${bankoNo || "-"}
- FAVORİ: No ${favoriNo || "-"}
- SÜRPRİZ: No ${surprizNo || "-"}
- BOMBA: No ${bombaNo || "-"}

Görevlerin:
1) Önce genel pist ve yarış koşulları hakkında 1–2 cümlelik kısa giriş yap.
2) BANKO, FAVORİ, SÜRPRİZ ve BOMBA için ayrı ayrı:
   - Atın numarasını ve adını söyle.
   - Form, AGF, ganyan ve son yarışlarına göre NEDEN bu gruba girdiğini açıkla.
3) Son olarak 1 cümlelik "risk uyarısı" ekle (yarış oyundur, kesin sonuç garanti değildir gibi).

Analiz dili: Türkçe, sade ve anlaşılır, tahmin cümleleri net olsun.
`;

    // OpenAI Chat Completions endpoint'i
    const apiRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "Sen profesyonel bir at yarışı yorumcususun. Analizlerin tahmin niteliğindedir, sonuç garantisi vermezsin.",
          },
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 600,
      }),
    });

    if (!apiRes.ok) {
      const errText = await apiRes.text();
      console.error("OpenAI API error:", errText);
      res.status(500).json({ error: "OpenAI isteği başarısız.", detail: errText });
      return;
    }

    const data = await apiRes.json();
    const text = data.choices?.[0]?.message?.content?.trim() || "";

    res.status(200).json({ comment: text });
  } catch (err) {
    console.error("api/ai.js hata:", err);
    res.status(500).json({ error: "Sunucu hatası", detail: err.message });
  }
};
