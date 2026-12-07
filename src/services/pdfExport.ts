import { jsPDF } from 'jspdf';
import { apiBlob } from '../api/client';
import type { PunchItem } from '../types';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to encode photo'));
    };
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read photo'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Fetch authenticated item photos as base64 data URLs so exported PDFs and
 * print views automatically include every attached report and field photo.
 */
export async function loadItemPhotoDataUrls(
  items: PunchItem[],
  maxPerItem = 4,
): Promise<Record<string, string[]>> {
  const result: Record<string, string[]> = {};
  const tasks: Array<{ itemId: string; url: string }> = [];

  for (const item of items) {
    if (!item.photos?.length) continue;
    for (const photo of item.photos.slice(0, maxPerItem)) {
      if (photo.contentUrl) {
        tasks.push({ itemId: item.id, url: photo.contentUrl });
      }
    }
  }

  const CONCURRENCY = 6;
  for (let i = 0; i < tasks.length; i += CONCURRENCY) {
    const batch = tasks.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async ({ itemId, url }) => {
        try {
          const blob = await apiBlob(url);
          const dataUrl = await blobToDataUrl(blob);
          const list = result[itemId] ?? [];
          list.push(dataUrl);
          result[itemId] = list;
        } catch {
          // Skip unreadable photo gracefully so export still succeeds
        }
      }),
    );
  }

  return result;
}

export interface PdfReportOptions {
  siteAddress: string;
  subtitle?: string;
  companyName?: string;
  preparedBy?: string;
  items: PunchItem[];
  /** Optional map of itemId -> array of image data URLs (selected photos to embed) */
  photoDataUrls?: Record<string, string[]>;
  filename?: string;
}

/**
 * Generates and downloads a standardized, professional PDF punch list report
 * grouped by trade, with completion metrics, due dates, ETAs, and selected photos.
 */
export function buildPunchListPdfDoc(options: PdfReportOptions): { doc: jsPDF; filename: string } {
  const {
    siteAddress,
    subtitle,
    companyName = 'The Condenser · BuildCore',
    preparedBy = '',
    items,
    photoDataUrls = {},
  } = options;

  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = margin;
    }
  };

  // Header bar
  doc.setFillColor(80, 0, 0);
  doc.rect(0, 0, pageWidth, 6, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(120, 20, 30);
  doc.text(companyName.toUpperCase(), margin, y + 6);

  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(90, 95, 105);
  doc.text(
    preparedBy ? `${dateStr}  ·  ${preparedBy}` : dateStr,
    pageWidth - margin,
    y + 6,
    { align: 'right' },
  );

  y += 22;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(20, 22, 28);
  doc.text(siteAddress, margin, y);

  if (subtitle) {
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(95, 100, 110);
    doc.text(subtitle, margin, y);
  }

  // Summary strip
  y += 16;
  const activeItems = items.filter((i) => i.status !== 'na');
  const openCount = items.filter((i) => i.status === 'pending').length;
  const wipCount = items.filter((i) => i.status === 'wip').length;
  const doneCount = items.filter((i) => i.status === 'done').length;
  const naCount = items.filter((i) => i.status === 'na').length;
  const pct = activeItems.length > 0 ? Math.round((doneCount / activeItems.length) * 100) : 0;

  doc.setFillColor(246, 247, 250);
  doc.setDrawColor(218, 222, 230);
  doc.roundedRect(margin, y, contentWidth, 38, 5, 5, 'FD');

  const stats: [string, string][] = [
    ['TOTAL', String(items.length)],
    ['OPEN', String(openCount)],
    ['WIP', String(wipCount)],
    ['DONE', String(doneCount)],
    ['N/A', String(naCount)],
    ['COMPLETE', `${pct}%`],
  ];
  const colW = contentWidth / stats.length;
  stats.forEach(([label, val], idx) => {
    const cx = margin + colW * idx + 12;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(20, 22, 28);
    doc.text(val, cx, y + 17);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(105, 110, 120);
    doc.text(label, cx, y + 30);
  });

  y += 54;

  // Group items by trade
  const grouped = new Map<string, PunchItem[]>();
  for (const item of items) {
    const trade = item.trade || 'Uncategorized';
    const arr = grouped.get(trade) ?? [];
    arr.push(item);
    grouped.set(trade, arr);
  }

  const trades = [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b));
  for (const [trade, tradeItems] of trades) {
    ensureSpace(46);

    // Trade header
    doc.setFillColor(240, 241, 245);
    doc.rect(margin, y, contentWidth, 22, 'F');
    doc.setFillColor(80, 0, 0);
    doc.rect(margin, y, 3, 22, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(25, 28, 34);
    doc.text(`${trade.toUpperCase()} (${tradeItems.length})`, margin + 10, y + 15);
    y += 30;

    tradeItems.forEach((item, index) => {
      const textLines = doc.splitTextToSize(`${index + 1}. ${item.text}`, contentWidth - 76);
      const metaParts = [
        item.location && `Location: ${item.location}`,
        item.assignee && `Assigned: ${item.assignee}`,
        item.dueDate && `Due: ${item.dueDate}`,
        item.etaDate
          ? `ETA: ${item.etaDate}`
          : item.etaStatus === 'requested'
            ? 'ETA Requested'
            : '',
        item.priority !== 'normal' && `Priority: ${item.priority.toUpperCase()}`,
      ].filter(Boolean);
      const metaText = metaParts.join('  ·  ');
      const notesLines = item.notes
        ? doc.splitTextToSize(`Notes: ${item.notes}`, contentWidth - 20)
        : [];
      const photos = photoDataUrls[item.id] ?? [];

      const estimatedHeight =
        textLines.length * 13 +
        (metaText ? 13 : 0) +
        notesLines.length * 11 +
        (photos.length > 0 ? 78 : 0) +
        14;
      ensureSpace(estimatedHeight);

      // Status pill on right
      const statusMap: Record<
        PunchItem['status'],
        { label: string; bg: [number, number, number]; fg: [number, number, number] }
      > = {
        pending: { label: 'OPEN', bg: [254, 242, 242], fg: [185, 28, 28] },
        wip: { label: 'WIP', bg: [255, 251, 235], fg: [180, 83, 9] },
        done: { label: 'DONE', bg: [240, 253, 244], fg: [21, 128, 61] },
        na: { label: 'N/A', bg: [243, 244, 246], fg: [75, 85, 99] },
      };
      const st = statusMap[item.status] ?? statusMap.pending;
      doc.setFillColor(...st.bg);
      doc.roundedRect(pageWidth - margin - 52, y - 9, 52, 16, 3, 3, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...st.fg);
      doc.text(st.label, pageWidth - margin - 26, y + 2, { align: 'center' });

      // Item text
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(item.status === 'done' || item.status === 'na' ? 115 : 22);
      doc.text(textLines, margin + 4, y);
      y += textLines.length * 13;

      if (metaText) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(95, 100, 110);
        doc.text(metaText, margin + 12, y);
        y += 12;
      }

      if (notesLines.length > 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.setTextColor(80, 85, 95);
        doc.text(notesLines, margin + 12, y);
        y += notesLines.length * 11;
      }

      if (photos.length > 0) {
        let px = margin + 12;
        const thumbW = 92;
        const thumbH = 68;
        for (const dataUrl of photos.slice(0, 4)) {
          try {
            const fmt = dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
            doc.setDrawColor(218, 222, 230);
            doc.rect(px - 1, y + 1, thumbW + 2, thumbH + 2, 'S');
            doc.addImage(dataUrl, fmt, px, y + 2, thumbW, thumbH);
            px += thumbW + 10;
          } catch {
            // Skip unreadable image formats gracefully
          }
        }
        y += thumbH + 12;
      }

      doc.setDrawColor(232, 235, 240);
      doc.line(margin, y + 2, pageWidth - margin, y + 2);
      y += 12;
    });

    y += 6;
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(130, 135, 145);
    doc.text(
      `The Condenser · ${siteAddress}`,
      margin,
      pageHeight - 24,
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 24,
      { align: 'right' },
    );
  }

  const safeSlug = siteAddress
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, 48) || 'site';
  const outName =
    options.filename || `condenser-punch-report-${safeSlug}-${new Date().toISOString().slice(0, 10)}.pdf`;
  return { doc, filename: outName };
}

export function generatePunchListPdf(options: PdfReportOptions): string {
  const { doc, filename } = buildPunchListPdfDoc(options);
  doc.save(filename);
  return filename;
}
