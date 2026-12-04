import type { PunchItem } from '../types';

export function sendEmail(to: string, subject: string, body: string): void {
  window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function sendText(phone: string, body: string): void {
  const digits = phone.replace(/\D/g, '');
  const isIOS = typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
  const sep = isIOS ? '&' : '?';
  window.location.href = `sms:${digits}${sep}body=${encodeURIComponent(body)}`;
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadAsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function printContent(content: string): void {
  const w = window.open('', '_blank');
  if (!w) return;
  w.document.write(
    `<!doctype html><html><head><title>Print Punch List</title><style>body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#111}pre{font-family:ui-monospace,monospace;font-size:12px;white-space:pre-wrap;line-height:1.5}</style></head><body><pre>${escapeHtml(content)}</pre></body></html>`,
  );
  w.document.close();
  w.focus();
  w.print();
}

export interface PrintPunchReportOptions {
  siteAddress: string;
  subtitle?: string;
  companyName?: string;
  preparedBy?: string;
  items: PunchItem[];
  photoDataUrls?: Record<string, string[]>;
}

/** Opens a clean, standardized, printer-friendly punch report with optional selected photos. */
export function printPunchReport(options: PrintPunchReportOptions): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;

  const { siteAddress, subtitle, companyName, preparedBy, items, photoDataUrls = {} } = options;
  const activeItems = items.filter((i) => i.status !== 'na');
  const doneCount = items.filter((i) => i.status === 'done').length;
  const wipCount = items.filter((i) => i.status === 'wip').length;
  const openCount = items.filter((i) => i.status === 'pending').length;
  const naCount = items.filter((i) => i.status === 'na').length;
  const pct = activeItems.length > 0 ? Math.round((doneCount / activeItems.length) * 100) : 0;

  const grouped = new Map<string, PunchItem[]>();
  for (const item of items) {
    const trade = item.trade || 'Uncategorized';
    const list = grouped.get(trade) ?? [];
    list.push(item);
    grouped.set(trade, list);
  }

  const sectionsHtml = [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([trade, list]) => {
      const rows = list
        .map((item, idx) => {
          const statusLabel =
            item.status === 'done'
              ? 'DONE'
              : item.status === 'wip'
                ? 'WIP'
                : item.status === 'na'
                  ? 'N/A'
                  : 'OPEN';
          const statusClass =
            item.status === 'done'
              ? 'badge-done'
              : item.status === 'wip'
                ? 'badge-wip'
                : item.status === 'na'
                  ? 'badge-na'
                  : 'badge-open';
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
          const photos = photoDataUrls[item.id] ?? [];
          const photoHtml = photos.length
            ? `<div class="photo-row">${photos
                .map((src) => `<img src="${src}" alt="Item photo" />`)
                .join('')}</div>`
            : '';

          return `
            <tr class="${item.status === 'done' || item.status === 'na' ? 'row-muted' : ''}">
              <td class="col-num">${idx + 1}</td>
              <td class="col-box"><span class="checkbox">${item.status === 'done' ? '✓' : ''}</span></td>
              <td class="col-desc">
                <div class="item-text">${escapeHtml(item.text)}</div>
                ${metaParts.length ? `<div class="item-meta">${escapeHtml(metaParts.join(' · '))}</div>` : ''}
                ${item.notes ? `<div class="item-notes">Notes: ${escapeHtml(item.notes)}</div>` : ''}
                ${photoHtml}
              </td>
              <td class="col-status"><span class="badge ${statusClass}">${statusLabel}</span></td>
            </tr>`;
        })
        .join('');

      return `
        <section class="trade-section">
          <h2>${escapeHtml(trade)} <span>(${list.length})</span></h2>
          <table>
            <thead>
              <tr><th>#</th><th></th><th>Deficiency / Scope</th><th>Status</th></tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </section>`;
    })
    .join('');

  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  w.document.write(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Punch List — ${escapeHtml(siteAddress)}</title>
<style>
  @page { margin: 0.6in; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #16181d; margin: 0; font-size: 12px; line-height: 1.45; }
  .header { border-bottom: 2.5px solid #500000; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
  .brand { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #500000; margin-bottom: 4px; }
  h1 { margin: 0; font-size: 20px; font-weight: 800; }
  .sub { color: #555; font-size: 12px; margin-top: 2px; }
  .meta-right { text-align: right; font-size: 11px; color: #555; }
  .stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 18px; }
  .stat { border: 1px solid #d9dce3; border-radius: 6px; padding: 8px 10px; background: #f8f9fb; }
  .stat-val { font-size: 16px; font-weight: 800; color: #111; }
  .stat-lbl { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: #666; }
  .trade-section { margin-bottom: 18px; page-break-inside: avoid; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; background: #f2f3f6; padding: 6px 10px; border-left: 3px solid #500000; margin: 0 0 6px; }
  h2 span { font-weight: 500; color: #666; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #666; border-bottom: 1px solid #ccc; padding: 5px 6px; }
  td { border-bottom: 1px solid #e6e8ee; padding: 7px 6px; vertical-align: top; }
  .col-num { width: 28px; color: #777; font-weight: 600; }
  .col-box { width: 26px; }
  .checkbox { display: inline-flex; width: 14px; height: 14px; border: 1.5px solid #444; border-radius: 3px; align-items: center; justify-content: center; font-size: 10px; font-weight: 800; }
  .col-status { width: 64px; text-align: right; }
  .item-text { font-weight: 600; color: #111; }
  .item-meta { font-size: 11px; color: #555; margin-top: 2px; }
  .item-notes { font-size: 11px; color: #444; margin-top: 2px; font-style: italic; }
  .row-muted .item-text { color: #666; text-decoration: line-through; }
  .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
  .badge-open { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
  .badge-wip { background: #fffbeb; color: #b45309; border: 1px solid #fde68a; }
  .badge-done { background: #f0fdf4; color: #15803d; border: 1px solid #bbf7d0; }
  .badge-na { background: #f3f4f6; color: #4b5563; border: 1px solid #d1d5db; }
  .photo-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
  .photo-row img { width: 88px; height: 66px; object-fit: cover; border-radius: 4px; border: 1px solid #ccc; }
  .footer { margin-top: 24px; padding-top: 8px; border-top: 1px solid #ddd; font-size: 10px; color: #777; display: flex; justify-content: space-between; }
  .no-print { margin-bottom: 14px; display: flex; gap: 8px; }
  .no-print button { padding: 8px 14px; border-radius: 8px; border: 1px solid #500000; background: #500000; color: #fff; font-weight: 600; cursor: pointer; }
  @media print { .no-print { display: none !important; } }
</style>
</head>
<body>
  <div class="no-print">
    <button onclick="window.print()">Print Report</button>
    <button style="background:#fff;color:#333;border-color:#ccc" onclick="window.close()">Close</button>
  </div>
  <header class="header">
    <div>
      <div class="brand">${escapeHtml(companyName || 'The Condenser · BuildCore')}</div>
      <h1>${escapeHtml(siteAddress)}</h1>
      ${subtitle ? `<div class="sub">${escapeHtml(subtitle)}</div>` : ''}
    </div>
    <div class="meta-right">
      <div><strong>Date:</strong> ${escapeHtml(dateStr)}</div>
      ${preparedBy ? `<div><strong>Prepared by:</strong> ${escapeHtml(preparedBy)}</div>` : ''}
      <div><strong>Completion:</strong> ${pct}%</div>
    </div>
  </header>
  <div class="stats">
    <div class="stat"><div class="stat-val">${items.length}</div><div class="stat-lbl">Total</div></div>
    <div class="stat"><div class="stat-val">${openCount}</div><div class="stat-lbl">Open</div></div>
    <div class="stat"><div class="stat-val">${wipCount}</div><div class="stat-lbl">WIP</div></div>
    <div class="stat"><div class="stat-val">${doneCount}</div><div class="stat-lbl">Done</div></div>
    <div class="stat"><div class="stat-val">${naCount}</div><div class="stat-lbl">N/A</div></div>
  </div>
  ${sectionsHtml || '<p>No punch items included in this report.</p>'}
  <footer class="footer">
    <span>Generated by The Condenser · Built for the field</span>
    <span>${escapeHtml(siteAddress)} · ${escapeHtml(dateStr)}</span>
  </footer>
</body>
</html>`);
  w.document.close();
  w.focus();
  return true;
}

export async function nativeShare(title: string, text: string): Promise<boolean> {
  if (!navigator.share) return false;
  try {
    await navigator.share({ title, text });
    return true;
  } catch {
    return false;
  }
}
