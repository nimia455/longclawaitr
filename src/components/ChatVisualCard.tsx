import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Check,
  Copy,
  Download,
  GitBranch,
  LineChart,
  Maximize2,
  Minimize2,
  PieChart,
  Search,
  Table2,
  TrendingUp,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Language } from '../lib/i18n';

export type ChartKind = 'bar' | 'line' | 'area' | 'pie';

export interface ChartSeries {
  name: string;
  values: number[];
  color?: string;
}

export interface ChartVisualSpec {
  kind: 'chart';
  id: string;
  title: string;
  subtitle?: string;
  chartType: ChartKind;
  labels: string[];
  series: ChartSeries[];
  unit?: string;
}

export interface DataTableVisualSpec {
  kind: 'data-table';
  id: string;
  title: string;
  subtitle?: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}

export interface MindMapNode {
  label: string;
  note?: string;
  children?: MindMapNode[];
}

export interface MindMapVisualSpec {
  kind: 'mindmap';
  id: string;
  title: string;
  subtitle?: string;
  root: MindMapNode;
}

export type ChatVisualBlock = ChartVisualSpec | DataTableVisualSpec | MindMapVisualSpec;

const VISUAL_BLOCK_REGEX = /```(chart|data-table|mindmap)\s*\n([\s\S]*?)```/gi;
const INCOMPLETE_VISUAL_TAIL_REGEX = /```(chart|data-table|mindmap)\b[\s\S]*$/i;

// Strictly pure-theme + cool semantic colors (zero orange)
const CHART_PALETTE = [
  '#2563EB', // Cobalt Blue
  '#10B981', // Emerald
  '#6366F1', // Indigo
  '#06B6D4', // Cyan
  '#8B5CF6', // Violet
  '#EC4899', // Rose
  '#64748B', // Slate
];

function sanitizeColor(color: unknown, fallbackIdx: number): string {
  if (typeof color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(color.trim())) {
    const hex = color.trim().toLowerCase();
    // Avoid orange hues to preserve monochrome + cool palette
    if (/^#(f[5-9a-f]|e[6-9a-f]|d[6-9a-f])[5-9a-b][0-4]/i.test(hex)) {
      return CHART_PALETTE[fallbackIdx % CHART_PALETTE.length];
    }
    return color.trim();
  }
  return CHART_PALETTE[fallbackIdx % CHART_PALETTE.length];
}

function normalizeMindMapNode(raw: any, depth = 0): MindMapNode | null {
  if (!raw || typeof raw !== 'object' || depth > 5) return null;
  const label = String(raw.label ?? raw.title ?? raw.name ?? '').trim();
  if (!label) return null;
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 260) : undefined;
  const rawChildren = Array.isArray(raw.children) ? raw.children : [];
  const children = rawChildren
    .slice(0, 12)
    .map((c: any) => normalizeMindMapNode(c, depth + 1))
    .filter((c: MindMapNode | null): c is MindMapNode => Boolean(c));
  return {
    label: label.slice(0, 80),
    note: note || undefined,
    children: children.length > 0 ? children : undefined,
  };
}

export function extractChatVisualBlocks(text: string): ChatVisualBlock[] {
  if (!text) return [];
  const results: ChatVisualBlock[] = [];
  let idx = 0;

  VISUAL_BLOCK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = VISUAL_BLOCK_REGEX.exec(text)) !== null) {
    const blockType = match[1].toLowerCase();
    const rawJson = match[2].trim();
    if (!rawJson) continue;

    try {
      const parsed = JSON.parse(rawJson);
      if (!parsed || typeof parsed !== 'object') continue;

      if (blockType === 'chart') {
        const labels = Array.isArray(parsed.labels)
          ? parsed.labels.map((l: unknown) => String(l ?? '').slice(0, 40)).slice(0, 24)
          : [];
        const rawSeries = Array.isArray(parsed.series)
          ? parsed.series
          : Array.isArray(parsed.values)
            ? [{ name: String(parsed.seriesName || parsed.title || 'Value'), values: parsed.values }]
            : [];

        const series: ChartSeries[] = rawSeries
          .slice(0, 6)
          .map((s: any, sIdx: number) => ({
            name: String(s?.name || `Series ${sIdx + 1}`).slice(0, 40),
            values: (Array.isArray(s?.values) ? s.values : [])
              .slice(0, labels.length || 24)
              .map((v: unknown) => {
                const n = Number(v);
                return Number.isFinite(n) ? n : 0;
              }),
            color: sanitizeColor(s?.color, sIdx),
          }))
          .filter((s: ChartSeries) => s.values.length > 0);

        if (labels.length > 0 && series.length > 0) {
          const t = String(parsed.type || parsed.chartType || 'bar').toLowerCase();
          const chartType: ChartKind =
            t === 'line' || t === 'area' || t === 'pie' || t === 'donut'
              ? t === 'donut'
                ? 'pie'
                : (t as ChartKind)
              : 'bar';

          results.push({
            kind: 'chart',
            id: `vis-chart-${idx++}`,
            title: String(parsed.title || 'Interactive Chart').slice(0, 100),
            subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 140) : undefined,
            chartType,
            labels,
            series,
            unit: typeof parsed.unit === 'string' ? parsed.unit.slice(0, 16) : undefined,
          });
        }
      } else if (blockType === 'data-table') {
        const columns: string[] = Array.isArray(parsed.columns)
          ? parsed.columns.map((c: unknown) => String(c ?? '').slice(0, 48)).slice(0, 12)
          : [];
        const rows = Array.isArray(parsed.rows)
          ? parsed.rows
              .slice(0, 100)
              .filter((r: unknown): r is unknown[] => Array.isArray(r))
              .map((r: unknown[]) =>
                columns.map((_: string, cIdx: number) => {
                  const cell = r[cIdx];
                  if (typeof cell === 'number' && Number.isFinite(cell)) return cell;
                  return String(cell ?? '').slice(0, 160);
                })
              )
          : [];

        if (columns.length > 0 && rows.length > 0) {
          results.push({
            kind: 'data-table',
            id: `vis-table-${idx++}`,
            title: String(parsed.title || 'Interactive Table').slice(0, 100),
            subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 140) : undefined,
            columns,
            rows,
          });
        }
      } else if (blockType === 'mindmap') {
        const root = normalizeMindMapNode(parsed.root ?? parsed);
        if (root) {
          results.push({
            kind: 'mindmap',
            id: `vis-map-${idx++}`,
            title: String(parsed.title || root.label || 'Mind Map').slice(0, 100),
            subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 140) : undefined,
            root,
          });
        }
      }
    } catch {
      // Ignore malformed JSON blocks safely
    }
  }

  return results;
}

export function hasIncompleteVisualBlock(text: string): 'chart' | 'data-table' | 'mindmap' | null {
  if (!text) return null;
  const withoutComplete = text.replace(VISUAL_BLOCK_REGEX, '');
  const m = withoutComplete.match(INCOMPLETE_VISUAL_TAIL_REGEX);
  if (!m) return null;
  const kind = m[1].toLowerCase();
  if (kind === 'chart' || kind === 'data-table' || kind === 'mindmap') return kind;
  return null;
}

export function stripChatVisualBlocks(text: string, hideIncompleteTail = false): string {
  if (!text) return '';
  let out = text.replace(VISUAL_BLOCK_REGEX, '');
  if (hideIncompleteTail) {
    out = out.replace(INCOMPLETE_VISUAL_TAIL_REGEX, '');
  }
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

function formatNum(value: number, unit?: string): string {
  const abs = Math.abs(value);
  let formatted: string;
  if (abs >= 1_000_000) {
    formatted = `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  } else if (abs >= 10_000) {
    formatted = `${(value / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  } else if (Number.isInteger(value)) {
    formatted = value.toLocaleString();
  } else {
    formatted = value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  }
  if (!unit) return formatted;
  if (unit === '$' || unit === '€' || unit === '£' || unit === '₺') return `${unit}${formatted}`;
  if (unit === '%') return `${formatted}%`;
  return `${formatted} ${unit}`;
}

function downloadCsvFile(filename: string, csvText: string): void {
  try {
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch {
    // Ignore download failure
  }
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/* ============================================================================
 * 1. INTERACTIVE SVG CHART CARD (Bar / Line / Area / Donut Pie)
 * ========================================================================== */
function InteractiveChartCard({
  spec,
  lang,
}: {
  spec: ChartVisualSpec;
  lang: Language;
}) {
  const tr = lang === 'tr';
  const [viewType, setViewType] = useState<ChartKind>(spec.chartType);
  const [hiddenSeries, setHiddenSeries] = useState<Record<number, boolean>>({});
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [copiedCsv, setCopiedCsv] = useState(false);

  const activeSeries = useMemo(
    () =>
      spec.series
        .map((s, originalIdx) => ({ ...s, originalIdx }))
        .filter((s) => !hiddenSeries[s.originalIdx]),
    [spec.series, hiddenSeries]
  );

  const effectiveSeries = activeSeries.length > 0 ? activeSeries : [{ ...spec.series[0], originalIdx: 0 }];

  const { minVal, maxVal } = useMemo(() => {
    let min = 0;
    let max = 0;
    for (const s of effectiveSeries) {
      for (const v of s.values) {
        if (v > max) max = v;
        if (v < min) min = v;
      }
    }
    if (max === min) max = min + 10;
    return { minVal: min, maxVal: max * 1.1 };
  }, [effectiveSeries]);

  const handleExportCsv = () => {
    const header = ['Label', ...spec.series.map((s) => s.name)].map(escapeCsvCell).join(',');
    const lines = spec.labels.map((label, i) =>
      [label, ...spec.series.map((s) => s.values[i] ?? 0)].map(escapeCsvCell).join(',')
    );
    const csv = [header, ...lines].join('\n');
    downloadCsvFile(`${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'chart'}.csv`, csv);
    setCopiedCsv(true);
    setTimeout(() => setCopiedCsv(false), 1800);
  };

  // SVG layout metrics
  const width = 620;
  const height = 248;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const labelCount = Math.max(1, spec.labels.length);
  const range = Math.max(1e-6, maxVal - minVal);
  const yFor = (v: number) => padTop + plotH - ((v - minVal) / range) * plotH;
  const zeroY = yFor(0);

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const val = minVal + range * ratio;
    return { val, y: yFor(val) };
  });

  // Pie / Donut geometry (uses first active series)
  const pieSeries = effectiveSeries[0];
  const pieData = useMemo(() => {
    const raw = spec.labels.map((label, i) => ({
      label,
      value: Math.max(0, pieSeries.values[i] ?? 0),
      color: CHART_PALETTE[i % CHART_PALETTE.length],
    }));
    const total = raw.reduce((acc, item) => acc + item.value, 0) || 1;
    let cursor = -Math.PI / 2;
    return {
      total,
      slices: raw.map((item, i) => {
        const angle = (item.value / total) * Math.PI * 2;
        const start = cursor;
        const end = cursor + angle;
        cursor = end;
        return { ...item, index: i, pct: (item.value / total) * 100, start, end };
      }),
    };
  }, [spec.labels, pieSeries]);

  const describeDonutArc = (
    cx: number,
    cy: number,
    rOuter: number,
    rInner: number,
    startAngle: number,
    endAngle: number
  ) => {
    const clampedEnd = endAngle - startAngle >= Math.PI * 1.999 ? startAngle + Math.PI * 1.999 : endAngle;
    const largeArc = clampedEnd - startAngle > Math.PI ? 1 : 0;
    const x1 = cx + rOuter * Math.cos(startAngle);
    const y1 = cy + rOuter * Math.sin(startAngle);
    const x2 = cx + rOuter * Math.cos(clampedEnd);
    const y2 = cy + rOuter * Math.sin(clampedEnd);
    const x3 = cx + rInner * Math.cos(clampedEnd);
    const y3 = cy + rInner * Math.sin(clampedEnd);
    const x4 = cx + rInner * Math.cos(startAngle);
    const y4 = cy + rInner * Math.sin(startAngle);
    return `M ${x1} ${y1} A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 ${largeArc} 0 ${x4} ${y4} Z`;
  };

  const viewModes: Array<{ id: ChartKind; label: string; Icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'bar', label: tr ? 'Çubuk' : 'Bar', Icon: BarChart3 },
    { id: 'line', label: tr ? 'Çizgi' : 'Line', Icon: LineChart },
    { id: 'area', label: tr ? 'Alan' : 'Area', Icon: TrendingUp },
    { id: 'pie', label: tr ? 'Pasta' : 'Pie', Icon: PieChart },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="my-4 rounded-2xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-2.5 bg-[var(--surf)]/60">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[var(--tx)] shrink-0" />
            <h4 className="text-[13.5px] font-semibold text-[var(--tx)] truncate">{spec.title}</h4>
          </div>
          {spec.subtitle && (
            <p className="text-[11.5px] text-[var(--mut)] mt-0.5 truncate">{spec.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex items-center rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-0.5">
            {viewModes.map(({ id, label, Icon }) => {
              const active = viewType === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setViewType(id);
                    setHoveredIdx(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 min-h-[28px] rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--editorial-accent)] text-[var(--on)]'
                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                  title={label}
                >
                  <Icon className="w-3 h-3" />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1 px-2.5 min-h-[30px] rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[11px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
            title={tr ? 'CSV İndir' : 'Export CSV'}
          >
            {copiedCsv ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Download className="w-3.5 h-3.5" />}
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Interactive Chart Body */}
      <div className="p-3.5 sm:p-4 bg-[var(--bg)]">
        {viewType === 'pie' ? (
          <div className="flex flex-col sm:flex-row items-center gap-5 py-1">
            <div className="relative w-48 h-48 shrink-0">
              <svg viewBox="0 0 200 200" className="w-full h-full overflow-visible">
                {pieData.slices.map((slice) => {
                  const isHovered = hoveredIdx === slice.index;
                  const rOuter = isHovered ? 88 : 82;
                  return (
                    <path
                      key={slice.index}
                      d={describeDonutArc(100, 100, rOuter, 50, slice.start, slice.end)}
                      fill={slice.color}
                      opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                      className="transition-all duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(slice.index)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(isHovered ? null : slice.index)}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
                <span className="text-[10.5px] text-[var(--mut)] truncate max-w-[92px]">
                  {hoveredIdx !== null ? pieData.slices[hoveredIdx]?.label : tr ? 'Toplam' : 'Total'}
                </span>
                <span className="text-sm font-semibold tabular-nums text-[var(--tx)]">
                  {hoveredIdx !== null
                    ? formatNum(pieData.slices[hoveredIdx]?.value ?? 0, spec.unit)
                    : formatNum(pieData.total, spec.unit)}
                </span>
                {hoveredIdx !== null && (
                  <span className="text-[10.5px] tabular-nums text-[var(--mut)]">
                    {pieData.slices[hoveredIdx]?.pct.toFixed(1)}%
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 w-full grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {pieData.slices.map((slice) => {
                const isHovered = hoveredIdx === slice.index;
                return (
                  <button
                    key={slice.index}
                    type="button"
                    onMouseEnter={() => setHoveredIdx(slice.index)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => setHoveredIdx(isHovered ? null : slice.index)}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      isHovered
                        ? 'border-[var(--tx)]/40 bg-[var(--surf)]'
                        : 'border-[var(--bd)]/70 hover:bg-[var(--surf)]/60'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="text-xs font-medium text-[var(--tx)] truncate">{slice.label}</span>
                    </span>
                    <span className="text-[11.5px] tabular-nums text-[var(--mut)] shrink-0">
                      <strong className="font-semibold text-[var(--tx)]">
                        {formatNum(slice.value, spec.unit)}
                      </strong>{' '}
                      ({slice.pct.toFixed(0)}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full min-w-[360px] h-auto select-none"
              role="img"
              aria-label={spec.title}
            >
              {/* Horizontal Gridlines & Y Labels */}
              {gridTicks.map((tick, tIdx) => (
                <g key={tIdx}>
                  <line
                    x1={padLeft}
                    y1={tick.y}
                    x2={width - padRight}
                    y2={tick.y}
                    stroke="var(--bd)"
                    strokeDasharray={tIdx === 0 ? undefined : '3 3'}
                    strokeWidth={1}
                  />
                  <text
                    x={padLeft - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fill="var(--mut)"
                    fontSize="10.5"
                    className="tabular-nums"
                  >
                    {formatNum(tick.val, spec.unit)}
                  </text>
                </g>
              ))}

              {/* Bar Chart */}
              {viewType === 'bar' &&
                spec.labels.map((_, idx) => {
                  const groupW = plotW / labelCount;
                  const innerPad = Math.min(12, groupW * 0.18);
                  const usableW = Math.max(8, groupW - innerPad * 2);
                  const barW = Math.min(36, usableW / effectiveSeries.length - (effectiveSeries.length > 1 ? 3 : 0));
                  const totalBarsW = barW * effectiveSeries.length + Math.max(0, effectiveSeries.length - 1) * 3;
                  const startX = padLeft + idx * groupW + (groupW - totalBarsW) / 2;
                  const isHovered = hoveredIdx === idx;

                  return (
                    <g
                      key={idx}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(isHovered ? null : idx)}
                      className="cursor-pointer"
                    >
                      <rect
                        x={padLeft + idx * groupW}
                        y={padTop}
                        width={groupW}
                        height={plotH}
                        fill={isHovered ? 'var(--surf)' : 'transparent'}
                        opacity={isHovered ? 0.6 : 0}
                        rx={6}
                      />
                      {effectiveSeries.map((s, sIdx) => {
                        const val = s.values[idx] ?? 0;
                        const yTop = val >= 0 ? yFor(val) : zeroY;
                        const yBot = val >= 0 ? zeroY : yFor(val);
                        const barH = Math.max(2, Math.abs(yBot - yTop));
                        const x = startX + sIdx * (barW + 3);
                        return (
                          <rect
                            key={s.originalIdx}
                            x={x}
                            y={yTop}
                            width={barW}
                            height={barH}
                            rx={4}
                            fill={s.color || CHART_PALETTE[s.originalIdx % CHART_PALETTE.length]}
                            opacity={hoveredIdx === null || isHovered ? 1 : 0.45}
                            className="transition-opacity duration-150"
                          />
                        );
                      })}
                    </g>
                  );
                })}

              {/* Line / Area Chart */}
              {(viewType === 'line' || viewType === 'area') && (
                <>
                  {effectiveSeries.map((s) => {
                    const color = s.color || CHART_PALETTE[s.originalIdx % CHART_PALETTE.length];
                    const pts = spec.labels.map((_, idx) => {
                      const x =
                        labelCount === 1
                          ? padLeft + plotW / 2
                          : padLeft + (idx / (labelCount - 1)) * plotW;
                      const y = yFor(s.values[idx] ?? 0);
                      return { x, y };
                    });
                    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
                    const areaD = `${lineD} L ${pts[pts.length - 1].x} ${zeroY} L ${pts[0].x} ${zeroY} Z`;

                    return (
                      <g key={s.originalIdx}>
                        {viewType === 'area' && (
                          <path d={areaD} fill={color} fillOpacity={0.14} />
                        )}
                        <path
                          d={lineD}
                          fill="none"
                          stroke={color}
                          strokeWidth={2.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {pts.map((p, idx) => (
                          <circle
                            key={idx}
                            cx={p.x}
                            cy={p.y}
                            r={hoveredIdx === idx ? 5.2 : 3.2}
                            fill="var(--bg)"
                            stroke={color}
                            strokeWidth={2.2}
                          />
                        ))}
                      </g>
                    );
                  })}

                  {/* Invisible interactive columns for crisp hover/tap */}
                  {spec.labels.map((_, idx) => {
                    const colW = plotW / labelCount;
                    const cx =
                      labelCount === 1
                        ? padLeft + plotW / 2
                        : padLeft + (idx / (labelCount - 1)) * plotW;
                    return (
                      <g key={idx}>
                        {hoveredIdx === idx && (
                          <line
                            x1={cx}
                            y1={padTop}
                            x2={cx}
                            y2={padTop + plotH}
                            stroke="var(--tx)"
                            strokeOpacity={0.25}
                            strokeDasharray="3 3"
                          />
                        )}
                        <rect
                          x={labelCount === 1 ? padLeft : cx - colW / 2}
                          y={padTop}
                          width={colW}
                          height={plotH}
                          fill="transparent"
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredIdx(idx)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          onClick={() => setHoveredIdx(hoveredIdx === idx ? null : idx)}
                        />
                      </g>
                    );
                  })}
                </>
              )}

              {/* X Axis Labels */}
              {spec.labels.map((label, idx) => {
                const step = labelCount > 10 ? Math.ceil(labelCount / 8) : 1;
                if (idx % step !== 0 && idx !== labelCount - 1) return null;
                const x =
                  viewType === 'bar'
                    ? padLeft + (idx + 0.5) * (plotW / labelCount)
                    : labelCount === 1
                      ? padLeft + plotW / 2
                      : padLeft + (idx / (labelCount - 1)) * plotW;
                return (
                  <text
                    key={idx}
                    x={x}
                    y={height - 12}
                    textAnchor="middle"
                    fill={hoveredIdx === idx ? 'var(--tx)' : 'var(--mut)'}
                    fontWeight={hoveredIdx === idx ? 600 : 400}
                    fontSize="10.5"
                  >
                    {label.length > 12 ? `${label.slice(0, 11)}…` : label}
                  </text>
                );
              })}
            </svg>
          </div>
        )}

        {/* Active Inspector Tooltip Strip + Interactive Legend */}
        <div className="mt-3 pt-2.5 border-t border-[var(--bd)]/75 flex flex-wrap items-center justify-between gap-2 text-xs">
          {hoveredIdx !== null && spec.labels[hoveredIdx] !== undefined ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-[var(--tx)]">{spec.labels[hoveredIdx]}:</span>
              {effectiveSeries.map((s) => (
                <span key={s.originalIdx} className="inline-flex items-center gap-1.5 tabular-nums text-[var(--tx)]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: s.color || CHART_PALETTE[s.originalIdx % CHART_PALETTE.length] }}
                  />
                  <span className="text-[var(--mut)]">{s.name}:</span>
                  <strong>{formatNum(s.values[hoveredIdx] ?? 0, spec.unit)}</strong>
                </span>
              ))}
            </div>
          ) : (
            <span className="text-[11.5px] text-[var(--mut)]">
              {tr ? 'Değerleri görmek için grafikte gezin veya dokunun' : 'Hover or tap any point to inspect values'}
            </span>
          )}

          {spec.series.length > 1 && viewType !== 'pie' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {spec.series.map((s, sIdx) => {
                const hidden = Boolean(hiddenSeries[sIdx]);
                return (
                  <button
                    key={sIdx}
                    type="button"
                    onClick={() =>
                      setHiddenSeries((prev) => ({ ...prev, [sIdx]: !prev[sIdx] }))
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[11px] font-medium transition-opacity cursor-pointer ${
                      hidden
                        ? 'opacity-40 border-[var(--bd)] text-[var(--mut)] line-through'
                        : 'border-[var(--bd)] bg-[var(--surf)] text-[var(--tx)]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color || CHART_PALETTE[sIdx % CHART_PALETTE.length] }}
                    />
                    <span>{s.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/* ============================================================================
 * 2. INTERACTIVE SORTABLE & FILTERABLE DATA TABLE CARD
 * ========================================================================== */
function parseSortableValue(val: string | number): number | string {
  if (typeof val === 'number') return val;
  const cleaned = val.replace(/[$,€£₺%\s,]/g, '').trim();
  if (cleaned !== '' && !Number.isNaN(Number(cleaned))) {
    return Number(cleaned);
  }
  return val.toLowerCase();
}

function InteractiveTableCard({
  spec,
  lang,
}: {
  spec: DataTableVisualSpec;
  lang: Language;
}) {
  const tr = lang === 'tr';
  const [query, setQuery] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [copied, setCopied] = useState(false);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? spec.rows.filter((row) => row.some((cell) => String(cell).toLowerCase().includes(q)))
      : [...spec.rows];

    if (sortCol !== null) {
      list.sort((a, b) => {
        const av = parseSortableValue(a[sortCol] ?? '');
        const bv = parseSortableValue(b[sortCol] ?? '');
        let cmp = 0;
        if (typeof av === 'number' && typeof bv === 'number') {
          cmp = av - bv;
        } else {
          cmp = String(av).localeCompare(String(bv));
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [spec.rows, query, sortCol, sortDir]);

  const toggleSort = (colIdx: number) => {
    if (sortCol === colIdx) {
      if (sortDir === 'asc') setSortDir('desc');
      else {
        setSortCol(null);
        setSortDir('asc');
      }
    } else {
      setSortCol(colIdx);
      setSortDir('asc');
    }
  };

  const buildCsv = () => {
    const header = spec.columns.map(escapeCsvCell).join(',');
    const lines = filteredAndSorted.map((r) => r.map(escapeCsvCell).join(','));
    return [header, ...lines].join('\n');
  };

  const handleCopyCsv = async () => {
    try {
      await navigator.clipboard.writeText(buildCsv());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      downloadCsvFile(`${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'table'}.csv`, buildCsv());
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="my-4 rounded-2xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-2.5 bg-[var(--surf)]/60">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Table2 className="w-4 h-4 text-[var(--tx)] shrink-0" />
            <h4 className="text-[13.5px] font-semibold text-[var(--tx)] truncate">{spec.title}</h4>
            <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0">
              {filteredAndSorted.length}/{spec.rows.length}
            </span>
          </div>
          {spec.subtitle && (
            <p className="text-[11.5px] text-[var(--mut)] mt-0.5 truncate">{spec.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {spec.rows.length >= 3 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--mut)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr ? 'Filtrele…' : 'Filter…'}
                className="h-7.5 w-32 sm:w-40 pl-7.5 pr-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none focus:border-[var(--tx)]/40"
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => void handleCopyCsv()}
            className="inline-flex items-center gap-1 px-2.5 h-7.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[11px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? (tr ? 'Kopyalandı' : 'Copied') : 'CSV'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsvFile(
                `${spec.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'table'}.csv`,
                buildCsv()
              )
            }
            className="inline-flex items-center justify-center w-7.5 h-7.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[var(--tx)] transition-colors cursor-pointer"
            title={tr ? 'CSV İndir' : 'Download CSV'}
            aria-label={tr ? 'CSV İndir' : 'Download CSV'}
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Table */}
      <div className="overflow-x-auto bg-[var(--bg)]">
        <table className="w-full text-left border-collapse text-[12.5px]">
          <thead>
            <tr className="border-b border-[var(--bd)] bg-[var(--surf)]/45">
              {spec.columns.map((col, cIdx) => {
                const isSorted = sortCol === cIdx;
                return (
                  <th key={cIdx} className="p-0 font-semibold text-[var(--tx)] whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(cIdx)}
                      className="w-full flex items-center justify-between gap-1.5 px-3.5 py-2.5 text-left hover:bg-[var(--surf)] transition-colors cursor-pointer"
                    >
                      <span>{col}</span>
                      {isSorted ? (
                        sortDir === 'asc' ? (
                          <ArrowUp className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                        ) : (
                          <ArrowDown className="w-3.5 h-3.5 text-[var(--tx)] shrink-0" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-[var(--mut)]/60 shrink-0" />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--bd)]/70">
            {filteredAndSorted.length === 0 ? (
              <tr>
                <td
                  colSpan={spec.columns.length}
                  className="px-4 py-6 text-center text-xs text-[var(--mut)]"
                >
                  {tr ? 'Eşleşen satır bulunamadı.' : 'No matching rows.'}
                </td>
              </tr>
            ) : (
              filteredAndSorted.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-[var(--surf)]/45 transition-colors">
                  {row.map((cell, cIdx) => {
                    const isNum = typeof parseSortableValue(cell) === 'number';
                    return (
                      <td
                        key={cIdx}
                        className={`px-3.5 py-2.5 text-[var(--tx)]/90 ${
                          isNum ? 'tabular-nums font-medium' : ''
                        }`}
                      >
                        {String(cell)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </motion.div>
  );
}

/* ============================================================================
 * 3. INTERACTIVE VISUAL MIND MAP CARD (Expandable Tree + Smooth SVG Bezier)
 * ========================================================================== */
interface LaidOutNode {
  id: string;
  label: string;
  note?: string;
  depth: number;
  branchColor: string;
  x: number;
  y: number;
  w: number;
  h: number;
  parentId: string | null;
  hasChildren: boolean;
  childCount: number;
  collapsed: boolean;
}

function InteractiveMindMapCard({
  spec,
  lang,
}: {
  spec: MindMapVisualSpec;
  lang: Language;
}) {
  const tr = lang === 'tr';
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [selectedId, setSelectedId] = useState<string>('0');
  const [zoom, setZoom] = useState(1);
  const [copiedOutline, setCopiedOutline] = useState(false);

  const layout = useMemo(() => {
    const nodes: LaidOutNode[] = [];
    const edges: Array<{ from: LaidOutNode; to: LaidOutNode; color: string }> = [];
    const nodeH = 38;
    const rowGap = 14;
    const colGap = 54;

    const estimateW = (label: string, depth: number) =>
      Math.min(205, Math.max(depth === 0 ? 128 : 108, label.length * 7.2 + 34));

    let nextY = 24;

    function visit(
      node: MindMapNode,
      id: string,
      depth: number,
      x: number,
      branchIdx: number,
      parent: LaidOutNode | null
    ): { centerY: number; item: LaidOutNode } {
      const children = node.children || [];
      const isCollapsed = Boolean(collapsedIds[id]);
      const w = estimateW(node.label, depth);
      const branchColor =
        depth === 0
          ? 'var(--tx)'
          : CHART_PALETTE[branchIdx % CHART_PALETTE.length];

      if (children.length === 0 || isCollapsed) {
        const y = nextY;
        nextY += nodeH + rowGap;
        const item: LaidOutNode = {
          id,
          label: node.label,
          note: node.note,
          depth,
          branchColor,
          x,
          y,
          w,
          h: nodeH,
          parentId: parent?.id ?? null,
          hasChildren: children.length > 0,
          childCount: children.length,
          collapsed: isCollapsed,
        };
        nodes.push(item);
        if (parent) edges.push({ from: parent, to: item, color: branchColor });
        return { centerY: y + nodeH / 2, item };
      }

      const placeholder: LaidOutNode = {
        id,
        label: node.label,
        note: node.note,
        depth,
        branchColor,
        x,
        y: 0,
        w,
        h: nodeH,
        parentId: parent?.id ?? null,
        hasChildren: true,
        childCount: children.length,
        collapsed: false,
      };
      nodes.push(placeholder);
      if (parent) edges.push({ from: parent, to: placeholder, color: branchColor });

      const childResults = children.map((child, cIdx) =>
        visit(
          child,
          `${id}-${cIdx}`,
          depth + 1,
          x + w + colGap,
          depth === 0 ? cIdx : branchIdx,
          placeholder
        )
      );

      const firstY = childResults[0].centerY;
      const lastY = childResults[childResults.length - 1].centerY;
      const midY = (firstY + lastY) / 2;
      placeholder.y = midY - nodeH / 2;
      return { centerY: midY, item: placeholder };
    }

    visit(spec.root, '0', 0, 24, 0, null);

    let maxX = 480;
    let maxY = 180;
    for (const n of nodes) {
      if (n.x + n.w + 32 > maxX) maxX = n.x + n.w + 32;
      if (n.y + n.h + 28 > maxY) maxY = n.y + n.h + 28;
    }

    return { nodes, edges, width: maxX, height: maxY };
  }, [spec.root, collapsedIds]);

  const selectedNode = useMemo(
    () => layout.nodes.find((n) => n.id === selectedId) || layout.nodes[0] || null,
    [layout.nodes, selectedId]
  );

  const toggleCollapse = (id: string) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const collapseAll = () => {
    const map: Record<string, boolean> = {};
    const walk = (node: MindMapNode, id: string, depth: number) => {
      if (depth >= 1 && node.children && node.children.length > 0) {
        map[id] = true;
      }
      (node.children || []).forEach((c, idx) => walk(c, `${id}-${idx}`, depth + 1));
    };
    walk(spec.root, '0', 0);
    setCollapsedIds(map);
  };

  const copyMarkdownOutline = async () => {
    const lines: string[] = [];
    const walk = (node: MindMapNode, depth: number) => {
      lines.push(`${'  '.repeat(depth)}- **${node.label}**${node.note ? `: ${node.note}` : ''}`);
      (node.children || []).forEach((c) => walk(c, depth + 1));
    };
    walk(spec.root, 0);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedOutline(true);
      setTimeout(() => setCopiedOutline(false), 1800);
    } catch {}
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="my-4 rounded-2xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-2 bg-[var(--surf)]/60">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[var(--tx)] shrink-0" />
            <h4 className="text-[13.5px] font-semibold text-[var(--tx)] truncate">{spec.title}</h4>
          </div>
          {spec.subtitle && (
            <p className="text-[11.5px] text-[var(--mut)] mt-0.5 truncate">{spec.subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => setCollapsedIds({})}
            className="inline-flex items-center gap-1 px-2 h-7.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[11px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
            title={tr ? 'Tümünü aç' : 'Expand all'}
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden sm:inline">{tr ? 'Aç' : 'Expand'}</span>
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="inline-flex items-center gap-1 px-2 h-7.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[11px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
            title={tr ? 'Dalları daralt' : 'Collapse branches'}
          >
            <Minimize2 className="w-3 h-3" />
            <span className="hidden sm:inline">{tr ? 'Daralt' : 'Collapse'}</span>
          </button>
          <div className="inline-flex items-center rounded-xl border border-[var(--bd)] bg-[var(--bg)]">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
              className="w-7 h-7.5 flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
              aria-label={tr ? 'Uzaklaştır' : 'Zoom out'}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-1.5 text-[11px] tabular-nums font-medium text-[var(--tx)] cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
              className="w-7 h-7.5 flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
              aria-label={tr ? 'Yakınlaştır' : 'Zoom in'}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => void copyMarkdownOutline()}
            className="inline-flex items-center gap-1 px-2.5 h-7.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:bg-[var(--surf)] text-[11px] font-medium text-[var(--tx)] transition-colors cursor-pointer"
          >
            {copiedOutline ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copiedOutline ? (tr ? 'Kopyalandı' : 'Copied') : 'MD'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Scrollable Mind Map Canvas */}
      <div className="overflow-auto max-h-[420px] bg-[var(--bg)] scroll-touch-smooth">
        <div
          style={{
            width: `${layout.width * zoom}px`,
            height: `${layout.height * zoom}px`,
          }}
          className="relative"
        >
          <svg
            width={layout.width * zoom}
            height={layout.height * zoom}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            className="block select-none"
          >
            {/* Smooth Cubic Bezier Branches */}
            {layout.edges.map((edge, idx) => {
              const x1 = edge.from.x + edge.from.w;
              const y1 = edge.from.y + edge.from.h / 2;
              const x2 = edge.to.x;
              const y2 = edge.to.y + edge.to.h / 2;
              const mx = x1 + (x2 - x1) * 0.52;
              const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
              const isHighlighted = selectedId === edge.to.id || selectedId === edge.from.id;
              return (
                <path
                  key={idx}
                  d={d}
                  fill="none"
                  stroke={edge.color}
                  strokeOpacity={isHighlighted ? 0.9 : 0.45}
                  strokeWidth={isHighlighted ? 2.4 : 1.75}
                />
              );
            })}

            {/* Interactive Nodes */}
            {layout.nodes.map((node) => {
              const isRoot = node.depth === 0;
              const isSelected = selectedId === node.id;
              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => {
                    setSelectedId(node.id);
                    if (node.hasChildren && node.depth > 0) {
                      toggleCollapse(node.id);
                    }
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    width={node.w}
                    height={node.h}
                    rx={isRoot ? 12 : 10}
                    fill={isRoot ? 'var(--editorial-accent)' : isSelected ? 'var(--surf)' : 'var(--bg)'}
                    stroke={isRoot ? 'var(--editorial-accent)' : isSelected ? node.branchColor : 'var(--bd)'}
                    strokeWidth={isSelected ? 2 : 1.25}
                  />
                  {!isRoot && (
                    <rect
                      x={1}
                      y={6}
                      width={3.5}
                      height={node.h - 12}
                      rx={2}
                      fill={node.branchColor}
                    />
                  )}
                  <text
                    x={isRoot ? node.w / 2 : 13}
                    y={node.h / 2 + 4}
                    textAnchor={isRoot ? 'middle' : 'start'}
                    fill={isRoot ? 'var(--on)' : 'var(--tx)'}
                    fontSize={isRoot ? '12.5' : '11.5'}
                    fontWeight={isRoot || isSelected ? 600 : 500}
                  >
                    {node.label.length > 24 ? `${node.label.slice(0, 23)}…` : node.label}
                  </text>

                  {/* Expand/Collapse count badge */}
                  {node.hasChildren && node.depth > 0 && (
                    <g transform={`translate(${node.w - 10}, ${node.h / 2})`}>
                      <circle
                        r={9}
                        fill={node.collapsed ? node.branchColor : 'var(--surf)'}
                        stroke={node.branchColor}
                        strokeWidth={1.2}
                      />
                      <text
                        y={3.5}
                        textAnchor="middle"
                        fill={node.collapsed ? '#FFFFFF' : 'var(--tx)'}
                        fontSize="9.5"
                        fontWeight={700}
                      >
                        {node.collapsed ? `+${node.childCount}` : '−'}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Node Inspector Footer */}
      <div className="px-4 py-2.5 border-t border-[var(--bd)] bg-[var(--surf)]/45 flex items-center justify-between gap-3 text-xs">
        <div className="min-w-0">
          {selectedNode ? (
            <p className="text-[12px] text-[var(--tx)] truncate">
              <strong className="font-semibold">{selectedNode.label}</strong>
              {selectedNode.note ? (
                <span className="text-[var(--mut)]"> — {selectedNode.note}</span>
              ) : (
                <span className="text-[var(--mut)]">
                  {' '}
                  ·{' '}
                  {selectedNode.hasChildren
                    ? tr
                      ? 'Dalı açıp kapatmak için düğüme dokun'
                      : 'Tap node to expand or collapse branch'
                    : tr
                      ? 'Yaprak düğüm'
                      : 'Leaf node'}
                </span>
              )}
            </p>
          ) : null}
        </div>
        <span className="text-[11px] text-[var(--mut)] tabular-nums shrink-0">
          {layout.nodes.length} {tr ? 'düğüm' : 'nodes'}
        </span>
      </div>
    </motion.div>
  );
}

/* ============================================================================
 * PUBLIC RENDERER COMPONENT
 * ========================================================================== */
export function ChatVisualsSection({
  blocks,
  lang,
}: {
  blocks: ChatVisualBlock[];
  lang: Language;
}) {
  if (!blocks || blocks.length === 0) return null;
  return (
    <div className="space-y-3">
      {blocks.map((block) => {
        if (block.kind === 'chart') {
          return <InteractiveChartCard key={block.id} spec={block} lang={lang} />;
        }
        if (block.kind === 'data-table') {
          return <InteractiveTableCard key={block.id} spec={block} lang={lang} />;
        }
        return <InteractiveMindMapCard key={block.id} spec={block} lang={lang} />;
      })}
    </div>
  );
}

export function StreamingVisualPlaceholder({
  kind,
  lang,
}: {
  kind: 'chart' | 'data-table' | 'mindmap';
  lang: Language;
}) {
  const tr = lang === 'tr';
  const label =
    kind === 'chart'
      ? tr
        ? 'Etkileşimli grafik hazırlanıyor…'
        : 'Building interactive chart…'
      : kind === 'data-table'
        ? tr
          ? 'Sıralanabilir tablo hazırlanıyor…'
          : 'Building sortable data table…'
        : tr
          ? 'Görsel zihin haritası çiziliyor…'
          : 'Mapping interactive mind map…';
  return (
    <div className="my-3 rounded-2xl border border-[var(--bd)] bg-[var(--surf)]/60 px-4 py-3.5 flex items-center gap-3">
      <div className="w-8 h-8 rounded-xl bg-[var(--card)] border border-[var(--bd)] flex items-center justify-center shrink-0">
        {kind === 'chart' ? (
          <BarChart3 className="w-4 h-4 text-[var(--tx)] animate-pulse" />
        ) : kind === 'data-table' ? (
          <Table2 className="w-4 h-4 text-[var(--tx)] animate-pulse" />
        ) : (
          <GitBranch className="w-4 h-4 text-[var(--tx)] animate-pulse" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-[var(--tx)] animate-shimmer">{label}</p>
        <div className="mt-2 h-1.5 w-36 rounded-full bg-[var(--bd)] overflow-hidden">
          <div className="h-full w-1/2 bg-[var(--tx)]/40 rounded-full animate-pulse" />
        </div>
      </div>
    </div>
  );
}
