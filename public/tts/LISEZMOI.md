# Voix naturelle du narrateur (fichiers tiers)

Ces fichiers permettent au PC Hôte de parler avec une voix neuronale, directement
dans le navigateur, sans compte ni clé. Code : `src/host/narrator/piperVoice.ts`.

| Fichier | Origine | Licence |
| --- | --- | --- |
| `fr-siwis-medium.onnx`, `fr-siwis-medium.onnx.json` | Voix « Siwis » du projet [Piper](https://github.com/rhasspy/piper) (version 0.0.2), copie de secours | Modèle : MIT (Piper). Données d'entraînement SIWIS : CC-BY 4.0, University of Edinburgh (https://datashare.is.ed.ac.uk/handle/10283/2353) |
| `piper_phonemize.js`, `.wasm`, `.data` | Paquet npm `@diffusionstudio/piper-wasm` 1.0.0 (piper-phonemize + espeak-ng) | espeak-ng : GPL-3.0 ; piper-phonemize : MIT |
| `ort-wasm-simd-threaded.mjs`, `.wasm` | Paquet npm `onnxruntime-web` (copie de `node_modules/onnxruntime-web/dist/`) | MIT (Microsoft) |

En ligne, le jeu essaie d'abord la version récente de la même voix publiée sur
Hugging Face (`rhasspy/piper-voices`, v1.0.0), puis ces fichiers locaux.

Après une mise à jour de `onnxruntime-web`, recopier les deux fichiers `ort-wasm-simd-threaded.*`.
