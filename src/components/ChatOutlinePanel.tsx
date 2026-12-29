import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  GitBranch,
  ListTree,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ChatMessage } from '../lib/firebase';
import { Language } from '../lib/i18n';
import { copyTextReliable } from '../lib/clipboard';

export interface PinnedChatQuote {
  id: string;
  messageId: string;
  role: 'user' | 'assistant';
  excerpt: string;
  createdAt: number;
}

interface ChatOutlinePanelProps {
  open: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  pinnedQuotes: PinnedChatQuote[];
  lang: Language;
  onJumpToMessage: (messageId: string) => void;
  onBranchFromMessage: (msgIdx: number) => void;
  onRemovePinnedQuote: (quoteId: string) => void;
  onClearAllPins: () => void;
}

function summarizeMessageText(text: string, maxLen = 110): string {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, '[code]')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen).trim()}…` : cleaned;
}

export function ChatOutlinePanel({
  open,
  onClose,
  messages,
  pinnedQuotes,
  lang,
  onJumpToMessage,
  onBranchFromMessage,
  onRemovePinnedQuote,
  onClearAllPins,
}: ChatOutlinePanelProps) {
  const isTr = lang === 'tr';
  const [tab, setTab] = useState<'outline' | 'pins'>('outline');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const outlineEntries = useMemo(() => {
    const entries: Array<{
      turnIndex: number;
      msgIdx: number;
      message: ChatMessage;
      replyPreview: string;
      replyMsgIdx: number | null;
      isPinned: boolean;
    }> = [];
    const pinnedSet = new Set(pinnedQuotes.map((p) => p.messageId));
    let turn = 0;
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.role !== 'user') continue;
      turn += 1;
      const next = messages[i + 1];
      const hasReply = next && next.role === 'assistant';
      entries.push({
        turnIndex: turn,
        msgIdx: i,
        message: msg,
        replyPreview: hasReply ? summarizeMessageText(next.content, 96) : '',
        replyMsgIdx: hasReply ? i + 1 : null,
        isPinned: pinnedSet.has(msg.id) || (hasReply ? pinnedSet.has(next.id) : false),
      });
    }
    return entries;
  }, [messages, pinnedQuotes]);

  const filteredOutline = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return outlineEntries;
    return outlineEntries.filter(
      (item) =>
        item.message.content.toLowerCase().includes(q) ||
        item.replyPreview.toLowerCase().includes(q)
    );
  }, [outlineEntries, query]);

  const filteredPins = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pinnedQuotes;
    return pinnedQuotes.filter((p) => p.excerpt.toLowerCase().includes(q));
  }, [pinnedQuotes, query]);

  const handleCopyQuote = async (quote: PinnedChatQuote) => {
    const ok = await copyTextReliable(quote.excerpt);
    if (ok) {
      setCopiedId(quote.id);
      window.setTimeout(() => setCopiedId((curr) => (curr === quote.id ? null : curr)), 1500);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Mobile subtle backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/25 dark:bg-black/50 backdrop-blur-[2px] lg:hidden"
          />

          <motion.aside
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            aria-label={isTr ? 'Sohbet özeti ve sabitlenenler' : 'Conversation outline and pinned quotes'}
            className="fixed right-3 top-[calc(58px+env(safe-area-inset-top))] bottom-3 z-50 w-[min(360px,calc(100vw-24px))] flex flex-col rounded-[24px] border border-[var(--bd)] bg-[var(--card)] text-[var(--tx)] shadow-xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 pt-3.5 pb-3 border-b border-[var(--bd)]/80 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center p-0.5 rounded-full bg-[var(--surf)] border border-[var(--bd)]/75">
                  <button
                    type="button"
                    onClick={() => setTab('outline')}
                    className={`h-7 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      tab === 'outline'
                        ? 'bg-[var(--tx)] text-[var(--bg)]'
                        : 'text-[var(--mut)] hover:text-[var(--tx)]'
                    }`}
                  >
                    <ListTree className="w-3.5 h-3.5" />
                    <span>{isTr ? 'Akış' : 'Outline'}</span>
                    <span className="tabular-nums opacity-75">{outlineEntries.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('pins')}
                    className={`h-7 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      tab === 'pins'
                        ? 'bg-[var(--tx)] text-[var(--bg)]'
                        : 'text-[var(--mut)] hover:text-[var(--tx)]'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{isTr ? 'Alıntılar' : 'Pinned'}</span>
                    {pinnedQuotes.length > 0 && (
                      <span className="tabular-nums opacity-75">{pinnedQuotes.length}</span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-full text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                  aria-label={isTr ? 'Kapat' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Search Filter */}
              {(outlineEntries.length > 3 || pinnedQuotes.length > 3) && (
                <div className="flex items-center gap-2 px-3 h-8 rounded-full bg-[var(--surf)] border border-[var(--bd)]/75">
                  <Search className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      tab === 'outline'
                        ? isTr
                          ? 'Mesajlarda ara…'
                          : 'Filter turns…'
                        : isTr
                          ? 'Sabitlenenlerde ara…'
                          : 'Filter pinned quotes…'
                    }
                    className="flex-1 min-w-0 bg-transparent text-xs text-[var(--tx)] placeholder:text-[var(--mut)] outline-none"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                      aria-label={isTr ? 'Temizle' : 'Clear'}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
              {tab === 'outline' ? (
                filteredOutline.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-1.5">
                    <p className="text-xs font-medium text-[var(--tx)]">
                      {query
                        ? isTr
                          ? 'Eşleşen mesaj bulunamadı'
                          : 'No matching turns'
                        : isTr
                          ? 'Henüz mesaj yok'
                          : 'No turns in this chat yet'}
                    </p>
                    <p className="text-[11.5px] text-[var(--mut)]">
                      {isTr
                        ? 'Uzun sohbetlerde istediğin tura tek tıkla atlayabilir veya sohbeti oradan çatallayabilirsin.'
                        : 'Jump directly to any turn or fork the conversation from any point.'}
                    </p>
                  </div>
                ) : (
                  filteredOutline.map((entry) => {
                    const userTitle =
                      summarizeMessageText(entry.message.content, 86) ||
                      (isTr ? 'Ekli mesaj' : 'Attachment message');
                    const forkTargetIdx = entry.replyMsgIdx ?? entry.msgIdx;
                    return (
                      <div
                        key={entry.message.id}
                        className="group rounded-2xl border border-transparent hover:border-[var(--bd)]/80 hover:bg-[var(--surf)]/65 transition-all p-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              onJumpToMessage(entry.message.id);
                              if (window.innerWidth < 1024) onClose();
                            }}
                            className="flex-1 min-w-0 text-left cursor-pointer space-y-1"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-[10.5px] text-[var(--mut)] tabular-nums">
                                {String(entry.turnIndex).padStart(2, '0')}
                              </span>
                              {entry.isPinned && (
                                <Pin className="w-2.5 h-2.5 text-[var(--tx)] shrink-0" />
                              )}
                            </div>
                            <p className="text-[12.5px] font-medium text-[var(--tx)] leading-snug line-clamp-2">
                              {userTitle}
                            </p>
                            {entry.replyPreview && (
                              <p className="text-[11.5px] text-[var(--mut)] leading-relaxed line-clamp-1">
                                {entry.replyPreview}
                              </p>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              onBranchFromMessage(forkTargetIdx);
                              onClose();
                            }}
                            title={isTr ? 'Bu noktadan sohbeti çatalla' : 'Fork chat from here'}
                            aria-label={isTr ? 'Bu noktadan sohbeti çatalla' : 'Fork chat from here'}
                            className="opacity-70 lg:opacity-0 group-hover:opacity-100 focus:opacity-100 w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--bg)] transition-all cursor-pointer shrink-0 mt-0.5"
                          >
                            <GitBranch className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )
              ) : filteredPins.length === 0 ? (
                <div className="py-12 px-5 text-center space-y-2">
                  <div className="w-9 h-9 rounded-full bg-[var(--surf)] mx-auto flex items-center justify-center text-[var(--mut)]">
                    <Pin className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-medium text-[var(--tx)]">
                    {query
                      ? isTr
                        ? 'Eşleşen alıntı yok'
                        : 'No matching pinned quotes'
                      : isTr
                        ? 'Henüz sabitlenmiş alıntı yok'
                        : 'No pinned quotes yet'}
                  </p>
                  <p className="text-[11.5px] text-[var(--mut)] leading-relaxed">
                    {isTr
                      ? 'Herhangi bir mesajdaki raptiye simgesine tıkla — istersen önce metin seçip sadece o kısmı sabitle.'
                      : 'Tap the pin icon on any message — or highlight text first to pin that exact quote.'}
                  </p>
                </div>
              ) : (
                filteredPins.map((quote) => (
                  <div
                    key={quote.id}
                    className="group rounded-2xl border border-[var(--bd)]/75 bg-[var(--surf)]/40 hover:bg-[var(--surf)]/80 transition-colors p-3 space-y-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToMessage(quote.messageId);
                        if (window.innerWidth < 1024) onClose();
                      }}
                      className="w-full text-left cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--mut)]">
                        <span className="font-mono uppercase tracking-[0.06em]">
                          {quote.role === 'user'
                            ? isTr
                              ? 'Sen'
                              : 'You'
                            : 'Longclaw'}
                        </span>
                        <span className="tabular-nums">
                          {new Date(quote.createdAt).toLocaleTimeString(
                            isTr ? 'tr-TR' : 'en-US',
                            { hour: '2-digit', minute: '2-digit' }
                          )}
                        </span>
                      </div>
                      <p className="text-[12.5px] leading-relaxed text-[var(--tx)] line-clamp-4">
                        “{quote.excerpt}”
                      </p>
                    </button>

                    <div className="flex items-center justify-end gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyQuote(quote)}
                        className="h-6 px-2 rounded-full inline-flex items-center gap-1 text-[11px] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--bg)] transition-colors cursor-pointer"
                      >
                        {copiedId === quote.id ? (
                          <Check className="w-3 h-3 text-[var(--tx)]" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>
                          {copiedId === quote.id
                            ? isTr
                              ? 'Kopyalandı'
                              : 'Copied'
                            : isTr
                              ? 'Kopyala'
                              : 'Copy'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemovePinnedQuote(quote.id)}
                        className="h-6 w-6 rounded-full inline-flex items-center justify-center text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--bg)] transition-colors cursor-pointer"
                        title={isTr ? 'Sabitlemeyi kaldır' : 'Unpin quote'}
                        aria-label={isTr ? 'Sabitlemeyi kaldır' : 'Unpin quote'}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            {tab === 'pins' && pinnedQuotes.length > 0 && (
              <div className="px-4 py-2.5 border-t border-[var(--bd)]/80 flex items-center justify-between text-[11px] text-[var(--mut)] shrink-0">
                <span className="tabular-nums">
                  {pinnedQuotes.length}{' '}
                  {isTr ? 'sabitli alıntı' : pinnedQuotes.length === 1 ? 'pinned quote' : 'pinned quotes'}
                </span>
                <button
                  type="button"
                  onClick={onClearAllPins}
                  className="hover:text-[var(--tx)] transition-colors cursor-pointer"
                >
                  {isTr ? 'Tümünü temizle' : 'Clear all'}
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
