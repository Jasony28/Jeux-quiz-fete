import { isNaturalVoice, narrator, useNarratorState, type NarratorScope } from './narrator';
import { PIPER_VOICE_NAME, PIPER_VOICE_URI, piperSupported } from './piperVoice';
import { PREMIUM_VOICE_NAME, PREMIUM_VOICE_URI, premiumUrl } from './premiumVoice';

/** Panneau de réglage du narrateur (PC Hôte), mémorisé dans le localStorage. */
export function NarratorPanel({ onClose }: { onClose: () => void }) {
  const { settings: s, voices, activeVoice, supported, piper, premium } = useNarratorState();
  const usingPremium = activeVoice === PREMIUM_VOICE_URI;
  const usingPiper = activeVoice === PIPER_VOICE_URI;
  const set = narrator.setSettings.bind(narrator);
  const current = usingPiper ? undefined : voices.find((v) => v.uri === (s.voiceURI ?? activeVoice));
  const hasNatural = voices.some((v) => isNaturalVoice(v.name));
  return (
    <div className="card absolute bottom-14 right-4 z-40 max-h-[calc(100%-5rem)] w-[26rem] max-w-[96vw] overflow-y-auto p-5 mini:top-2 mini:bottom-[54px] mini:max-h-none mini:w-[36rem] text-base" style={{ background: "#113638" }} onKeyDown={(e) => e.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-3xl text-or">🎙️ Narrateur</h2>
        <button className="btn-ghost px-3 py-1" onClick={onClose}>✕</button>
      </div>
      {!supported && (
        <p className="mb-3 rounded-xl bg-canneberge/30 p-2 text-sm">Ce navigateur ne propose pas de synthèse vocale. Utilisez Chrome ou Edge sur le PC de la TV.</p>
      )}
      <label className="mb-3 flex items-center justify-between gap-3">
        <span>Narrateur <span className="kbd">N</span></span>
        <button
          className={`${s.enabled ? 'btn-or' : 'btn-ghost'} px-4 py-1`}
          onClick={() => narrator.toggle()}
        >
          {s.enabled ? 'Activé' : 'Désactivé'}
        </button>
      </label>
      <label className="mb-3 block">
        <span className="mb-1 block text-sm opacity-80">Voix</span>
        <select
          className="w-full rounded-xl bg-white/10 px-3 py-2 text-creme"
          value={s.voiceURI ?? ''}
          onChange={(e) => set({ voiceURI: e.target.value || null })}
        >
          <option value="" className="text-black">Automatique (recommandé : Fred, sinon voix naturelle du jeu)</option>
          {premiumUrl() && <option value={PREMIUM_VOICE_URI} className="text-black">⭐ {PREMIUM_VOICE_NAME}</option>}
          {piperSupported() && <option value={PIPER_VOICE_URI} className="text-black">⭐ {PIPER_VOICE_NAME}</option>}
          {voices.map((v) => (
            <option key={v.uri} value={v.uri} className="text-black">{isNaturalVoice(v.name) ? '⭐ ' : ''}{v.name} ({v.lang})</option>
          ))}
        </select>
        {usingPremium && (
          <span className="mt-2 block rounded-xl bg-white/10 p-2 text-sm">
            🎙️ Fred (ElevenLabs) {premium === 'ok' ? 'est en ligne ✅' : 'sera utilisé dès la première phrase'}.
          </span>
        )}
        {premium === 'error' && (s.voiceURI === null || s.voiceURI === PREMIUM_VOICE_URI) && (
          <span className="mt-2 block rounded-xl bg-white/10 p-2 text-sm">⚠️ Fred est indisponible pour le moment : voix naturelle du jeu utilisée.</span>
        )}
        {usingPiper && piper.status === 'loading' && (
          <span className="mt-2 block rounded-xl bg-white/10 p-2 text-sm">
            ⏳ Téléchargement de la voix naturelle : {Math.round(piper.progress * 100)} % (une seule fois, ≈ 70 Mo). En attendant, la voix du système prend le relais.
          </span>
        )}
        {usingPiper && piper.status === 'ready' && (
          <span className="mt-2 block rounded-xl bg-white/10 p-2 text-sm">
            ✅ Voix naturelle prête. <span className="opacity-60">(Piper, voix Siwis : données CC-BY 4.0, University of Edinburgh)</span>
          </span>
        )}
        {piper.status === 'error' && (s.voiceURI === null || s.voiceURI === PIPER_VOICE_URI) && (
          <span className="mt-2 block rounded-xl bg-white/10 p-2 text-sm">⚠️ La voix naturelle n'a pas pu se charger : voix du système utilisée.</span>
        )}
        {supported && current && !isNaturalVoice(current.name) && (
          <span className="mt-2 block rounded-xl bg-white/10 p-2 text-sm">
            {hasNatural
              ? '💡 Choisissez une voix ⭐ : elles sonnent beaucoup plus naturel.'
              : '💡 Voix « robot » détectée. Pour une vraie voix de présentateur, ouvrez cette page dans Microsoft Edge (voix « Denise », « Vivienne » ou « Henri » Online Natural, gratuites).'}
          </span>
        )}
      </label>
      <label className="mb-3 block">
        <span className="mb-1 block text-sm opacity-80">Vitesse : {s.rate.toFixed(2).replace('.', ',')}</span>
        <input
          type="range" min={0.7} max={1.5} step={0.05} value={s.rate}
          onChange={(e) => set({ rate: Number(e.target.value) })}
          className="w-full accent-[#e6b85c]"
        />
      </label>
      <label className="mb-3 block">
        <span className="mb-1 block text-sm opacity-80">Ce que dit le présentateur</span>
        <select
          className="w-full rounded-xl bg-white/10 px-3 py-2 text-creme"
          value={s.scope}
          onChange={(e) => set({ scope: e.target.value as NarratorScope })}
        >
          <option value="questions" className="text-black">Seulement les questions (le plus économique)</option>
          <option value="mixed" className="text-black">Fred lit les questions, la voix gratuite dit le reste (vannes…)</option>
          <option value="all" className="text-black">Fred dit tout : questions, annonces et vannes</option>
        </select>
      </label>
      <label className="mb-2 flex items-center justify-between gap-3">
        <span>Lire les questions</span>
        <input type="checkbox" className="h-5 w-5 accent-[#e6b85c]" checked={s.readQuestions} onChange={(e) => set({ readQuestions: e.target.checked })} />
      </label>
      <label className="mb-2 flex items-center justify-between gap-3">
        <span>Grand Bêtisier : lire chaque réponse <span className="text-sm opacity-60">(≈ 40 crédits Fred / réponse)</span></span>
        <input type="checkbox" className="h-5 w-5 accent-[#e6b85c]" checked={s.readAnswers !== false} onChange={(e) => set({ readAnswers: e.target.checked })} />
      </label>
      <label className="mb-4 flex items-center justify-between gap-3">
        <span>Attendre la fin de la lecture avant le chrono <span className="text-sm opacity-60">(10 s max.)</span></span>
        <input type="checkbox" className="h-5 w-5 accent-[#e6b85c]" checked={s.waitForReading} disabled={!s.readQuestions} onChange={(e) => set({ waitForReading: e.target.checked })} />
      </label>
      <button
        className="btn-or w-full py-2"
        disabled={!supported}
        onClick={() => {
          narrator.stop();
          if (!narrator.settings.enabled) narrator.setSettings({ enabled: true });
          narrator.sayTest();
        }}
      >
        🔊 Tester la voix
      </button>
      <p className="mt-3 text-xs opacity-60">La voix sort uniquement du PC (jamais des téléphones). Elle se tait pendant les extraits musicaux et quand le son est coupé (M).</p>
    </div>
  );
}
