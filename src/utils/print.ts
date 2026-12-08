export type PrintPageSize = '80mm' | 'a4' | 'label';

export interface PrintableLine {
  kind: 'title' | 'subtitle' | 'heading' | 'text' | 'kv' | 'row3' | 'row4' | 'divider' | 'total' | 'barcode' | 'spacer';
  text?: string;
  left?: string;
  mid?: string;
  mid2?: string;
  right?: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  muted?: boolean;
  accent?: 'success' | 'primary' | 'error';
}

export interface PrintableDoc {
  filename: string;
  title: string;
  pageSize: PrintPageSize;
  lines: PrintableLine[];
}

export interface PrintResult {
  method: 'native' | 'pdf_fallback';
  filename: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function encodeAscii(str: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    bytes.push(str.charCodeAt(i) & 0x7f);
  }
  return bytes;
}

const WIN_ANSI_EXTRA: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

function encodePdfLiteral(text: string): number[] {
  const out: number[] = [0x28]; // '('
  for (let i = 0; i < text.length; i++) {
    const cp = text.charCodeAt(i);
    let b: number;
    if (cp >= 0x20 && cp <= 0xff) {
      b = cp;
    } else if (WIN_ANSI_EXTRA[cp] !== undefined) {
      b = WIN_ANSI_EXTRA[cp];
    } else if (cp === 0x09 || cp === 0x0a || cp === 0x0d) {
      b = 0x20;
    } else {
      b = 0x3f; // '?'
    }
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      out.push(0x5c);
    }
    out.push(b);
  }
  out.push(0x29); // ')'
  return out;
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [''];
  if (clean.length <= maxChars) return [clean];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      if (w.length > maxChars) {
        for (let i = 0; i < w.length; i += maxChars) {
          lines.push(w.slice(i, i + maxChars));
        }
      } else {
        current = w;
      }
    } else if (current.length + 1 + w.length <= maxChars) {
      current = `${current} ${w}`;
    } else {
      lines.push(current);
      if (w.length > maxChars) {
        for (let i = 0; i < w.length; i += maxChars) {
          lines.push(w.slice(i, i + maxChars));
        }
        current = '';
      } else {
        current = w;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function estimateCharWidthPt(charCount: number, fontSize: number, monospace: boolean): number {
  return charCount * fontSize * (monospace ? 0.6 : 0.5);
}

export function buildPdfBlob(doc: PrintableDoc): Blob {
  const isThermal = doc.pageSize === '80mm';
  const isLabel = doc.pageSize === 'label';

  const pageWidth = isThermal ? 226.77 : isLabel ? 283.46 : 595.28;
  const fixedPageHeight = isLabel ? 170.08 : 841.89;
  const marginX = isThermal ? 12 : isLabel ? 16 : 36;
  const marginTop = isThermal ? 18 : isLabel ? 18 : 40;
  const marginBottom = isThermal ? 20 : isLabel ? 14 : 40;
  const contentWidth = pageWidth - marginX * 2;
  const maxCharsBase = isThermal ? 36 : isLabel ? 36 : 86;

  // Build logical drawing operations per line so we can paginate A4 or compute 80mm height dynamically
  type DrawCmd = {
    height: number;
    render: (yTop: number, pushStream: (bytes: number[]) => void) => void;
  };

  const cmds: DrawCmd[] = [];
  const fontBody = isThermal ? 'F3' : 'F1';
  const fontBold = isThermal ? 'F4' : 'F2';

  const pushTextCmd = (
    text: string,
    x: number,
    fontKey: 'F1' | 'F2' | 'F3' | 'F4',
    size: number,
    lineHeight: number,
    rgb: [number, number, number] = [0.12, 0.13, 0.14],
    align: 'left' | 'center' | 'right' = 'left',
    boxWidth = contentWidth
  ) => {
    const mono = fontKey === 'F3' || fontKey === 'F4';
    cmds.push({
      height: lineHeight,
      render: (yTop, push) => {
        const baseline = yTop - size;
        let drawX = x;
        if (align === 'center') {
          const w = estimateCharWidthPt(text.length, size, mono);
          drawX = Math.max(marginX, x + (boxWidth - w) / 2);
        } else if (align === 'right') {
          const w = estimateCharWidthPt(text.length, size, mono);
          drawX = Math.max(marginX, x + boxWidth - w);
        }
        push(encodeAscii(`BT /${fontKey} ${size} Tf ${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} rg 1 0 0 1 ${drawX.toFixed(2)} ${baseline.toFixed(2)} Tm `));
        push(encodePdfLiteral(text));
        push(encodeAscii(' Tj ET\n'));
      },
    });
  };

  for (const line of doc.lines) {
    if (line.kind === 'spacer') {
      cmds.push({ height: 8, render: () => {} });
    } else if (line.kind === 'divider') {
      cmds.push({
        height: 10,
        render: (yTop, push) => {
          const y = yTop - 5;
          push(encodeAscii(`q 0.75 0.77 0.79 RG 0.7 w [3 2] 0 d ${marginX.toFixed(2)} ${y.toFixed(2)} m ${(pageWidth - marginX).toFixed(2)} ${y.toFixed(2)} l S Q\n`));
        },
      });
    } else if (line.kind === 'title') {
      const size = isThermal ? 11 : isLabel ? 11 : 15;
      for (const part of wrapText(line.text || '', Math.round(maxCharsBase * 0.85))) {
        pushTextCmd(part, marginX, fontBold, size, size + 5, [0.12, 0.13, 0.14], line.align || (isThermal ? 'center' : 'left'));
      }
    } else if (line.kind === 'subtitle') {
      const size = isThermal ? 7.5 : 9;
      for (const part of wrapText(line.text || '', maxCharsBase)) {
        pushTextCmd(part, marginX, fontBody, size, size + 4, line.muted ? [0.35, 0.38, 0.4] : [0.12, 0.13, 0.14], line.align || (isThermal ? 'center' : 'left'));
      }
    } else if (line.kind === 'heading') {
      const size = isThermal ? 8.5 : 10.5;
      pushTextCmd(line.text || '', marginX, fontBold, size, size + 6, [0.12, 0.13, 0.14], line.align || 'left');
    } else if (line.kind === 'text') {
      const size = isThermal ? 8 : isLabel ? 9.5 : 9.5;
      const key = line.bold ? fontBold : fontBody;
      for (const part of wrapText(line.text || '', maxCharsBase)) {
        pushTextCmd(part, marginX, key, size, size + 4.5, line.muted ? [0.35, 0.38, 0.4] : [0.12, 0.13, 0.14], line.align || 'left');
      }
    } else if (line.kind === 'kv' || line.kind === 'total') {
      const isTotal = line.kind === 'total';
      const size = isTotal ? (isThermal ? 10 : isLabel ? 16 : 12) : isThermal ? 8 : 9.5;
      const key = isTotal || line.bold ? fontBold : fontBody;
      const color: [number, number, number] =
        line.accent === 'success'
          ? [0.13, 0.65, 0.35]
          : line.accent === 'primary'
            ? [0.88, 0.35, 0.0]
            : line.accent === 'error'
              ? [0.85, 0.19, 0.15]
              : [0.12, 0.13, 0.14];
      const leftStr = line.left || '';
      const rightStr = line.right || '';
      const maxLeft = isThermal ? 22 : isLabel ? 20 : 54;
      const wrappedLeft = wrapText(leftStr, maxLeft);
      wrappedLeft.forEach((part, idx) => {
        const isLast = idx === wrappedLeft.length - 1;
        cmds.push({
          height: size + 5,
          render: (yTop, push) => {
            const baseline = yTop - size;
            const mono = key === 'F3' || key === 'F4';
            push(encodeAscii(`BT /${key} ${size} Tf ${color[0].toFixed(2)} ${color[1].toFixed(2)} ${color[2].toFixed(2)} rg 1 0 0 1 ${marginX.toFixed(2)} ${baseline.toFixed(2)} Tm `));
            push(encodePdfLiteral(part));
            push(encodeAscii(' Tj ET\n'));
            if (isLast && rightStr) {
              const rw = estimateCharWidthPt(rightStr.length, size, mono);
              const rx = Math.max(marginX + contentWidth * 0.5, pageWidth - marginX - rw);
              push(encodeAscii(`BT /${key} ${size} Tf ${color[0].toFixed(2)} ${color[1].toFixed(2)} ${color[2].toFixed(2)} rg 1 0 0 1 ${rx.toFixed(2)} ${baseline.toFixed(2)} Tm `));
              push(encodePdfLiteral(rightStr));
              push(encodeAscii(' Tj ET\n'));
            }
          },
        });
      });
    } else if (line.kind === 'row3') {
      const size = isThermal ? 7.5 : 9;
      const key = line.bold ? fontBold : fontBody;
      const mono = key === 'F3' || key === 'F4';
      const left = (line.left || '').slice(0, isThermal ? 18 : 42);
      const mid = (line.mid || '').slice(0, isThermal ? 9 : 18);
      const right = line.right || '';
      cmds.push({
        height: size + 5,
        render: (yTop, push) => {
          const baseline = yTop - size;
          const col2X = marginX + contentWidth * 0.56;
          const rw = estimateCharWidthPt(right.length, size, mono);
          const col3X = Math.max(marginX + contentWidth * 0.78, pageWidth - marginX - rw);
          const rgb = line.muted ? '0.35 0.38 0.40' : '0.12 0.13 0.14';
          push(encodeAscii(`BT /${key} ${size} Tf ${rgb} rg 1 0 0 1 ${marginX.toFixed(2)} ${baseline.toFixed(2)} Tm `));
          push(encodePdfLiteral(left));
          push(encodeAscii(' Tj ET\n'));
          push(encodeAscii(`BT /${key} ${size} Tf ${rgb} rg 1 0 0 1 ${col2X.toFixed(2)} ${baseline.toFixed(2)} Tm `));
          push(encodePdfLiteral(mid));
          push(encodeAscii(' Tj ET\n'));
          push(encodeAscii(`BT /${key} ${size} Tf ${rgb} rg 1 0 0 1 ${col3X.toFixed(2)} ${baseline.toFixed(2)} Tm `));
          push(encodePdfLiteral(right));
          push(encodeAscii(' Tj ET\n'));
        },
      });
    } else if (line.kind === 'row4') {
      const size = 8.5;
      const key = line.bold ? fontBold : fontBody;
      const mono = key === 'F3' || key === 'F4';
      const c1 = (line.left || '').slice(0, 34);
      const c2 = (line.mid || '').slice(0, 18);
      const c3 = (line.mid2 || '').slice(0, 14);
      const c4 = line.right || '';
      cmds.push({
        height: size + 5,
        render: (yTop, push) => {
          const baseline = yTop - size;
          const rgb = line.muted ? '0.35 0.38 0.40' : '0.12 0.13 0.14';
          const x2 = marginX + contentWidth * 0.42;
          const x3 = marginX + contentWidth * 0.65;
          const rw = estimateCharWidthPt(c4.length, size, mono);
          const x4 = Math.max(marginX + contentWidth * 0.82, pageWidth - marginX - rw);
          for (const [tx, str] of [
            [marginX, c1],
            [x2, c2],
            [x3, c3],
            [x4, c4],
          ] as Array<[number, string]>) {
            push(encodeAscii(`BT /${key} ${size} Tf ${rgb} rg 1 0 0 1 ${tx.toFixed(2)} ${baseline.toFixed(2)} Tm `));
            push(encodePdfLiteral(str));
            push(encodeAscii(' Tj ET\n'));
          }
        },
      });
    } else if (line.kind === 'barcode') {
      const code = String(line.text || '0000000000000');
      cmds.push({
        height: 36,
        render: (yTop, push) => {
          const barTop = yTop - 4;
          const barBottom = yTop - 22;
          const barHeight = barTop - barBottom;
          const totalBars = 36;
          const barAreaW = Math.min(contentWidth - 20, 190);
          let bx = marginX + (contentWidth - barAreaW) / 2;
          const step = barAreaW / totalBars;
          push(encodeAscii('q 0.12 0.13 0.14 rg\n'));
          for (let i = 0; i < totalBars; i++) {
            const ch = code.charCodeAt(i % code.length) + i;
            if (ch % 2 === 0 || i === 0 || i === totalBars - 1) {
              const w = Math.max(1.1, step * (ch % 3 === 0 ? 0.65 : 0.4));
              push(encodeAscii(`${bx.toFixed(2)} ${barBottom.toFixed(2)} ${w.toFixed(2)} ${barHeight.toFixed(2)} re f\n`));
            }
            bx += step;
          }
          push(encodeAscii('Q\n'));
          const w = estimateCharWidthPt(code.length, 8.5, true);
          const tx = marginX + (contentWidth - w) / 2;
          push(encodeAscii(`BT /F3 8.5 Tf 0.12 0.13 0.14 rg 1 0 0 1 ${tx.toFixed(2)} ${(barBottom - 10).toFixed(2)} Tm `));
          push(encodePdfLiteral(code));
          push(encodeAscii(' Tj ET\n'));
        },
      });
    }
  }

  const totalCmdsHeight = cmds.reduce((acc, c) => acc + c.height, 0);
  const pageHeight = isThermal ? Math.max(280, marginTop + totalCmdsHeight + marginBottom) : fixedPageHeight;

  // Paginate commands
  const pagesBytes: number[][] = [];
  let currentBytes: number[] = [];
  let cursorY = pageHeight - marginTop;

  const startNewPage = () => {
    if (currentBytes.length > 0) {
      pagesBytes.push(currentBytes);
    }
    currentBytes = [];
    cursorY = pageHeight - marginTop;
    if (isLabel) {
      currentBytes.push(
        ...encodeAscii(`q 0.18 0.20 0.22 RG 1.2 w [4 3] 0 d 8 8 ${(pageWidth - 16).toFixed(2)} ${(pageHeight - 16).toFixed(2)} re S Q\n`)
      );
    }
  };

  startNewPage();
  for (const cmd of cmds) {
    if (!isThermal && !isLabel && cursorY - cmd.height < marginBottom) {
      startNewPage();
    }
    cmd.render(cursorY, (bytes) => currentBytes.push(...bytes));
    cursorY -= cmd.height;
  }
  if (currentBytes.length > 0) {
    pagesBytes.push(currentBytes);
  }

  // Assemble PDF 1.4 objects with exact byte offsets
  const chunks: number[][] = [];
  const offsets: number[] = [0]; // index 0 unused
  let bytePos = 0;

  const pushChunk = (arr: number[]) => {
    chunks.push(arr);
    bytePos += arr.length;
  };

  const addObj = (id: number, body: number[]) => {
    offsets[id] = bytePos;
    pushChunk(encodeAscii(`${id} 0 obj\n`));
    pushChunk(body);
    pushChunk(encodeAscii('\nendobj\n'));
  };

  pushChunk(encodeAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));

  // 1: Catalog, 2: Pages, 3..6: Fonts
  // Page objects start at 7: each page uses 2 objects (Page + Content Stream)
  const pageIds: number[] = [];
  for (let i = 0; i < pagesBytes.length; i++) {
    pageIds.push(7 + i * 2);
  }

  addObj(1, encodeAscii('<< /Type /Catalog /Pages 2 0 R >>'));
  addObj(2, encodeAscii(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`));
  addObj(3, encodeAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
  addObj(4, encodeAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));
  addObj(5, encodeAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'));
  addObj(6, encodeAscii('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'));

  for (let i = 0; i < pagesBytes.length; i++) {
    const pageObjId = 7 + i * 2;
    const streamObjId = 8 + i * 2;
    const stream = pagesBytes[i];
    addObj(
      pageObjId,
      encodeAscii(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(2)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${streamObjId} 0 R >>`
      )
    );
    const streamBody = [...encodeAscii(`<< /Length ${stream.length} >>\nstream\n`), ...stream, ...encodeAscii('endstream')];
    addObj(streamObjId, streamBody);
  }

  const totalObjs = 7 + pagesBytes.length * 2;
  const xrefOffset = bytePos;
  pushChunk(encodeAscii(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`));
  for (let id = 1; id < totalObjs; id++) {
    const off = String(offsets[id] || 0).padStart(10, '0');
    pushChunk(encodeAscii(`${off} 00000 n \n`));
  }
  pushChunk(encodeAscii(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`));

  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const pdfBytes = new Uint8Array(totalLen);
  let p = 0;
  for (const c of chunks) {
    pdfBytes.set(c, p);
    p += c.length;
  }
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

export function downloadPrintPdf(doc: PrintableDoc): string {
  const filename = doc.filename.endsWith('.pdf') ? doc.filename : `${doc.filename}.pdf`;
  const blob = buildPdfBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return filename;
}

function renderPrintableHtml(doc: PrintableDoc): string {
  const isThermal = doc.pageSize === '80mm';
  const isLabel = doc.pageSize === 'label';

  const bodyLines = doc.lines
    .map((line) => {
      const alignClass = line.align ? `text-${line.align}` : isThermal ? 'text-center' : 'text-left';
      const colorClass =
        line.accent === 'success'
          ? 'color:#15803D;'
          : line.accent === 'primary'
            ? 'color:#E05A00;'
            : line.accent === 'error'
              ? 'color:#D93025;'
              : line.muted
                ? 'color:#565E63;'
                : 'color:#111111;';
      if (line.kind === 'spacer') return '<div style="height:8px"></div>';
      if (line.kind === 'divider') return '<div style="border-top:1px dashed #999;margin:6px 0"></div>';
      if (line.kind === 'title') {
        return `<div style="font-weight:700;font-size:${isThermal ? '14px' : isLabel ? '14px' : '18px'};margin-bottom:2px;${colorClass}" class="${alignClass}">${escapeHtml(line.text || '')}</div>`;
      }
      if (line.kind === 'subtitle') {
        return `<div style="font-size:${isThermal ? '10px' : '12px'};${colorClass}" class="${alignClass}">${escapeHtml(line.text || '')}</div>`;
      }
      if (line.kind === 'heading') {
        return `<div style="font-weight:700;font-size:${isThermal ? '11px' : '13px'};margin:4px 0 2px;${colorClass}">${escapeHtml(line.text || '')}</div>`;
      }
      if (line.kind === 'text') {
        return `<div style="font-size:${isThermal ? '11px' : '12px'};font-weight:${line.bold ? 700 : 400};${colorClass}" class="${line.align ? `text-${line.align}` : ''}">${escapeHtml(line.text || '')}</div>`;
      }
      if (line.kind === 'kv' || line.kind === 'total') {
        const isTotal = line.kind === 'total';
        return `<div style="display:flex;justify-content:space-between;gap:10px;font-size:${isTotal ? (isThermal ? '13px' : isLabel ? '22px' : '15px') : isThermal ? '11px' : '12px'};font-weight:${isTotal || line.bold ? 700 : 500};${colorClass}"><span>${escapeHtml(line.left || '')}</span><span style="font-variant-numeric:tabular-nums;white-space:nowrap">${escapeHtml(line.right || '')}</span></div>`;
      }
      if (line.kind === 'row3') {
        return `<div style="display:grid;grid-template-columns:1fr auto auto;gap:10px;font-size:${isThermal ? '10.5px' : '12px'};font-weight:${line.bold ? 700 : 400};padding:2px 0;${colorClass}"><span>${escapeHtml(line.left || '')}</span><span style="white-space:nowrap">${escapeHtml(line.mid || '')}</span><span style="font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right">${escapeHtml(line.right || '')}</span></div>`;
      }
      if (line.kind === 'row4') {
        return `<div style="display:grid;grid-template-columns:2fr 1.2fr 0.9fr 0.9fr;gap:8px;font-size:11.5px;font-weight:${line.bold ? 700 : 400};padding:3px 0;border-bottom:1px solid #ECEEEF;${colorClass}"><span>${escapeHtml(line.left || '')}</span><span>${escapeHtml(line.mid || '')}</span><span>${escapeHtml(line.mid2 || '')}</span><span style="font-variant-numeric:tabular-nums;text-align:right">${escapeHtml(line.right || '')}</span></div>`;
      }
      if (line.kind === 'barcode') {
        const code = escapeHtml(line.text || '');
        const bars = Array.from({ length: 38 })
          .map((_, idx) => `<span style="display:inline-block;height:28px;width:${idx % 3 === 0 ? 3 : 1.5}px;background:${idx % 2 === 0 ? '#111' : 'transparent'}"></span>`)
          .join('');
        return `<div style="text-align:center;margin-top:8px;padding-top:6px;border-top:1px solid #DDD"><div>${bars}</div><div style="font-family:'JetBrains Mono',monospace;font-size:11px;letter-spacing:2px;margin-top:3px">${code}</div></div>`;
      }
      return '';
    })
    .join('');

  const wrapperStyle = isThermal
    ? "width:76mm;margin:0 auto;padding:4mm;font-family:'JetBrains Mono',monospace;color:#000;background:#fff;line-height:1.4;"
    : isLabel
      ? "width:96mm;margin:10mm auto;padding:6mm;border:2px dashed #2F3438;border-radius:6px;font-family:'Poppins',sans-serif;color:#111;background:#fff;"
      : "width:100%;max-width:740px;margin:0 auto;padding:12px 16px;font-family:'Poppins',sans-serif;color:#111;background:#fff;line-height:1.45;";

  return `<div style="${wrapperStyle}">${bodyLines}</div>`;
}

export function triggerPrint(doc: PrintableDoc): PrintResult {
  const filename = doc.filename.endsWith('.pdf') ? doc.filename : `${doc.filename}.pdf`;
  let printRoot = document.getElementById('print-root');
  if (!printRoot) {
    printRoot = document.createElement('div');
    printRoot.id = 'print-root';
    document.body.appendChild(printRoot);
  }
  printRoot.innerHTML = renderPrintableHtml(doc);
  document.body.setAttribute('data-printing', 'true');
  document.body.setAttribute('data-print-size', doc.pageSize);

  let beforePrintFired = false;
  const cleanup = () => {
    document.body.removeAttribute('data-printing');
    document.body.removeAttribute('data-print-size');
    const el = document.getElementById('print-root');
    if (el) el.innerHTML = '';
    window.removeEventListener('beforeprint', onBeforePrint);
    window.removeEventListener('afterprint', cleanup);
  };
  const onBeforePrint = () => {
    beforePrintFired = true;
  };

  window.addEventListener('beforeprint', onBeforePrint);
  window.addEventListener('afterprint', cleanup);

  const startedAt = performance.now();
  try {
    window.print();
  } catch {
    beforePrintFired = false;
  }
  const elapsed = performance.now() - startedAt;

  if (beforePrintFired || elapsed > 250) {
    // Native print dialog opened; ensure fallback cleanup even if afterprint doesn't fire
    setTimeout(cleanup, 60000);
    return { method: 'native', filename };
  }

  // Sandbox/iframe blocked window.print() silently -> clean up & generate downloadable PDF immediately
  cleanup();
  downloadPrintPdf(doc);
  return { method: 'pdf_fallback', filename };
}
