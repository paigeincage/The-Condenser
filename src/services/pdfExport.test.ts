// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { PunchItem } from '../types';
import { buildPunchListPdfDoc } from './pdfExport';

function sampleItem(overrides: Partial<PunchItem>): PunchItem {
  return {
    id: overrides.id ?? 'i1',
    projectId: 'p1',
    text: overrides.text ?? 'Replace cracked tile in master bath',
    trade: overrides.trade ?? 'Tile',
    assignee: 'Apex Tile',
    status: overrides.status ?? 'pending',
    priority: overrides.priority ?? 'normal',
    source: 'Manual',
    sourceFileId: null,
    location: 'Master Bath',
    notes: 'Match grout color',
    sendDate: null,
    dueDate: '2026-12-10',
    etaDate: '2026-12-09',
    etaStatus: 'confirmed',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('standardized PDF report generation', () => {
  it('generates a valid multi-trade PDF document with sanitized filename and N/A support', () => {
    const { doc, filename } = buildPunchListPdfDoc({
      siteAddress: '412 Oak Ridge Ln',
      subtitle: 'Punch · Oak Ridge',
      companyName: 'BuildCore Demo',
      preparedBy: 'Site Superintendent',
      items: [
        sampleItem({ id: '1', trade: 'Tile', status: 'pending', priority: 'hot' }),
        sampleItem({ id: '2', trade: 'Plumbing', status: 'done', text: 'Tighten P-trap under sink' }),
        sampleItem({ id: '3', trade: 'Electrical', status: 'na', text: 'Optional patio speaker prewire' }),
      ],
    });

    expect(filename).toMatch(/^condenser-punch-report-412-oak-ridge-ln-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
    const rawPdf = doc.output('datauristring');
    expect(rawPdf.startsWith('data:application/pdf')).toBe(true);
    expect(rawPdf.length).toBeGreaterThan(500);
  });
});
