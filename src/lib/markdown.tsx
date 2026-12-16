import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  Maximize2,
  Play,
  WrapText,
  X,
} from 'lucide-react';
import { copyTextReliable } from './clipboard';
import {
  isPreviewableCode,
  normalizeCodeLanguage,
} from './codeRunner';

export interface MarkdownRenderOptions {
  onOpenPreview?: (code: string, language: string, blockIndex: number) => void;
  openResultLabel?: string;
  copyCodeLabel?: string;
  copiedCodeLabel?: string;
  enablePreviewButtons?: boolean;
  isStreaming?: boolean;
  lang?: 'en' | 'tr';
}

function StreamCursor() {
  return <span className="chatgpt-stream-cursor" aria-hidden="true" />;
}

function renderAnimatedTailText(text: string, keyPrefix: string): React.ReactNode {
  if (!text) return null;
  // Keep settled prefix in static 64-char blocks so active char keys never shift and DOM stays lightweight
  const settledEnd = Math.floor(Math.max(0, text.length - 64) / 64) * 64;
  const nodes: React.ReactNode[] = [];
  if (settledEnd > 0) {
    nodes.push(
      <React.Fragment key={`${keyPrefix}-settled`}>
        {text.slice(0, settledEnd)}
      </React.Fragment>
    );
  }
  for (let i = settledEnd; i < text.length; i++) {
    nodes.push(
      <span key={`${keyPrefix}-c-${i}`} className="stream-char">
        {text[i]}
      </span>
    );
  }
  return nodes;
}

interface CodeBlockProps {
  language: string;
  code: string;
  blockIndex: number;
  options?: MarkdownRenderOptions;
  isStreamingTail?: boolean;
}

function CodeBlock({
  language,
  code,
  blockIndex,
  options,
  isStreamingTail = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const detectedLang = normalizeCodeLanguage(language, code);
  const displayLang = language || detectedLang;
  const lineCount = code ? code.split('\n').length : 0;
  const canPreview =
    options?.enablePreviewButtons !== false &&
    Boolean(options?.onOpenPreview) &&
    isPreviewableCode(language, code);

  const handleCopy = async () => {
    const ok = await copyTextReliable(code);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <div className="my-4 w-full max-w-full rounded-xl overflow-hidden border border-[var(--bd)] bg-[var(--card)] shadow-[var(--sh-card)]">
      <div className="px-4 py-2 border-b border-[var(--bd)]/80 bg-[var(--surf)]/65 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11.5px] font-medium text-[var(--mut)] truncate">
            {displayLang || 'code'}
          </span>
          {lineCount > 12 && (
            <span className="font-mono text-[10.5px] tabular-nums text-[var(--mut)]/75 shrink-0">
              · {lineCount}L
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWrapped((prev) => !prev)}
            aria-pressed={wrapped}
            title={wrapped ? 'Disable word wrap' : 'Toggle word wrap'}
            aria-label={wrapped ? 'Disable word wrap' : 'Toggle word wrap'}
            className={`w-7 h-7 inline-flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
              wrapped
                ? 'bg-[var(--card)] text-[var(--tx)]'
                : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]'
            }`}
          >
            <WrapText className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-600 dark:text-emerald-400">
                  {options?.copiedCodeLabel || 'Copied'}
                </span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>{options?.copyCodeLabel || 'Copy'}</span>
              </>
            )}
          </button>

          {canPreview && (
            <button
              type="button"
              onClick={() =>
                options?.onOpenPreview?.(code, detectedLang || language, blockIndex)
              }
              className="btn-3d-primary inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11.5px] font-medium cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{options?.openResultLabel || 'Open result'}</span>
            </button>
          )}
        </div>
      </div>

      <pre
        className={`p-4 overflow-x-auto max-w-full text-[13px] font-mono text-[var(--tx)] leading-[1.7] bg-[var(--card)] ${
          wrapped ? 'whitespace-pre-wrap break-words' : ''
        }`}
      >
        <code>
          {code}
          {isStreamingTail && <StreamCursor />}
        </code>
      </pre>
    </div>
  );
}

function sanitizeSafeHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Reject malformed or unsupported schemes
  }
  return null;
}

/**
 * Pure React inline markdown parser (zero dangerouslySetInnerHTML).
 * Supports inline code, links (http/https only), bold, italic, and strikethrough.
 */
function renderInlineMarkdown(
  text: string,
  keyPrefix: string,
  animateTail = false
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex =
    /`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)|\*\*([^*\n]+)\*\*|~~([^~\n]+)~~|(^|[^\w*])\*(?!\s)((?:[^*\n]*[^\s*]|[^\s*]))\*(?!\w)|(^|[^\w_])_(?!\s)((?:[^_\n]*[^\s_]|[^\s_]))_(?!\w)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    const fullMatch = match[0];
    const matchStart = match.index;

    // Italic patterns capture an optional leading boundary character in group 6 (*) or group 8 (_)
    const italicPrefix =
      match[6] && match[7] !== undefined
        ? match[6]
        : match[8] && match[9] !== undefined
          ? match[8]
          : '';
    const effectiveStart = matchStart + italicPrefix.length;

    if (effectiveStart > lastIndex) {
      nodes.push(text.slice(lastIndex, effectiveStart));
    }

    const key = `${keyPrefix}-t-${tokenIdx++}`;
    const isFinalTokenAtEnd = animateTail && matchStart + fullMatch.length === text.length;

    if (match[1] !== undefined) {
      // Inline code
      nodes.push(
        <code
          key={key}
          className="px-1.5 py-[1.5px] rounded-md bg-[var(--surf)] text-[var(--tx)] text-[0.84em] font-mono break-all"
        >
          {isFinalTokenAtEnd ? renderAnimatedTailText(match[1], `${key}-code`) : match[1]}
        </code>
      );
    } else if (match[2] !== undefined && match[3] !== undefined) {
      // Link (strictly http/https)
      const safeHref = sanitizeSafeHttpUrl(match[3]);
      if (safeHref) {
        nodes.push(
          <a
            key={key}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 text-[var(--tx)] font-medium hover:text-[var(--editorial-accent)] transition-colors break-words"
          >
            {match[2]}
          </a>
        );
      } else {
        nodes.push(match[2]);
      }
    } else if (match[4] !== undefined) {
      // Bold (allow nested inline tokens inside bold)
      nodes.push(
        <strong key={key} className="font-semibold">
          {renderInlineMarkdown(match[4], `${key}-b`, isFinalTokenAtEnd)}
        </strong>
      );
    } else if (match[5] !== undefined) {
      // Strikethrough
      nodes.push(
        <del key={key} className="opacity-70">
          {renderInlineMarkdown(match[5], `${key}-s`, isFinalTokenAtEnd)}
        </del>
      );
    } else if (match[7] !== undefined || match[9] !== undefined) {
      // Italic (*...* or _..._) with recursive inline formatting support
      const italicContent = match[7] !== undefined ? match[7] : match[9];
      nodes.push(
        <em key={key} className="italic">
          {renderInlineMarkdown(italicContent, `${key}-em`, isFinalTokenAtEnd)}
        </em>
      );
    }

    lastIndex = matchStart + fullMatch.length;
  }

  if (lastIndex < text.length) {
    const trailingSlice = text.slice(lastIndex);
    if (animateTail) {
      nodes.push(
        <React.Fragment key={`${keyPrefix}-tail-${lastIndex}`}>
          {renderAnimatedTailText(trailingSlice, `${keyPrefix}-tail-${lastIndex}`)}
        </React.Fragment>
      );
    } else {
      nodes.push(trailingSlice);
    }
  }

  return nodes;
}

type TableAlign = 'left' | 'center' | 'right';

function splitTableRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && i + 1 < trimmed.length && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));
}

function parseTableAlignments(separatorLine: string, colCount: number): Array<TableAlign | null> {
  const cells = splitTableRow(separatorLine);
  const aligns: Array<TableAlign | null> = [];
  for (let i = 0; i < colCount; i++) {
    const c = (cells[i] || '').trim();
    const left = c.startsWith(':');
    const right = c.endsWith(':');
    if (left && right) aligns.push('center');
    else if (right) aligns.push('right');
    else if (left) aligns.push('left');
    else aligns.push(null);
  }
  return aligns;
}

function stripCellMarkdownToPlainText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/~~([^~\n]+)~~/g, '$1')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/(^|[^\w*])\*([^*]+)\*(?!\w)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNumericLikeCell(raw: string): boolean {
  const clean = stripCellMarkdownToPlainText(raw);
  if (!clean || clean === '-' || clean === '—' || clean === '–') return false;
  // Matches integers, decimals (dot or comma), percentages (%25, 25%), currency ($12, ₺450), fractions (5/20), signed numbers
  return /^[+\-−]?[%₺$€£]?\s*\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d+)?(?:\s*\/\s*\d+(?:[.,]\d+)?)?\s*[%₺$€£]?$/.test(
    clean
  );
}

function parseSortableNumber(raw: string): number | null {
  const clean = stripCellMarkdownToPlainText(raw);
  if (!clean) return null;
  // Fraction like "5/20"
  const frac = clean.match(/^([+\-]?\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)$/);
  if (frac) {
    const num = parseFloat(frac[1].replace(',', '.'));
    const den = parseFloat(frac[2].replace(',', '.'));
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) return num / den;
  }
  // Class interval like "10 - 19" or "10–20" -> sort by lower bound
  const interval = clean.match(/^([+\-]?\d+(?:[.,]\d+)?)\s*[-–—]\s*\d+(?:[.,]\d+)?$/);
  if (interval) {
    const low = parseFloat(interval[1].replace(',', '.'));
    if (Number.isFinite(low)) return low;
  }
  // Standard numeric/percentage/currency value
  const stripped = clean.replace(/[%₺$€£\s]/g, '').replace(/−/g, '-');
  if (!/^[+\-]?\d[\d.,]*$/.test(stripped)) return null;
  // Distinguish Turkish/EU thousand-dot + decimal-comma vs US thousand-comma + decimal-dot
  let normalized = stripped;
  if (stripped.includes(',') && stripped.includes('.')) {
    normalized =
      stripped.lastIndexOf(',') > stripped.lastIndexOf('.')
        ? stripped.replace(/\./g, '').replace(',', '.')
        : stripped.replace(/,/g, '');
  } else if (stripped.includes(',')) {
    const parts = stripped.split(',');
    normalized = parts.length === 2 && parts[1].length !== 3 ? stripped.replace(',', '.') : stripped.replace(/,/g, '');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

function isSummaryTableRow(row: string[]): boolean {
  if (!row || row.length === 0) return false;
  const first = stripCellMarkdownToPlainText(row[0] || '').toLocaleLowerCase('tr-TR');
  return /^(toplam|genel toplam|ara toplam|total|grand total|subtotal|sum|∑|σ|ortalama|average|mean)\b/.test(
    first
  );
}

function renderTableCellContent(
  raw: string,
  keyPrefix: string,
  animateTail = false
): React.ReactNode {
  if (!raw) return null;
  const parts = raw.split(/<br\s*\/?>/i);
  if (parts.length === 1) {
    return renderInlineMarkdown(raw, keyPrefix, animateTail);
  }
  return parts.map((part, pIdx) => (
    <React.Fragment key={`${keyPrefix}-br-${pIdx}`}>
      {pIdx > 0 && <br />}
      {renderInlineMarkdown(part.trim(), `${keyPrefix}-ln-${pIdx}`, animateTail && pIdx === parts.length - 1)}
    </React.Fragment>
  ));
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ');
  if (/[",\n;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

interface MarkdownTableProps {
  headers: string[];
  rows: string[][];
  explicitAlignments: Array<TableAlign | null>;
  tableKey: string;
  isStreaming: boolean;
  isTailTable: boolean;
  isTr: boolean;
}

function MarkdownTable({
  headers,
  rows,
  explicitAlignments,
  tableKey,
  isStreaming,
  isTailTable,
  isTr,
}: MarkdownTableProps) {
  const [sortState, setSortState] = useState<{ col: number; dir: 'asc' | 'desc' } | null>(null);
  const [copiedMode, setCopiedMode] = useState<'tsv' | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const hasSummaryFooter = rows.length >= 2 && isSummaryTableRow(rows[rows.length - 1]);
  const dataRows = useMemo(
    () => (hasSummaryFooter ? rows.slice(0, -1) : rows),
    [rows, hasSummaryFooter]
  );
  const footerRow = hasSummaryFooter ? rows[rows.length - 1] : null;

  // Resolve per-column alignment: explicit GFM alignment wins, otherwise auto right-align numeric columns
  const colAlignments = useMemo<TableAlign[]>(() => {
    return headers.map((_, cIdx) => {
      const explicit = explicitAlignments[cIdx];
      if (explicit) return explicit;
      if (dataRows.length === 0) return 'left';
      let nonEmpty = 0;
      let numeric = 0;
      for (const r of dataRows) {
        const cell = (r[cIdx] || '').trim();
        if (!cell) continue;
        nonEmpty += 1;
        if (isNumericLikeCell(cell)) numeric += 1;
      }
      if (nonEmpty > 0 && numeric / nonEmpty >= 0.75) {
        return 'right';
      }
      return 'left';
    });
  }, [headers, explicitAlignments, dataRows]);

  const sortedDataRows = useMemo(() => {
    if (!sortState || isStreaming) return dataRows;
    const { col, dir } = sortState;
    const mult = dir === 'asc' ? 1 : -1;
    return [...dataRows].sort((a, b) => {
      const aVal = a[col] || '';
      const bVal = b[col] || '';
      const aNum = parseSortableNumber(aVal);
      const bNum = parseSortableNumber(bVal);
      if (aNum !== null && bNum !== null) {
        return (aNum - bNum) * mult;
      }
      const aText = stripCellMarkdownToPlainText(aVal);
      const bText = stripCellMarkdownToPlainText(bVal);
      return aText.localeCompare(bText, isTr ? 'tr-TR' : undefined, {
        numeric: true,
        sensitivity: 'base',
      }) * mult;
    });
  }, [dataRows, sortState, isStreaming, isTr]);

  const displayRows = footerRow ? [...sortedDataRows, footerRow] : sortedDataRows;
  const canSort = !isStreaming && dataRows.length > 1;

  const handleToggleSort = (colIdx: number) => {
    if (!canSort) return;
    setSortState((prev) => {
      if (!prev || prev.col !== colIdx) return { col: colIdx, dir: 'asc' };
      if (prev.dir === 'asc') return { col: colIdx, dir: 'desc' };
      return null;
    });
  };

  const handleCopySpreadsheet = async () => {
    const tsvLines = [
      headers.map(stripCellMarkdownToPlainText).join('\t'),
      ...displayRows.map((row) =>
        headers.map((_, cIdx) => stripCellMarkdownToPlainText(row[cIdx] || '')).join('\t')
      ),
    ];
    const ok = await copyTextReliable(tsvLines.join('\n'));
    if (ok) {
      setCopiedMode('tsv');
      setTimeout(() => setCopiedMode(null), 1800);
    }
  };

  const handleDownloadCsv = () => {
    const csvLines = [
      headers.map((h) => escapeCsvCell(stripCellMarkdownToPlainText(h))).join(','),
      ...displayRows.map((row) =>
        headers
          .map((_, cIdx) => escapeCsvCell(stripCellMarkdownToPlainText(row[cIdx] || '')))
          .join(',')
      ),
    ];
    // Prepend UTF-8 BOM so Turkish characters open cleanly in Microsoft Excel & Google Sheets
    const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `longclaw-table-${Date.now().toString().slice(-5)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const alignClass = (align: TableAlign) =>
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';

  const justifyClass = (align: TableAlign) =>
    align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start';

  const labels = isTr
    ? {
        rows: `${rows.length} satır`,
        cols: `${headers.length} sütun`,
        copy: 'Kopyala',
        copied: 'Kopyalandı',
        copyTitle: 'Tabloyu kopyala (Excel / Sheets uyumlu)',
        csv: 'CSV',
        csvTitle: 'CSV olarak indir',
        expandTitle: 'Tabloyu genişlet',
        closeTitle: 'Kapat',
        sortTitle: 'Sırala',
      }
    : {
        rows: `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`,
        cols: `${headers.length} ${headers.length === 1 ? 'col' : 'cols'}`,
        copy: 'Copy',
        copied: 'Copied',
        copyTitle: 'Copy table (Excel / Sheets ready)',
        csv: 'CSV',
        csvTitle: 'Download as CSV',
        expandTitle: 'Expand table',
        closeTitle: 'Close',
        sortTitle: 'Sort column',
      };

  const renderTableElement = (isModalView: boolean) => (
    <table className="w-full border-collapse text-xs sm:text-[13.5px] tabular-nums">
      <thead>
        <tr className="border-b border-[var(--bd)] bg-[var(--surf)]/75">
          {headers.map((header, hIdx) => {
            const isActiveCell =
              isTailTable && rows.length === 0 && hIdx === headers.length - 1;
            const align = colAlignments[hIdx] || 'left';
            const isSorted = sortState?.col === hIdx;
            return (
              <th
                key={hIdx}
                scope="col"
                aria-sort={
                  isSorted ? (sortState?.dir === 'asc' ? 'ascending' : 'descending') : 'none'
                }
                className={`px-3.5 sm:px-4 py-2.5 font-semibold text-[var(--tx)] whitespace-nowrap ${alignClass(
                  align
                )} ${isModalView ? 'sticky top-0 bg-[var(--surf)] z-10' : ''}`}
              >
                {canSort ? (
                  <button
                    type="button"
                    onClick={() => handleToggleSort(hIdx)}
                    title={labels.sortTitle}
                    className={`inline-flex items-center gap-1.5 w-full ${justifyClass(
                      align
                    )} hover:text-[var(--editorial-accent)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--editorial-accent)] rounded`}
                  >
                    <span>
                      {renderTableCellContent(header, `${tableKey}-h-${hIdx}`, isActiveCell)}
                      {isActiveCell && <StreamCursor />}
                    </span>
                    <span className="text-[var(--mut)]/65 shrink-0" aria-hidden="true">
                      {isSorted ? (
                        sortState?.dir === 'asc' ? (
                          <ArrowUp className="w-3 h-3 text-[var(--editorial-accent)]" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-[var(--editorial-accent)]" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 opacity-45" />
                      )}
                    </span>
                  </button>
                ) : (
                  <>
                    {renderTableCellContent(header, `${tableKey}-h-${hIdx}`, isActiveCell)}
                    {isActiveCell && <StreamCursor />}
                  </>
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {displayRows.map((row, rIdx) => {
          const isFooterRow = hasSummaryFooter && rIdx === displayRows.length - 1;
          let lastPopulatedCol = headers.length - 1;
          if (isTailTable && rIdx === displayRows.length - 1) {
            for (let c = headers.length - 1; c >= 0; c--) {
              if ((row[c] || '').trim()) {
                lastPopulatedCol = c;
                break;
              }
            }
          }
          return (
            <tr
              key={rIdx}
              className={
                isFooterRow
                  ? 'border-t-2 border-[var(--bd)] bg-[var(--surf)]/55 font-semibold text-[var(--tx)]'
                  : 'border-b last:border-b-0 border-[var(--bd)]/65 hover:bg-[var(--surf)]/45 transition-colors'
              }
            >
              {headers.map((_, cIdx) => {
                const isActiveCell =
                  isTailTable &&
                  rIdx === displayRows.length - 1 &&
                  cIdx === lastPopulatedCol;
                const align = colAlignments[cIdx] || 'left';
                return (
                  <td
                    key={cIdx}
                    className={`px-3.5 sm:px-4 py-2.5 text-[var(--tx)] align-top leading-snug ${alignClass(
                      align
                    )} ${align === 'right' ? 'whitespace-nowrap' : ''}`}
                  >
                    {renderTableCellContent(
                      row[cIdx] || '',
                      `${tableKey}-r-${rIdx}-c-${cIdx}`,
                      isActiveCell
                    )}
                    {isActiveCell && <StreamCursor />}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  const renderToolbar = (isModalView: boolean) => (
    <div className="px-3.5 py-1.5 border-b border-[var(--bd)]/75 bg-[var(--surf)]/45 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 text-[11px] text-[var(--mut)] tabular-nums min-w-0">
        <span className="whitespace-nowrap">{labels.rows}</span>
        <span aria-hidden="true">·</span>
        <span className="whitespace-nowrap">{labels.cols}</span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleCopySpreadsheet}
          title={labels.copyTitle}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer whitespace-nowrap"
        >
          {copiedMode === 'tsv' ? (
            <>
              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-600 dark:text-emerald-400">{labels.copied}</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>{labels.copy}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleDownloadCsv}
          title={labels.csvTitle}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3 h-3" />
          <span>{labels.csv}</span>
        </button>

        {isModalView ? (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            title={labels.closeTitle}
            aria-label={labels.closeTitle}
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title={labels.expandTitle}
            aria-label={labels.expandTitle}
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)] transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div className="my-4 w-full rounded-xl border border-[var(--bd)] bg-[var(--card)] shadow-[var(--sh-card)] overflow-hidden">
        {!isStreaming && rows.length > 0 && renderToolbar(false)}
        <div className="w-full overflow-x-auto">{renderTableElement(false)}</div>
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
          onClick={() => setExpanded(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-5xl max-h-[85vh] flex flex-col rounded-xl border border-[var(--bd)] bg-[var(--card)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {renderToolbar(true)}
            <div className="flex-1 overflow-auto">{renderTableElement(true)}</div>
          </div>
        </div>
      )}
    </>
  );
}

type MarkdownSegment =
  | { type: 'text'; text: string; startIndex: number }
  | { type: 'code'; lang: string; code: string; startIndex: number; blockIndex: number; open: boolean };

export function renderMarkdown(
  content: string,
  options?: MarkdownRenderOptions
): React.ReactNode {
  if (!content) return null;

  const isStreaming = Boolean(options?.isStreaming);
  const segments: MarkdownSegment[] = [];
  const codeBlockRegex = /```([^\n`]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let blockIndex = 0;

  while ((match = codeBlockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        text: content.slice(lastIndex, match.index),
        startIndex: lastIndex,
      });
    }

    segments.push({
      type: 'code',
      lang: (match[1] || '').trim(),
      code: match[2] || '',
      startIndex: match.index,
      blockIndex: blockIndex++,
      open: false,
    });

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    const trailing = content.slice(lastIndex);
    const unclosedFenceMatch = trailing.match(/```([^\n`]*)\n?([\s\S]*)$/);
    if (unclosedFenceMatch && unclosedFenceMatch.index !== undefined) {
      if (unclosedFenceMatch.index > 0) {
        segments.push({
          type: 'text',
          text: trailing.slice(0, unclosedFenceMatch.index),
          startIndex: lastIndex,
        });
      }
      segments.push({
        type: 'code',
        lang: (unclosedFenceMatch[1] || '').trim(),
        code: unclosedFenceMatch[2] || '',
        startIndex: lastIndex + unclosedFenceMatch.index,
        blockIndex: blockIndex++,
        open: true,
      });
    } else {
      segments.push({
        type: 'text',
        text: trailing,
        startIndex: lastIndex,
      });
    }
  }

  let cursorOwnerSegmentIdx = -1;
  if (isStreaming) {
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = segments[i];
      if (seg.type === 'code') {
        cursorOwnerSegmentIdx = seg.open ? i : -1;
        break;
      }
      if (seg.text.trim().length > 0) {
        cursorOwnerSegmentIdx = i;
        break;
      }
    }
  }

  const parts: React.ReactNode[] = segments.map((seg, segIdx) => {
    const isTail = isStreaming && segIdx === cursorOwnerSegmentIdx;
    if (seg.type === 'code') {
      return (
        <CodeBlock
          key={`code-${seg.startIndex}-${seg.blockIndex}`}
          language={seg.lang}
          code={seg.code}
          blockIndex={seg.blockIndex}
          options={options}
          isStreamingTail={isTail}
        />
      );
    }
    return renderTextSegment(seg.text, seg.startIndex, isTail, options);
  });

  if (isStreaming && cursorOwnerSegmentIdx === -1) {
    parts.push(
      <div key="stream-trailing-cursor" className="py-0.5">
        <StreamCursor />
      </div>
    );
  }

  return <div className="space-y-2 min-w-0 max-w-full">{parts}</div>;
}

function renderTextSegment(
  text: string,
  baseKey: number,
  isStreamingTail = false,
  options?: MarkdownRenderOptions
): React.ReactNode {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: Array<{ text: string; lineIdx: number }> = [];
  let isNumbered = false;

  let lastContentLineIdx = -1;
  if (isStreamingTail) {
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i].trim().length > 0) {
        lastContentLineIdx = i;
        break;
      }
    }
  }

  let cursorPlaced = false;

  const flushList = () => {
    if (listItems.length === 0) return;
    const ListTag = isNumbered ? 'ol' : 'ul';
    const listKey = `list-${baseKey}-${elements.length}`;
    const hasTaskItems =
      !isNumbered && listItems.some((item) => /^\[([ xX])\]\s+/.test(item.text));
    elements.push(
      <ListTag
        key={listKey}
        className={`my-2 space-y-1.5 text-[15px] sm:text-sm leading-[1.65] sm:leading-relaxed break-words ${
          hasTaskItems ? 'pl-1 list-none' : isNumbered ? 'pl-5 list-decimal' : 'pl-5 list-disc'
        }`}
      >
        {listItems.map((item, idx) => {
          const isActiveLine = isStreamingTail && item.lineIdx === lastContentLineIdx;
          if (isActiveLine) cursorPlaced = true;
          const taskMatch = !isNumbered ? item.text.match(/^\[([ xX])\]\s+(.*)$/) : null;
          if (taskMatch) {
            const checked = taskMatch[1].toLowerCase() === 'x';
            return (
              <li key={idx} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className={`mt-1 w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 ${
                    checked
                      ? 'bg-[var(--editorial-accent)] border-[var(--editorial-accent)] text-[var(--on)]'
                      : 'border-[var(--bd)] bg-[var(--surf)]'
                  }`}
                >
                  {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
                <span className={checked ? 'line-through text-[var(--mut)]' : ''}>
                  {renderInlineMarkdown(taskMatch[2], `${listKey}-li-${idx}`, isActiveLine)}
                  {isActiveLine && <StreamCursor />}
                </span>
              </li>
            );
          }
          return (
            <li key={idx}>
              {renderInlineMarkdown(item.text, `${listKey}-li-${idx}`, isActiveLine)}
              {isActiveLine && <StreamCursor />}
            </li>
          );
        })}
      </ListTag>
    );
    listItems = [];
  };

  let quoteLines: { text: string; lineIdx: number }[] = [];
  const flushQuote = () => {
    if (quoteLines.length === 0) return;
    const firstIdx = quoteLines[0].lineIdx;
    elements.push(
      <blockquote
        key={`${baseKey}-bq-${firstIdx}`}
        className="my-3.5 rounded-xl bg-[var(--surf)]/75 border border-[var(--bd)]/70 px-4 py-3 font-display italic text-[15px] leading-[1.7] text-[var(--tx)]/88 space-y-1.5"
      >
        {quoteLines.map((qLine, qIdx) => {
          const isLineActive = isStreamingTail && qLine.lineIdx === lastContentLineIdx;
          if (isLineActive) cursorPlaced = true;
          if (!qLine.text.trim()) {
            return <div key={`${baseKey}-bq-${firstIdx}-${qIdx}`} className="h-1" />;
          }
          return (
            <p key={`${baseKey}-bq-${firstIdx}-${qIdx}`} className="break-words">
              {renderInlineMarkdown(qLine.text, `${baseKey}-bq-${firstIdx}-${qIdx}`, isLineActive)}
              {isLineActive && <StreamCursor />}
            </p>
          );
        })}
      </blockquote>
    );
    quoteLines = [];
  };

  const flushBlocks = () => {
    flushList();
    flushQuote();
  };

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const trimmed = line.trim();

    // Markdown table detection (header row + separator row)
    if (
      trimmed.includes('|') &&
      idx + 1 < lines.length &&
      isTableSeparatorLine(lines[idx + 1])
    ) {
      flushBlocks();
      const headers = splitTableRow(trimmed);
      const explicitAlignments = parseTableAlignments(lines[idx + 1], headers.length);
      const rows: string[][] = [];
      let rowCursor = idx + 2;
      while (rowCursor < lines.length) {
        const nextTrimmed = lines[rowCursor].trim();
        if (!nextTrimmed || !nextTrimmed.includes('|')) break;
        rows.push(splitTableRow(nextTrimmed));
        rowCursor++;
      }
      const tableKey = `table-${baseKey}-${idx}`;
      const isTailTable =
        isStreamingTail && lastContentLineIdx >= idx && lastContentLineIdx <= rowCursor - 1;
      if (isTailTable) cursorPlaced = true;
      const isTr =
        options?.lang === 'tr' ||
        options?.copyCodeLabel === 'Kopyala' ||
        options?.openResultLabel === 'Sonucu aç';

      elements.push(
        <MarkdownTable
          key={tableKey}
          headers={headers}
          rows={rows}
          explicitAlignments={explicitAlignments}
          tableKey={tableKey}
          isStreaming={Boolean(options?.isStreaming)}
          isTailTable={isTailTable}
          isTr={isTr}
        />
      );
      idx = rowCursor - 1;
      continue;
    }

    // Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      flushBlocks();
      elements.push(
        <hr key={`${baseKey}-${idx}`} className="my-3 border-t border-[var(--bd)]" />
      );
      continue;
    }

    const isActiveLine = isStreamingTail && idx === lastContentLineIdx;

    // Headers
    if (trimmed.startsWith('##### ')) {
      flushBlocks();
      if (isActiveLine) cursorPlaced = true;
      elements.push(
        <h6
          key={`${baseKey}-${idx}`}
          className="text-[13px] font-semibold text-[var(--mut)] mt-4 mb-1"
        >
          {renderInlineMarkdown(trimmed.slice(6), `${baseKey}-h6-${idx}`, isActiveLine)}
          {isActiveLine && <StreamCursor />}
        </h6>
      );
      continue;
    }
    if (trimmed.startsWith('#### ')) {
      flushBlocks();
      if (isActiveLine) cursorPlaced = true;
      elements.push(
        <h5
          key={`${baseKey}-${idx}`}
          className="font-display text-[15.5px] font-semibold tracking-[-0.015em] mt-4 mb-1"
        >
          {renderInlineMarkdown(trimmed.slice(5), `${baseKey}-h5-${idx}`, isActiveLine)}
          {isActiveLine && <StreamCursor />}
        </h5>
      );
      continue;
    }
    if (trimmed.startsWith('### ')) {
      flushBlocks();
      if (isActiveLine) cursorPlaced = true;
      elements.push(
        <h4
          key={`${baseKey}-${idx}`}
          className="font-display text-[17px] font-semibold tracking-[-0.018em] mt-4 mb-1.5"
        >
          {renderInlineMarkdown(trimmed.slice(4), `${baseKey}-h4-${idx}`, isActiveLine)}
          {isActiveLine && <StreamCursor />}
        </h4>
      );
      continue;
    }
    if (trimmed.startsWith('## ')) {
      flushBlocks();
      if (isActiveLine) cursorPlaced = true;
      elements.push(
        <h3
          key={`${baseKey}-${idx}`}
          className="font-display text-[19px] font-semibold tracking-[-0.02em] mt-5 mb-2"
        >
          {renderInlineMarkdown(trimmed.slice(3), `${baseKey}-h3-${idx}`, isActiveLine)}
          {isActiveLine && <StreamCursor />}
        </h3>
      );
      continue;
    }
    if (trimmed.startsWith('# ')) {
      flushBlocks();
      if (isActiveLine) cursorPlaced = true;
      elements.push(
        <h2
          key={`${baseKey}-${idx}`}
          className="font-display text-[22px] font-semibold tracking-[-0.024em] mt-5 mb-2"
        >
          {renderInlineMarkdown(trimmed.slice(2), `${baseKey}-h2-${idx}`, isActiveLine)}
          {isActiveLine && <StreamCursor />}
        </h2>
      );
      continue;
    }

    // Unordered List
    if (/^[-*•]\s+/.test(trimmed)) {
      flushQuote();
      if (isNumbered) flushList();
      isNumbered = false;
      listItems.push({ text: trimmed.replace(/^[-*•]\s+/, ''), lineIdx: idx });
      continue;
    }

    // Numbered List
    if (/^\d+[.)]\s+/.test(trimmed)) {
      flushQuote();
      if (!isNumbered && listItems.length > 0) flushList();
      isNumbered = true;
      listItems.push({ text: trimmed.replace(/^\d+[.)]\s+/, ''), lineIdx: idx });
      continue;
    }

    // Quote (group consecutive > lines into a single blockquote)
    if (trimmed === '>' || trimmed.startsWith('> ')) {
      flushList();
      quoteLines.push({
        text: trimmed === '>' ? '' : trimmed.slice(2),
        lineIdx: idx,
      });
      continue;
    }

    flushBlocks();

    if (!trimmed) {
      continue;
    }

    if (isActiveLine) cursorPlaced = true;
    elements.push(
      <p
        key={`${baseKey}-${idx}`}
        className="text-[15px] sm:text-[14.5px] leading-[1.65] sm:leading-relaxed text-[var(--tx)] break-words"
      >
        {renderInlineMarkdown(line, `${baseKey}-p-${idx}`, isActiveLine)}
        {isActiveLine && <StreamCursor />}
      </p>
    );
  }

  flushBlocks();

  if (isStreamingTail && !cursorPlaced) {
    elements.push(
      <div key={`${baseKey}-cursor-fallback`} className="py-0.5">
        <StreamCursor />
      </div>
    );
  }

  return elements;
}
