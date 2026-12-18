import AppError from "../utils/AppError.js";

const VALID_CATEGORIES = [
  "General",
  "Food",
  "Stay",
  "Travel",
  "Shopping",
  "Utilities",
  "Entertainment",
];

/**
 * Extracts itemized lines using Gemini Vision when GEMINI_API_KEY is configured,
 * or parses text lines / returns a structured demo bill when running offline.
 */
export const scanReceiptImage = async ({ imageBase64, mimeType = "image/jpeg", rawTextHint = "" }) => {
  if (!imageBase64 && !rawTextHint) {
    throw new AppError("Provide a receipt image or text to scan", 400);
  }

  if (imageBase64 && imageBase64.length > 2_000_000) {
    throw new AppError("Receipt image exceeds maximum size (~1.5MB)", 400);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey && imageBase64) {
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const prompt = `Extract receipt items from this image as JSON with exact integer paise (INR * 100).
Schema:
{
  "merchantName": string,
  "category": one of ${JSON.stringify(VALID_CATEGORIES)},
  "items": [{ "name": string, "pricePaise": integer }],
  "taxPaise": integer,
  "totalPaise": integer
}`;

    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: cleanBase64 } },
            ],
          },
        ],
        generationConfig: {
          response_mime_type: "application/json",
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (rawText) {
        try {
          const parsed = JSON.parse(rawText);
          const category = VALID_CATEGORIES.includes(parsed.category)
            ? parsed.category
            : "Food";
          const items = Array.isArray(parsed.items)
            ? parsed.items
                .map((it) => ({
                  name: String(it.name || "Item").slice(0, 60),
                  pricePaise: Math.max(1, Math.round(Number(it.pricePaise) || 0)),
                }))
                .filter((it) => it.pricePaise > 0)
            : [];
          const taxPaise = Math.max(0, Math.round(Number(parsed.taxPaise) || 0));
          const computedSum = items.reduce((s, i) => s + i.pricePaise, 0) + taxPaise;
          return {
            source: "gemini_vision",
            merchantName: String(parsed.merchantName || "Scanned Receipt").slice(0, 80),
            category,
            items,
            taxPaise,
            totalPaise: Math.max(computedSum, Math.round(Number(parsed.totalPaise) || 0)),
          };
        } catch {
          // Fall through cleanly if malformed JSON
        }
      }
    }
  }

  // Fallback parser for text hint or offline demo mode
  if (rawTextHint && rawTextHint.trim()) {
    const lines = rawTextHint.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const items = [];
    let taxPaise = 0;

    for (const line of lines) {
      const match = line.match(/^(.+?)\s+₹?(\d+(?:\.\d{1,2})?)$/);
      if (match) {
        const label = match[1].trim();
        const paise = Math.round(Number(match[2]) * 100);
        if (/tax|gst|vat|cgst|sgst/i.test(label)) {
          taxPaise += paise;
        } else if (paise > 0) {
          items.push({ name: label, pricePaise: paise });
        }
      }
    }

    if (items.length > 0) {
      const totalPaise = items.reduce((s, it) => s + it.pricePaise, 0) + taxPaise;
      return {
        source: "parsed_text",
        merchantName: "Parsed Bill",
        category: "Food",
        items,
        taxPaise,
        totalPaise,
      };
    }
  }

  return {
    source: "demo_fallback",
    merchantName: "Spice Garden Dinner (Demo Scan)",
    category: "Food",
    items: [
      { name: "Paneer Tikka", pricePaise: 32000 },
      { name: "Chicken Biryani", pricePaise: 42000 },
      { name: "Garlic Naan x3", pricePaise: 18000 },
    ],
    taxPaise: 4600,
    totalPaise: 96600,
  };
};
