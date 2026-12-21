import { resolvePublicAsset } from './assets';
import type { AslGlossToken, AslPlan, ChatMessage } from '../types/signai';

interface StarterSignEntry {
  id: string;
  gloss: string;
  synonyms: string[];
  durationMs: number;
  handshape?: string;
  movement?: string;
  nmm?: string;
}

let cachedStarterSigns: StarterSignEntry[] | null = null;

async function loadStarterSigns(): Promise<StarterSignEntry[]> {
  if (cachedStarterSigns) return cachedStarterSigns;
  try {
    const resp = await fetch(resolvePublicAsset('models/starter_signs.json'));
    if (resp.ok) {
      const data = (await resp.json()) as { signs?: StarterSignEntry[] };
      cachedStarterSigns = data.signs ?? [];
      return cachedStarterSigns;
    }
  } catch {
    // fallback empty
  }
  return [];
}

const SKIP_FUNCTION_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been',
  'to', 'of', 'for', 'with', 'do', 'does', 'did', 'can', 'could', 'would',
]);

const WH_WORDS = new Set(['what', 'where', 'who', 'when', 'why', 'how']);
const WH_SIGN_IDS = new Set(['WHAT', 'WHERE', 'WHO', 'WHEN', 'WHY', 'HOW']);

export async function buildBrowserAslPlan(englishText: string): Promise<AslPlan> {
  const signs = await loadStarterSigns();
  if (!signs.length || !englishText.trim()) {
    return {
      coverage: 'none',
      translation_meaning: englishText.trim(),
      asl_structure: 'English text response',
      note: 'Showing English response alongside avatar.',
      glosses: [],
    };
  }

  const synonymMap = new Map<string, StarterSignEntry>();
  for (const sign of signs) {
    for (const syn of sign.synonyms || []) {
      synonymMap.set(syn.toLowerCase(), sign);
    }
  }

  const rawTokens = englishText.match(/[a-zA-Z0-9']+|[.!?]/g) ?? [];
  const rawWords = rawTokens.filter((t) => !['.', '!', '?'].includes(t));
  const words = rawWords.map((w) => w.toLowerCase());
  const glosses: AslGlossToken[] = [];
  let matchedCount = 0;

  let i = 0;
  while (i < words.length) {
    const three = i + 2 < words.length ? `${words[i]} ${words[i + 1]} ${words[i + 2]}` : '';
    const two = i + 1 < words.length ? `${words[i]} ${words[i + 1]}` : '';

    let match = three ? synonymMap.get(three) : undefined;
    if (match) {
      matchedCount += 3;
      i += 3;
    } else {
      match = two ? synonymMap.get(two) : undefined;
      if (match) {
        matchedCount += 2;
        i += 2;
      } else {
        const w = words[i];
        if (SKIP_FUNCTION_WORDS.has(w) && !synonymMap.has(w)) {
          i += 1;
          continue;
        }
        match = synonymMap.get(w);
        if (match) {
          matchedCount += 1;
        } else if (/^\d+$/.test(w)) {
          glosses.push({
            id: w.length === 1 ? `NUMBER_${w}` : `FS:${w}`,
            label: w.length === 1 ? w : `#${w}`,
            kind: 'fingerspell',
            durationMs: Math.max(700, w.length * 340),
            handshape: `ASL Number ${w}`,
            movement: 'Hold number upright cleanly',
            expression: 'neutral',
          });
          matchedCount += 1;
        }
        i += 1;
      }
    }

    if (match && (!glosses.length || glosses[glosses.length - 1].id !== match.id)) {
      glosses.push({
        id: match.id,
        label: match.gloss,
        kind: 'sign',
        durationMs: match.durationMs || 900,
        handshape: match.handshape,
        movement: match.movement,
        expression: match.nmm || 'neutral',
      });
    }
  }

  const spellExplicit = englishText.match(/\bspell\s+([a-zA-Z]{2,14})\b/i);
  if (spellExplicit) {
    const target = spellExplicit[1].toUpperCase();
    glosses.push({
      id: `FS:${target}`,
      label: `FS:${target}`,
      kind: 'fingerspell',
      durationMs: Math.max(700, target.length * 340),
      handshape: `Fingerspell ${target.split('').join('-')}`,
      movement: 'Hold wrist steady at shoulder height',
      expression: 'neutral',
    });
  }

  if (!glosses.length) {
    return {
      coverage: 'none',
      translation_meaning: englishText.trim(),
      asl_structure: 'English text fallback',
      note: 'Read full English reply alongside avatar.',
      glosses: [],
    };
  }

  // Apply SOV desire reorder & WH-final rule
  if (
    glosses.length >= 3 &&
    ['ME', 'YOU', 'WE'].includes(glosses[0].id) &&
    ['WANT', 'NEED'].includes(glosses[1].id) &&
    !WH_SIGN_IDS.has(glosses[2].id)
  ) {
    [glosses[1], glosses[2]] = [glosses[2], glosses[1]];
  }

  if (englishText.includes('?')) {
    const nonWh = glosses.filter((g) => !WH_SIGN_IDS.has(g.id));
    const wh = glosses.filter((g) => WH_SIGN_IDS.has(g.id));
    glosses.splice(0, glosses.length, ...nonWh, ...wh);
    const isWh = words.some((w) => WH_WORDS.has(w));
    glosses.push({
      id: isWh ? 'NMM_WH_Q' : 'NMM_YN_Q',
      label: isWh ? '[NMM:WH-Question]' : '[NMM:Yes/No-Question]',
      kind: 'nmm',
      durationMs: 500,
      handshape: 'Facial Non-Manual Marker',
      movement: isWh ? 'Furrow brows and tilt head' : 'Raise brows and lean forward',
      expression: 'questioning',
    });
  }

  return {
    coverage: matchedCount >= Math.max(1, Math.floor(words.length / 2)) ? 'full' : 'partial',
    translation_meaning: englishText.trim(),
    asl_structure: englishText.includes('?') ? 'ASL Question Grammar' : 'Direct ASL Gloss',
    note: 'Client-side SignAI ASL plan active.',
    glosses: glosses.slice(0, 10),
  };
}

const LOCAL_TOPICS: Array<{ keywords: string[]; answer: string; plain: string; hindi?: string }> = [
  {
    keywords: ['hello', 'hi', 'hey', 'good morning', 'namaste'],
    answer: 'Hello! Welcome to SignAI. You can sign to your camera, speak by voice, or type any question right here.',
    plain: 'Hello! I am SignAI. Sign, speak, or type to ask me anything.',
    hindi: 'नमस्ते! SignAI में आपका स्वागत है। आप साइन, आवाज़ या टाइप करके बात कर सकते हैं।',
  },
  {
    keywords: ['how are you', 'how is it going'],
    answer: 'I am doing great, thank you! How can I help you communicate or learn today?',
    plain: 'I am good, thank you! How can I help you today?',
    hindi: 'मैं बिल्कुल ठीक हूँ, धन्यवाद! आज मैं आपकी क्या मदद कर सकता हूँ?',
  },
  {
    keywords: ['thank', 'thanks'],
    answer: 'You are very welcome! Ask me anything anytime or explore more ASL gestures above.',
    plain: 'You are welcome! Ask anytime.',
    hindi: 'आपका स्वागत है!',
  },
  {
    keywords: ['artificial intelligence', 'what is ai', 'explain ai'],
    answer:
      'Artificial intelligence (AI) lets computers learn patterns from data, understand vision or language, and assist humans—like SignAI reading hand landmarks to recognize ASL.',
    plain: 'Artificial intelligence helps computers learn from examples and solve problems.',
    hindi: 'AI ऐसी तकनीक है जिससे कंप्यूटर डेटा से सीखकर समझदारी से काम कर पाते हैं।',
  },
  {
    keywords: ['machine learning', 'neural', 'mediapipe', 'hand tracking'],
    answer:
      'SignAI runs MediaPipe Hands locally in your browser to track 21 landmarks on each hand and classifies A–Z letters and two-hand gestures with neural networks.',
    plain: 'Your browser tracks 21 points on each hand and predicts signs locally.',
  },
  {
    keywords: ['help', 'guide', 'how does this work', 'who are you', 'what is signai'],
    answer:
      'SignAI combines webcam two-hand ASL recognition, automatic speech output, and a 3D animated signing avatar—running directly in your browser!',
    plain: 'Start your camera to sign or type below. I reply in text, speech, and 3D ASL signs.',
  },
  {
    keywords: ['love', 'happy', 'friend', 'good'],
    answer: 'That sounds wonderful! I am happy to help you learn and communicate with ease.',
    plain: 'I am happy to help you, friend!',
  },
  {
    keywords: ['water', 'eat', 'food', 'hungry', 'drink'],
    answer: 'Staying hydrated with fresh water and eating well is important. Would you like me to sign WATER or EAT on the avatar?',
    plain: 'Water and good food keep you healthy!',
  },
  {
    keywords: ['sad', 'sorry', 'upset'],
    answer: 'I am sorry you are feeling down. Thank you for sharing—take your time, I am right here to chat.',
    plain: 'I am sorry to hear that. I am here to help.',
  },
];

function safeCalc(text: string): string | null {
  const cleaned = text
    .toLowerCase()
    .replace(/\b(what is|calculate|compute|solve|equals?)\b/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[?.]/g, '')
    .trim();
  if (!/^[0-9+\-*/().\s]+$/.test(cleaned) || !/[0-9]/.test(cleaned)) return null;
  try {
    // Only arithmetic characters [0-9 + - * / ( ) .] permitted above
    const val = Function(`"use strict"; return (${cleaned});`)() as unknown;
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Number.isInteger(val) ? String(val) : val.toFixed(4).replace(/\.?0+$/, '');
    }
  } catch {
    return null;
  }
  return null;
}

export async function generateBrowserStandaloneReply(params: {
  message: string;
  history: ChatMessage[];
  responseLanguage: string;
  plainEnglish: boolean;
}): Promise<{ reply: string; aslPlan: AslPlan }> {
  const trimmed = params.message.trim();
  const lower = trimmed.toLowerCase();

  let reply = '';
  const spell = lower.match(/\bspell\s+([a-z]{2,16})\b/);
  if (spell) {
    const word = spell[1].toUpperCase();
    reply = `Here is how you fingerspell ${word} in ASL: ${word.split('').join(' - ')}.`;
  } else {
    const calc = safeCalc(trimmed);
    if (calc !== null) {
      reply = `The answer is ${calc}.`;
    } else if (/\bwhat is my name\b|\bwho am i\b/.test(lower)) {
      const prevName = [...params.history, { text: trimmed } as ChatMessage]
        .reverse()
        .map((m) => m.text.match(/\bmy name is\s+([A-Za-z][A-Za-z'-]{1,24})\b/i)?.[1])
        .find(Boolean);
      reply = prevName
        ? `Your name is ${prevName}!`
        : "You haven't told me your name yet—type 'My name is ...' and I will remember it.";
    } else {
      const nameIntro = trimmed.match(/^(hi|hello)?\s*,?\s*my name is\s+([A-Za-z][A-Za-z'-]{1,24})\b/i);
      if (nameIntro) {
        reply = `Nice to meet you, ${nameIntro[2]}! How can I help you today?`;
      } else {
        const hit = LOCAL_TOPICS.find((t) => t.keywords.some((kw) => lower.includes(kw)));
        if (hit) {
          if (params.responseLanguage === 'Hindi' && hit.hindi) reply = hit.hindi;
          else reply = params.plainEnglish ? hit.plain : hit.answer;
        } else {
          reply =
            `You asked: "${trimmed}". Running in Standalone Browser Mode (SignAI Mini) — webcam sign recognition, ` +
            `voice synthesis, and 3D ASL avatar playback are all active. Run the FastAPI backend for OpenAI & SQLite history.`;
        }
      }
    }
  }

  const aslPlan =
    params.responseLanguage === 'English'
      ? await buildBrowserAslPlan(reply)
      : {
          coverage: 'none' as const,
          note: `ASL avatar covers English starter vocabulary (active: ${params.responseLanguage}).`,
          glosses: [],
        };

  return { reply, aslPlan };
}
