import React, { useState } from 'react';
import {
  BookOpen,
  Brain,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Terminal,
} from 'lucide-react';
import { ChatIntelligenceReceipt } from '../lib/firebase';
import { Language } from '../lib/i18n';

interface IntelligenceReceiptBarProps {
  intel?: ChatIntelligenceReceipt | null;
  lang: Language;
}

export const IntelligenceReceiptBar: React.FC<IntelligenceReceiptBarProps> = ({
  intel,
  lang,
}) => {
  const [pythonOpen, setPythonOpen] = useState(false);

  if (!intel) return null;

  const hasPython = Boolean(intel.python?.code && intel.python?.output);
  const hasGoogle = Boolean(intel.googleGrounded);
  const hasUrls = typeof intel.urlsRead === 'number' && intel.urlsRead > 0;
  const hasRag =
    typeof intel.projectRagPassages === 'number' && intel.projectRagPassages > 0;
  const hasCompressed =
    typeof intel.compressedTurns === 'number' && intel.compressedTurns > 0;

  if (!hasPython && !hasGoogle && !hasUrls && !hasRag && !hasCompressed) {
    return null;
  }

  return (
    <div className="mb-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[var(--mut)]">
        {hasPython && (
          <button
            type="button"
            onClick={() => setPythonOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[var(--tx)]/85 hover:text-[var(--tx)] transition-colors cursor-pointer"
          >
            <Terminal className="w-3.5 h-3.5 text-[var(--editorial-accent)] shrink-0" />
            <span className="font-medium">
              {lang === 'tr' ? 'Python ile doğrulandı' : 'Verified with Python'}
            </span>
            {pythonOpen ? (
              <ChevronUp className="w-3 h-3 opacity-70" />
            ) : (
              <ChevronDown className="w-3 h-3 opacity-70" />
            )}
          </button>
        )}

        {hasGoogle && (
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 opacity-75 shrink-0" />
            <span>
              {lang === 'tr'
                ? intel.googleSourceCount
                  ? `Google Arama (${intel.googleSourceCount} kaynak)`
                  : 'Google Arama ile doğrulandı'
                : intel.googleSourceCount
                  ? `Google grounded (${intel.googleSourceCount} sources)`
                  : 'Google Search grounded'}
            </span>
          </span>
        )}

        {hasUrls && (
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="w-3.5 h-3.5 opacity-75 shrink-0" />
            <span>
              {lang === 'tr'
                ? `${intel.urlsRead} bağlantı okundu`
                : `Read ${intel.urlsRead} ${intel.urlsRead === 1 ? 'link' : 'links'}`}
            </span>
          </span>
        )}

        {hasRag && (
          <span className="inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 opacity-75 shrink-0" />
            <span>
              {lang === 'tr'
                ? `Proje RAG (${intel.projectRagPassages} bölüm)`
                : `Project RAG (${intel.projectRagPassages} passages)`}
            </span>
          </span>
        )}

        {hasCompressed && (
          <span className="inline-flex items-center gap-1.5">
            <Brain className="w-3.5 h-3.5 opacity-75 shrink-0" />
            <span>
              {lang === 'tr'
                ? `Sohbet hafızası (${intel.compressedTurns} eski mesaj)`
                : `Long-chat memory (${intel.compressedTurns} earlier turns)`}
            </span>
          </span>
        )}
      </div>

      {hasPython && pythonOpen && intel.python && (
        <div className="rounded-xl border border-[var(--bd)]/80 bg-[var(--surf)]/65 overflow-hidden text-xs">
          <div className="px-3 py-1.5 border-b border-[var(--bd)]/70 flex items-center justify-between text-[11px] font-medium text-[var(--mut)]">
            <span>{lang === 'tr' ? 'Çalıştırılan Python Kodu' : 'Executed Python'}</span>
            <span className="font-mono text-[10.5px] opacity-75">sandbox</span>
          </div>
          <pre className="p-3 overflow-x-auto font-mono text-[11.5px] leading-relaxed text-[var(--tx)]/90 whitespace-pre-wrap break-words">
            {intel.python.code}
          </pre>
          <div className="px-3 py-1.5 border-t border-[var(--bd)]/70 bg-[var(--bg)]/50">
            <div className="text-[10.5px] font-medium uppercase tracking-wider text-[var(--mut)] mb-1">
              {lang === 'tr' ? 'Doğrulanan Çıktı' : 'Verified Output'}
            </div>
            <pre className="font-mono text-[11.5px] leading-relaxed text-[var(--tx)] whitespace-pre-wrap break-words">
              {intel.python.output}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
