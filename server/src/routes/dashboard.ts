import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { getUserOrgContext, tenantScopeWhere } from '../lib/org-access.js';
import {
  buildWeeklyClosedActivity,
  isItemOpen,
  isItemOverdue,
  localDateIso,
  summarizeExtendedHeroes,
} from '../services/dashboard-metrics.js';

export const dashboardRouter = Router();

const STAGES = ['Pre-construction', 'Framing', 'Drywall', 'Paint', 'Trim', 'Tile', 'Punch', 'Complete'];

function parseDate(s: string | null | undefined): Date | null {
  if (!s) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? `${s.trim()}T12:00:00` : s;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function relTime(d: Date, now: Date): string {
  const days = daysBetween(d, now);
  if (days <= 0) return 'today';
  if (days === 1) return '1d';
  if (days < 7) return `${days}d`;
  if (days < 30) return `${Math.round(days / 7)}w`;
  return `${Math.round(days / 30)}mo`;
}

// GET /api/dashboard — real per-tenant rollup across sites, items, and communications
dashboardRouter.get('/', async (req, res) => {
  const ctx = await getUserOrgContext(req.user!.userId);
  const now = new Date();
  const todayIso = localDateIso(now);

  const [projects, recentCommCount] = await Promise.all([
    prisma.project.findMany({
      where: tenantScopeWhere(ctx),
      include: { items: true },
    }),
    prisma.communicationLog.count({
      where: {
        ...tenantScopeWhere(ctx),
        sentAt: { gte: new Date(now.getTime() - 7 * 86400000) },
      },
    }),
  ]);

  const allItems = projects.flatMap((project) => project.items);

  // ── Hero metrics
  const punchHeroes = summarizeExtendedHeroes(allItems, now);
  const activeHomes = projects.filter((p) => p.stage !== 'Complete').length;
  const completed = projects.filter((p) => p.stage === 'Complete');
  const completedThisMonth = completed.filter((p) => {
    const c = parseDate(p.completedAt);
    return c && c.getFullYear() === now.getFullYear() && c.getMonth() === now.getMonth();
  }).length;
  const completedThisQuarter = completed.filter((p) => {
    const c = parseDate(p.completedAt);
    return (
      c &&
      c.getFullYear() === now.getFullYear() &&
      Math.floor(c.getMonth() / 3) === Math.floor(now.getMonth() / 3)
    );
  }).length;
  const buildDurations = completed
    .map((p) => {
      const s = parseDate(p.startDate);
      const c = parseDate(p.completedAt);
      return s && c ? daysBetween(s, c) : null;
    })
    .filter((d): d is number => d !== null && d > 0);
  const avgBuildDays = buildDurations.length
    ? Math.round(buildDurations.reduce((a, b) => a + b, 0) / buildDurations.length)
    : null;

  // ── Sites by stage (only non-empty, canonical order)
  const stageData = STAGES.map((stage) => ({
    stage,
    count: projects.filter((p) => p.stage === stage).length,
  })).filter((d) => d.count > 0);

  // ── Build velocity — avg build days by completion month, last 6 months
  const monthBuckets: Record<string, number[]> = {};
  for (const p of completed) {
    const s = parseDate(p.startDate);
    const c = parseDate(p.completedAt);
    if (!s || !c) continue;
    const key = `${c.getFullYear()}-${c.getMonth()}`;
    (monthBuckets[key] ||= []).push(daysBetween(s, c));
  }
  const velocity: { month: string; avgDays: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    const bucket = monthBuckets[key];
    if (bucket && bucket.length) {
      velocity.push({
        month: d.toLocaleDateString('en-US', { month: 'short' }),
        avgDays: Math.round(bucket.reduce((a, b) => a + b, 0) / bucket.length),
      });
    }
  }

  // ── Punch items closed per week
  const punchActivity = buildWeeklyClosedActivity(allItems, now);

  // ── Busiest trades — open (pending/wip, excluding done & na) items per trade
  const tradeMap: Record<string, { count: number; homes: Set<string> }> = {};
  for (const p of projects) {
    for (const it of p.items) {
      if (!isItemOpen(it.status)) continue;
      const t = it.trade || 'Uncategorized';
      (tradeMap[t] ||= { count: 0, homes: new Set() }).count++;
      tradeMap[t].homes.add(p.id);
    }
  }
  const tradeLoad = Object.entries(tradeMap)
    .map(([name, v]) => ({ name, value: v.count, count: v.homes.size }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // ── Needs attention — timezone-safe overdue items (dueDate < todayIso, open only)
  const overdueByProject: Record<string, { address: string; count: number; trades: Set<string>; worst: number }> = {};
  const todayMid = parseDate(todayIso)!;
  for (const p of projects) {
    for (const it of p.items) {
      if (!isItemOverdue(it.dueDate, it.status, now)) continue;
      const due = parseDate(it.dueDate)!;
      const rec = (overdueByProject[p.id] ||= {
        address: p.address,
        count: 0,
        trades: new Set(),
        worst: 0,
      });
      rec.count++;
      rec.trades.add(it.trade || 'Uncategorized');
      rec.worst = Math.max(rec.worst, Math.max(1, daysBetween(due, todayMid)));
    }
  }
  const needsAttention = Object.entries(overdueByProject)
    .sort(([, a], [, b]) => b.worst - a.worst)
    .slice(0, 6)
    .map(([id, r]) => ({
      id,
      projectId: id,
      title: r.address,
      subtitle: `${r.count} overdue punch item${r.count > 1 ? 's' : ''} · ${[...r.trades][0]}`,
      timestamp: `${r.worst}d`,
      accent: 'warn' as const,
    }));

  // ── Upcoming closes — sites with target date in the next 21 days, not complete
  const upcoming = projects
    .filter((p) => p.stage !== 'Complete')
    .map((p) => ({ p, t: parseDate(p.targetDate) }))
    .filter(
      (x): x is { p: (typeof projects)[number]; t: Date } =>
        x.t !== null && daysBetween(todayMid, x.t) >= 0 && daysBetween(todayMid, x.t) <= 21,
    )
    .sort((a, b) => a.t.getTime() - b.t.getTime())
    .slice(0, 5)
    .map(({ p, t }) => ({
      id: p.id,
      projectId: p.id,
      title: p.address,
      subtitle: `Target close: ${daysBetween(todayMid, t)}d`,
      timestamp: t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      accent: 'info' as const,
    }));

  // ── Recent activity — most recently touched items across all sites
  const recentItems = projects
    .flatMap((p) => p.items.map((it) => ({ it, address: p.address, projectId: p.id })))
    .sort((a, b) => new Date(b.it.updatedAt).getTime() - new Date(a.it.updatedAt).getTime())
    .slice(0, 6)
    .map(({ it, address, projectId }) => ({
      id: it.id,
      projectId,
      title: `${it.status === 'done' ? 'Completed' : it.status === 'na' ? 'Marked N/A' : 'Punch item'} · ${address}`,
      subtitle: it.text.length > 60 ? it.text.slice(0, 57) + '…' : it.text,
      timestamp: relTime(new Date(it.updatedAt), now),
      accent: it.status === 'done' ? ('success' as const) : undefined,
    }));

  res.json({
    heroes: {
      ...punchHeroes,
      activeHomes,
      completedThisMonth,
      completedThisQuarter,
      avgBuildDays,
      recentCommunications: recentCommCount,
    },
    stageData,
    velocity,
    punchActivity,
    tradeLoad,
    needsAttention,
    upcoming,
    recentActivity: recentItems,
    hasProjects: projects.length > 0,
  });
});
