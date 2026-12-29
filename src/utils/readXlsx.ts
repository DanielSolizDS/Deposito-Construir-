// Leitor mínimo de .xlsx (Excel, Google Planilhas, LibreOffice), sem biblioteca externa.
export type ReadSheet = { name: string; rows: (string | number)[][] };
const LIMIT = 20 * 1024 * 1024;
const invalid = () => new Error("Não consegui ler o arquivo. Envie a planilha em formato Excel (.xlsx).");

async function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw invalid();
  const files = new Map<string, () => Promise<string>>();
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const body = bytes.slice(start, start + size);
    files.set(name, async () => {
      if (method === 0) return new TextDecoder().decode(body);
      if (method !== 8) throw invalid();
      const reader = new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (let total = 0; ; ) {
        const { done, value } = await reader.read();
        if (done) return text + decoder.decode();
        total += value.length;
        if (total > LIMIT) throw new Error("A planilha é grande demais.");
        text += decoder.decode(value, { stream: true });
      }
    });
  }
  return files;
}

const unescape = (s: string) =>
  s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (all, code: string) => {
    if (code[0] === "#")
      return String.fromCodePoint(code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<string, string>)[code.toLowerCase()] ?? all;
  });
const textOf = (xml: string) =>
  [...xml.replace(/<(\w+:)?rPh[\s\S]*?<\/(\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)]
    .map((m) => unescape(m[1]))
    .join("");
const attribute = (tag: string, name: string) => unescape(tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`))?.[1] ?? "");
const columnIndex = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function readXlsx(bytes: Uint8Array): Promise<ReadSheet[]> {
  const files = await unzip(bytes).catch(() => {
    throw invalid();
  });
  const read = async (path: string) => (await files.get(path)?.()) ?? "";
  const shared = [...(await read("xl/sharedStrings.xml")).matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) =>
    textOf(m[1]),
  );
  const targets = new Map(
    [...(await read("xl/_rels/workbook.xml.rels")).matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)].map((m) => [
      attribute(m[0], "Id"),
      attribute(m[0], "Target"),
    ]),
  );
  const sheets: ReadSheet[] = [];
  for (const tag of (await read("xl/workbook.xml")).matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)) {
    const target = targets.get(attribute(tag[0], "r:id")) ?? "";
    const xml = await read(target.startsWith("/") ? target.slice(1) : "xl/" + target);
    const rows: (string | number)[][] = [];
    let line = 0;
    for (const row of xml.matchAll(/<(?:\w+:)?row(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) {
      line = Number(attribute(row[1] ?? "", "r")) || line + 1;
      if (line > 20001) throw new Error("A planilha tem linhas demais.");
      const cells: (string | number)[] = [];
      let column = 0;
      for (const cell of (row[2] ?? "").matchAll(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const ref = attribute(cell[1] ?? "", "r");
        if (ref) column = columnIndex(ref);
        const type = attribute(cell[1] ?? "", "t");
        const body = cell[2] ?? "";
        const raw = body.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
        let value: string | number = "";
        if (type === "inlineStr") value = textOf(body);
        else if (raw !== undefined && type === "s") value = shared[Number(raw)] ?? "";
        else if (raw !== undefined) value = type === "str" || type === "e" || type === "b" ? unescape(raw) : Number(raw);
        if (column >= 0 && column < 100) cells[column] = value;
        column++;
      }
      rows[line - 1] = cells;
    }
    sheets.push({ name: attribute(tag[0], "name"), rows: Array.from(rows, (r) => Array.from(r ?? [], (v) => v ?? "")) });
  }
  if (!sheets.length) throw invalid();
  return sheets;
}
