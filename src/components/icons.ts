import {
  CalendarDays, CassetteTape, Copy, Crosshair, Disc3, Eye, EyeOff, Feather, FolderOpen, Globe, HeartHandshake, Music,
  MicVocal, PenLine, Quote, Shield, Snail, Spade, Sparkles, Target, TreePine, UserRoundX, Vote, Zap, Heart,
  type LucideIcon,
} from 'lucide-react';
import type { GameMode, JokerId, MusicType, QuestionKind } from '../types';

export const MODE_ICON: Record<GameMode, LucideIcon> = {
  famille: TreePine,
  generations: CassetteTape,
  culture_g: Globe,
  musique: Music,
};

/** Bannières d'épreuve du Quiz Musique : icône + couleur distinctes. */
export const MUSIC_STYLE: Record<MusicType, { Icon: LucideIcon; color: string; short: string }> = {
  artiste: { Icon: MicVocal, color: '#e6b85c', short: 'Chanteur' },
  titre: { Icon: Disc3, color: '#2e86ab', short: 'Titre' },
  paroles: { Icon: Quote, color: '#d94e4e', short: 'Paroles' },
  annee: { Icon: CalendarDays, color: '#3ca374', short: 'Année' },
};

export const KIND_ICON: Record<Exclude<QuestionKind, 'quiz'>, LucideIcon> = {
  vote_classic: Vote,
  vote_double: Eye,
  free_text: PenLine,
  dossier: FolderOpen,
};

export const JOKER_ICON: Record<JokerId, LucideIcon> = { double: Copy, shield: Shield, poker: Spade };

export const TROPHY_ICON: Record<string, LucideIcon> = {
  telepathe: Sparkles,
  ennemi: Target,
  ange: Heart,
  mouton: UserRoundX,
  sniper: Crosshair,
  fusionnel: HeartHandshake,
  etrangers: EyeOff,
  plume: Feather,
  rapide: Zap,
  escargot: Snail,
};
