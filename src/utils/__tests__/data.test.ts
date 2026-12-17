import { describe, expect, it } from 'vitest';
import { validateData } from '../validateData';
import culture_g from '../../data/culture_g.json';
import generations from '../../data/generations.json';
import musique from '../../data/musique.json';
import noel_famille from '../../data/noel_famille.json';

// Liste des fichiers présents dans public/ (sans API Node : compatible avec le tsconfig navigateur).
const publicFiles = new Set(
  Object.keys(import.meta.glob('../../../public/**/*', { eager: false, query: '?url' }))
    .map((k) => k.replace('../../../public', '')),
);
const normalize = (url: string) => (url.startsWith('/') ? url : `/${url}`);

describe('fichiers de questions (src/data)', () => {
  const report = validateData(
    { culture_g, generations, musique, noel_famille },
    { audioExists: (url) => publicFiles.has(normalize(url)) },
  );

  it('ne contiennent aucune erreur', () => {
    const summary = Object.entries(report.counts).map(([f, n]) => `${f} : ${n}`).join(' · ');
    console.log(`\n📚 ${summary}`);
    if (report.warnings.length) console.log(`⚠️  ${report.warnings.length} avertissement(s) :\n  - ${report.warnings.join('\n  - ')}`);
    if (report.errors.length) console.log(`❌ ${report.errors.length} erreur(s) :\n  - ${report.errors.join('\n  - ')}`);
    expect(report.errors).toEqual([]);
  });
});

describe('validateur', () => {
  it('détecte les erreurs courantes', () => {
    const r = validateData({
      culture_g: [
        { id: 'a', question: 'Q ?', answer: 'Paris', wrongOptions: ['Lyon', 'paris', 'Nice'], duoWrongOption: 'Lyon' },
        { id: 'a', question: 'Q ?', answer: 'X', wrongOptions: ['A', 'B'], duoWrongOption: 'X' },
      ],
      generations: [{ id: 'g', question: 'Q', answer: 'A', wrongOptions: ['B', 'C', 'D'], duoWrongOption: 'B', generation: 'gen_1990' }],
      musique: [
        { id: 'm1', musicType: 'paroles', question: 'Q', answer: 'A', wrongOptions: ['B', 'C', 'D'], duoWrongOption: 'B', lyrics: 'sans trou' },
        { id: 'm2', musicType: 'annee', question: 'Q', answer: 'mille', wrongOptions: ['B', 'C', 'D'], duoWrongOption: 'B', audioUrl: '/audio/absent.mp3' },
      ],
      noel_famille: [{ id: 'f', type: 'sondage', intensity: 'fort', prompt: '' }],
    }, { audioExists: () => false });
    const all = r.errors.join('\n');
    expect(all).toMatch(/identique à la bonne réponse/);
    expect(all).toMatch(/id en double/);
    expect(all).toMatch(/3 mauvaises réponses/);
    expect(all).toMatch(/duoWrongOption » est la bonne réponse/);
    expect(all).toMatch(/« generation » doit valoir/);
    expect(all).toMatch(/trou « _____ »/);
    expect(all).toMatch(/pas une année/);
    expect(all).toMatch(/fichier audio introuvable/);
    expect(all).toMatch(/« type » doit valoir/);
    expect(all).toMatch(/« intensity » doit valoir/);
    expect(all).toMatch(/« prompt » manquant/);
  });
});
