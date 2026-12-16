import { ChatSession } from './firebase';
import { Language } from './i18n';
import { getChatModelOption, isValidChatModel } from './models';

const DRAFTS_STORAGE_KEY = 'lc_chat_drafts_v1';
const MAX_STORED_DRAFTS = 25;

interface StoredDraftMap {
  [chatKey: string]: {
    text: string;
    updatedAt: number;
  };
}

function readDraftMap(): StoredDraftMap {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as StoredDraftMap;
  } catch {
    // Ignore storage read errors
  }
  return {};
}

function writeDraftMap(map: StoredDraftMap): void {
  try {
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.updatedAt || 0) - (a[1]?.updatedAt || 0))
      .slice(0, MAX_STORED_DRAFTS);
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore quota/storage errors
  }
}

export function loadChatDraft(chatId: string | null | undefined): string {
  const key = chatId || '__new__';
  const map = readDraftMap();
  return typeof map[key]?.text === 'string' ? map[key].text : '';
}

export function saveChatDraft(chatId: string | null | undefined, text: string): void {
  const key = chatId || '__new__';
  const map = readDraftMap();
  if (!text.trim()) {
    if (key in map) {
      delete map[key];
      writeDraftMap(map);
    }
    return;
  }
  map[key] = { text, updatedAt: Date.now() };
  writeDraftMap(map);
}

export function clearChatDraft(chatId: string | null | undefined): void {
  const key = chatId || '__new__';
  const map = readDraftMap();
  if (key in map) {
    delete map[key];
    writeDraftMap(map);
  }
}

function stripInternalBlocks(raw: string): string {
  return raw
    .replace(/```longclaw-widget[\s\S]*?```/gi, '')
    .replace(/```gmail-draft[\s\S]*?```/gi, '')
    .replace(/^\s*\[(?:BOT|ACTION|FILE|ANSWER)\b[^\]]*\].*$/gim, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function formatChatAsMarkdown(chat: ChatSession, lang: Language): string {
  const isTr = lang === 'tr';
  const title =
    !chat.title || chat.title === 'Yeni sohbet' || chat.title === 'New chat'
      ? isTr
        ? 'Longclaw Sohbeti'
        : 'Longclaw Conversation'
      : chat.title;

  const dateStr = new Date(chat.updatedAt || chat.createdAt || Date.now()).toLocaleString(
    isTr ? 'tr-TR' : 'en-US',
    { dateStyle: 'medium', timeStyle: 'short' }
  );

  const lines: string[] = [
    `# ${title}`,
    '',
    `> ${isTr ? 'Dışa aktarıldı' : 'Exported'} · ${dateStr}`,
    '',
    '---',
    '',
  ];

  for (const msg of chat.messages || []) {
    const clean = stripInternalBlocks(msg.content || '');
    if (!clean) continue;

    if (msg.role === 'user') {
      lines.push(`### ${isTr ? 'Sen' : 'You'}`);
      lines.push('');
      lines.push(clean);
      lines.push('');
    } else {
      const modelSuffix =
        msg.modelId && isValidChatModel(msg.modelId)
          ? ` · ${getChatModelOption(msg.modelId).shortName}`
          : '';
      lines.push(`### Longclaw${modelSuffix}`);
      lines.push('');
      lines.push(clean);
      if (msg.sources && msg.sources.length > 0) {
        lines.push('');
        lines.push(`**${isTr ? 'Kaynaklar' : 'Sources'}:**`);
        for (const s of msg.sources) {
          if (s.url) {
            lines.push(`- [${s.title || s.url}](${s.url})`);
          }
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

export function downloadMarkdownFile(title: string, markdown: string): void {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9çğıöşü\s-]/gi, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 48) || 'longclaw-chat';

  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface SmartFollowUp {
  label: string;
  prompt: string;
}

export function buildSmartFollowUps(content: string, lang: Language): SmartFollowUp[] {
  const isTr = lang === 'tr';
  const trimmed = (content || '').trim();
  if (trimmed.length < 40) return [];

  const hasCode = /```[\s\S]*?```/.test(trimmed);
  const isLong = trimmed.length > 900;

  if (hasCode) {
    return isTr
      ? [
          {
            label: 'Adım adım açıkla',
            prompt: 'Yukarıdaki kodu temel mantığı ve kritik satırlarıyla adım adım açıkla.',
          },
          {
            label: 'Test ekle',
            prompt: 'Yukarıdaki kod için uç durumları kapsayan temiz birim testleri yaz.',
          },
          {
            label: 'Optimize et',
            prompt: 'Yukarıdaki kodu performans, okunabilirlik ve hata yönetimi açısından iyileştir.',
          },
        ]
      : [
          {
            label: 'Explain line by line',
            prompt: 'Walk through the key parts of the code above clearly and concisely.',
          },
          {
            label: 'Add tests',
            prompt: 'Write clean unit tests covering edge cases for the code above.',
          },
          {
            label: 'Optimize it',
            prompt: 'Refactor the code above for better performance, clarity, and edge-case handling.',
          },
        ];
  }

  if (isLong) {
    return isTr
      ? [
          {
            label: 'Kısaca özetle',
            prompt: 'Yukarıdaki yanıtı en kritik 3-5 maddede kısaca özetle.',
          },
          {
            label: 'Eylem planı çıkar',
            prompt: 'Yukarıdakileri hemen uygulanabilir, önceliklendirilmiş bir eylem planına dönüştür.',
          },
          {
            label: 'Somut örnek ver',
            prompt: 'Bu anlattıklarını gerçek hayattan somut bir örnekle göster.',
          },
        ]
      : [
          {
            label: 'Summarize briefly',
            prompt: 'Distill the key takeaways from your answer above into 3–5 sharp bullets.',
          },
          {
            label: 'Turn into action plan',
            prompt: 'Turn your answer above into a concrete, prioritized step-by-step action plan.',
          },
          {
            label: 'Give a concrete example',
            prompt: 'Illustrate the main idea above with a concrete, real-world example.',
          },
        ];
  }

  return isTr
    ? [
        {
          label: 'Daha derine in',
          prompt: 'Bu konuyu nüansları ve artı-eksileriyle daha derinlemesine aç.',
        },
        {
          label: 'Örneklerle göster',
          prompt: 'Bunu daha iyi kavramam için 2 net örnek ver.',
        },
        {
          label: 'Daha sade anlat',
          prompt: 'Aynı fikri çok daha sade ve günlük bir dille açıkla.',
        },
      ]
    : [
        {
          label: 'Go deeper',
          prompt: 'Go deeper into the nuances, trade-offs, and key details of your answer above.',
        },
        {
          label: 'Show examples',
          prompt: 'Give 2 clear, practical examples that illustrate your answer above.',
        },
        {
          label: 'Explain simpler',
          prompt: 'Re-explain the same idea in much simpler, everyday terms.',
        },
      ];
}
