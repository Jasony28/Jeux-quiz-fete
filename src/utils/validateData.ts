/**
 * Contrôle des fichiers de questions (src/data/*.json) avant le soir J.
 * Lancer : `npm run check:data` (aussi exécuté par `npm test`).
 *
 * - erreurs   : la question serait injouable ou fausserait le score → à corriger.
 * - avertissements : jouable, mais risque de lisibilité (texte trop long pour la TV…).
 */
import { GENERATIONS, INTENSITIES, MUSIC_TYPES } from '../config/gameConfig';
import { normalize } from './fuzzyMatch';

export const LIMITS = {
  /** Au-delà, la question passe sur 4–5 lignes sur la TV (AutoFit réduit la police). */
  questionChars: 180,
  /** Au-delà, une proposition Carré/Duo passe sur 3 lignes sur un téléphone 360 px. */
  optionChars: 60,
  lyricsChars: 260,
  famillePromptChars: 180,
} as const;

export interface DataReport {
  errors: string[];
  warnings: string[];
  counts: Record<string, number>;
}

type Raw = Record<string, unknown>;
const isStr = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

export function validateData(files: {
  culture_g: unknown; generations: unknown; musique: unknown; noel_famille: unknown;
}, opts: { audioExists?: (url: string) => boolean } = {}): DataReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const counts: Record<string, number> = {};
  const seen = new Map<string, string>();

  const checkId = (file: string, q: Raw, i: number): string => {
    const id = isStr(q.id) ? q.id : `#${i + 1}`;
    if (!isStr(q.id)) errors.push(`${file} › ${id} : « id » manquant`);
    else if (seen.has(q.id)) errors.push(`${file} › ${id} : id en double (déjà utilisé dans ${seen.get(q.id)})`);
    else seen.set(q.id, file);
    return id;
  };

  const quizFile = (file: string, list: unknown, kind: 'culture_g' | 'generations' | 'musique') => {
    if (!Array.isArray(list)) return void errors.push(`${file} : le fichier doit contenir un tableau [ … ]`);
    counts[file] = list.length;
    if (!list.length) warnings.push(`${file} : aucune question`);
    list.forEach((raw, i) => {
      if (!raw || typeof raw !== 'object') return void errors.push(`${file} › #${i + 1} : entrée invalide`);
      const q = raw as Raw;
      const id = checkId(file, q, i);
      const at = `${file} › ${id}`;
      if (!isStr(q.question)) errors.push(`${at} : « question » manquante`);
      else if (q.question.length > LIMITS.questionChars) warnings.push(`${at} : question longue (${q.question.length} car. > ${LIMITS.questionChars})`);
      if (!isStr(q.answer)) return void errors.push(`${at} : « answer » manquante`);
      const answer = normalize(q.answer);

      if (!Array.isArray(q.wrongOptions) || q.wrongOptions.length < 3 || !q.wrongOptions.slice(0, 3).every(isStr)) {
        errors.push(`${at} : « wrongOptions » doit contenir 3 mauvaises réponses (Carré)`);
      } else {
        const opts = (q.wrongOptions as string[]).slice(0, 3);
        if (opts.some((o) => normalize(o) === answer)) errors.push(`${at} : une mauvaise réponse est identique à la bonne réponse`);
        if (new Set(opts.map(normalize)).size < 3) errors.push(`${at} : « wrongOptions » contient des doublons`);
        for (const o of [q.answer, ...opts]) if (o.length > LIMITS.optionChars) warnings.push(`${at} : proposition longue « ${o.slice(0, 30)}… » (${o.length} car.)`);
        if (isStr(q.duoWrongOption) && !opts.includes(q.duoWrongOption)) warnings.push(`${at} : « duoWrongOption » n'est pas l'une des wrongOptions`);
      }
      if (!isStr(q.duoWrongOption)) errors.push(`${at} : « duoWrongOption » manquante (Duo)`);
      else if (normalize(q.duoWrongOption) === answer) errors.push(`${at} : « duoWrongOption » est la bonne réponse`);
      if (q.acceptedAnswers !== undefined && (!Array.isArray(q.acceptedAnswers) || !q.acceptedAnswers.every(isStr)))
        errors.push(`${at} : « acceptedAnswers » doit être une liste de textes`);
      if (q.numeric === true && !/^\s*-?\d+([.,]\d+)?\s*$/.test(q.answer)) errors.push(`${at} : « numeric » mais la réponse n'est pas un nombre`);

      if (kind === 'generations') {
        if (!GENERATIONS.some((g) => g.id === q.generation))
          errors.push(`${at} : « generation » doit valoir ${GENERATIONS.map((g) => g.id).join(' | ')}`);
      }
      if (kind === 'musique') {
        if (!MUSIC_TYPES.some((t) => t.id === q.musicType))
          errors.push(`${at} : « musicType » doit valoir ${MUSIC_TYPES.map((t) => t.id).join(' | ')}`);
        if (q.musicType === 'paroles') {
          if (!isStr(q.lyrics) || !/_{3,}/.test(q.lyrics)) errors.push(`${at} : type « paroles » sans « lyrics » contenant le trou « _____ »`);
          else if (q.lyrics.length > LIMITS.lyricsChars) warnings.push(`${at} : paroles longues (${q.lyrics.length} car.)`);
        }
        if (q.musicType === 'annee' && !/^\d{4}$/.test(q.answer.trim())) errors.push(`${at} : type « annee » mais la réponse n'est pas une année (AAAA)`);
        if (q.yearTolerance !== undefined && !(typeof q.yearTolerance === 'number' && q.yearTolerance >= 0)) errors.push(`${at} : « yearTolerance » doit être un nombre ≥ 0`);
        if (q.audioUrl != null) {
          if (!isStr(q.audioUrl)) errors.push(`${at} : « audioUrl » doit être un texte ou null`);
          else if (q.audioUrl.startsWith('/') && opts.audioExists && !opts.audioExists(q.audioUrl))
            errors.push(`${at} : fichier audio introuvable public${q.audioUrl}`);
        }
        const s = q.clipStartSec, e = q.clipEndSec;
        if (typeof s === 'number' && typeof e === 'number' && e <= s) errors.push(`${at} : « clipEndSec » doit être après « clipStartSec »`);
      }
    });
  };

  quizFile('culture_g.json', files.culture_g, 'culture_g');
  quizFile('generations.json', files.generations, 'generations');
  quizFile('musique.json', files.musique, 'musique');

  if (Array.isArray(files.generations)) {
    for (const g of GENERATIONS) {
      const n = (files.generations as Raw[]).filter((q) => q?.generation === g.id).length;
      if (n < 3) warnings.push(`generations.json : seulement ${n} question(s) pour « ${g.label} » (3 conseillées par partie)`);
    }
  }

  const fam = files.noel_famille;
  if (!Array.isArray(fam)) errors.push('noel_famille.json : le fichier doit contenir un tableau [ … ]');
  else {
    counts['noel_famille.json'] = fam.length;
    const types = ['vote_classic', 'vote_double', 'free_text', 'dossier'];
    fam.forEach((raw, i) => {
      const q = (raw ?? {}) as Raw;
      const id = checkId('noel_famille.json', q, i);
      const at = `noel_famille.json › ${id}`;
      if (!types.includes(q.type as string)) errors.push(`${at} : « type » doit valoir ${types.join(' | ')}`);
      if (!INTENSITIES.some((x) => x.id === q.intensity)) errors.push(`${at} : « intensity » doit valoir ${INTENSITIES.map((x) => x.id).join(' | ')}`);
      if (!isStr(q.prompt)) errors.push(`${at} : « prompt » manquant`);
      else if (q.prompt.length > LIMITS.famillePromptChars) warnings.push(`${at} : question longue (${q.prompt.length} car.)`);
    });
  }
  return { errors, warnings, counts };
}
