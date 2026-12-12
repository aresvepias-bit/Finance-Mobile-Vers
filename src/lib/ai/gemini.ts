// Klien Gemini (REST, tanpa SDK). Kunci dibaca dari env server dan tidak pernah dikirim ke browser.
// GEMINI_API_KEY wajib; GEMINI_MODEL opsional (default di bawah, bisa diganti tanpa ubah kode).

const DEFAULT_MODEL = "gemini-3.6-flash";
const ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const TIMEOUT_MS = 55_000;

export class AiError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

export interface ChatTurn {
  role: "user" | "model";
  text: string;
}

export function aiConfigured() {
  return !!process.env.GEMINI_API_KEY;
}

/**
 * Panggil generateContent. `turns` harus berakhir dengan giliran user.
 * `jsonSchema` diisi untuk meminta jawaban JSON terstruktur.
 */
export async function generate({
  system,
  turns,
  jsonSchema,
  maxOutputTokens = 1024,
  thinking = "low",
}: {
  system: string;
  turns: ChatTurn[];
  jsonSchema?: Record<string, unknown>;
  maxOutputTokens?: number;
  /** Level penalaran Gemini 3: makin rendah makin cepat. */
  thinking?: "minimal" | "low" | "medium" | "high";
}): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new AiError("AI belum diaktifkan. Isi GEMINI_API_KEY di environment server.", 503);
  if (turns.length === 0 || turns[turns.length - 1].role !== "user") {
    throw new AiError("Percakapan harus diakhiri pertanyaan user.", 400);
  }
  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: {
      maxOutputTokens,
      // Analisa ringkasan keuangan tidak butuh penalaran panjang; level rendah jauh lebih cepat
      thinkingConfig: { thinkingLevel: thinking },
      ...(jsonSchema ? { responseMimeType: "application/json", responseSchema: jsonSchema } : {}),
    },
  };

  let res: Response;
  try {
    res = await fetch(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (e) {
    const timedOut = e instanceof Error && e.name === "TimeoutError";
    throw new AiError(timedOut ? "Gemini terlalu lama menjawab, coba lagi." : "Tidak bisa menghubungi Gemini.", 504);
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // Pesan dari Google bisa memuat detail teknis; tampilkan versi ringkas saja
    const status = data?.error?.status as string | undefined;
    if (res.status === 429) throw new AiError("Kuota Gemini habis atau terlalu sering dipakai. Coba beberapa saat lagi.", 429);
    if (res.status === 400 && status === "INVALID_ARGUMENT" && /api key/i.test(data?.error?.message ?? "")) {
      throw new AiError("GEMINI_API_KEY tidak valid.", 503);
    }
    if (res.status === 403) throw new AiError("GEMINI_API_KEY tidak punya akses ke model ini.", 503);
    if (res.status === 404) throw new AiError(`Model Gemini "${model}" tidak ditemukan. Atur GEMINI_MODEL.`, 503);
    throw new AiError(`Gemini menolak permintaan (${res.status}${status ? ` ${status}` : ""}).`);
  }

  const candidate = data?.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .map((p: { text?: string }) => p.text ?? "")
    .join("")
    .trim();
  if (!text) {
    if (data?.promptFeedback?.blockReason || candidate?.finishReason === "SAFETY") {
      throw new AiError("Gemini tidak mau menjawab pertanyaan ini.", 422);
    }
    throw new AiError("Gemini tidak memberi jawaban. Coba ulangi.");
  }
  return text;
}
