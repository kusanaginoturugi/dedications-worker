/** Rails の CSV.generate 相当。必要なときだけ "" で囲む */
export function toCsv(rows: Array<Array<string | number | null | undefined>>): string {
  return rows.map((row) => row.map(csvField).join(",")).join("\n") + "\n";
}

function csvField(value: string | number | null | undefined): string {
  if (value == null) return "";
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

let sjisTable: Map<number, number> | null = null;

/**
 * Unicode → Shift_JIS (Windows-31J) の逆引き表を、ランタイムの TextDecoder("shift_jis") から作る。
 * WHATWG の shift_jis デコーダは Windows-31J 相当で、Rails の Encoding::SJIS と同じ。
 */
function buildSjisTable(): Map<number, number> {
  const decoder = new TextDecoder("shift_jis");
  const table = new Map<number, number>();
  const set = (codePoint: number, bytes: number) => {
    if (!table.has(codePoint)) table.set(codePoint, bytes);
  };

  for (let byte = 0x00; byte <= 0x7f; byte++) set(byte, byte);
  for (let byte = 0xa1; byte <= 0xdf; byte++) {
    set(decoder.decode(new Uint8Array([byte])).codePointAt(0)!, byte);
  }

  const leads = [...range(0x81, 0x9f), ...range(0xe0, 0xfc)];
  const trails = [...range(0x40, 0x7e), ...range(0x80, 0xfc)];
  for (const lead of leads) {
    for (const trail of trails) {
      const text = decoder.decode(new Uint8Array([lead, trail]));
      if (text.length !== 1 || text === "�") continue;
      set(text.codePointAt(0)!, (lead << 8) | trail);
    }
  }
  return table;
}

function* range(from: number, to: number): Generator<number> {
  for (let value = from; value <= to; value++) yield value;
}

/** Rails の encode(Encoding::SJIS, invalid: :replace, undef: :replace)。表せない文字は "?" */
export function encodeShiftJis(text: string): Uint8Array<ArrayBuffer> {
  sjisTable ??= buildSjisTable();
  const bytes: number[] = [];
  for (const char of text) {
    const code = sjisTable.get(char.codePointAt(0)!);
    if (code == null) bytes.push(0x3f);
    else if (code > 0xff) bytes.push(code >> 8, code & 0xff);
    else bytes.push(code);
  }
  return new Uint8Array(bytes);
}

/** RFC 6266 の filename* で日本語ファイル名を付ける */
export function attachmentDisposition(filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]/g, "_").replaceAll('"', "_");
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export function shiftJisCsvResponse(filename: string, rows: Array<Array<string | number | null | undefined>>): Response {
  return new Response(encodeShiftJis(toCsv(rows)), {
    headers: {
      "Content-Type": "text/csv; charset=shift_jis",
      "Content-Disposition": attachmentDisposition(filename),
      "Cache-Control": "no-store",
    },
  });
}
