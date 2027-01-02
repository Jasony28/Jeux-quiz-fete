/** Villes : clientèle, loyer et fête locale. */
import type { CustomerType } from './people';

export type CityId = 'bruxelles' | 'liege' | 'namur' | 'charleroi' | 'mons' | 'lln' | 'tournai' | 'cote' | 'bastogne' | 'eupen'
  | 'dinant' | 'spa' | 'binche' | 'gand';

export interface City {
  id: CityId;
  name: string;
  desc: string;
  /** Loyer de départ, par jour. */
  rent: number;
  /** Passage dans la rue (1 = normal). */
  traffic: number;
  /** Poids de chaque type de client (1 = normal). */
  crowd: Partial<Record<CustomerType, number>>;
  /** Part de clients qui saluent en néerlandais ou en allemand. */
  nl: number;
  de: number;
  /** Façades de la rue. */
  facades: string[];
  tram?: boolean;
}

export const CITIES: City[] = [
  {
    id: 'bruxelles', name: 'Bruxelles', desc: 'Du monde, des navetteurs, des touristes et deux langues. Loyer salé.', rent: 6500, traffic: 1.2,
    crowd: { navetteur: 1.8, touriste: 1.6, senior: 0.8 }, nl: 0.25, de: 0, facades: ['#b6533c', '#e9dcc3', '#8c3b2e', '#d9b98c', '#f0e6d2', '#a84a35'], tram: true,
  },
  {
    id: 'liege', name: 'Liège', desc: 'La Cité ardente : des habitués, des étudiants et zéro chichi.', rent: 4500, traffic: 1.05,
    crowd: { habitue: 1.4, etudiant: 1.4 }, nl: 0.02, de: 0.03, facades: ['#a5452f', '#8f3a2a', '#c96f4a', '#e5d3b3', '#7d3327', '#b85c3e'], tram: true,
  },
  {
    id: 'namur', name: 'Namur', desc: 'La capitale wallonne, tranquille : parfait pour débuter.', rent: 4000, traffic: 1,
    crowd: { senior: 1.2, parent: 1.2 }, nl: 0.03, de: 0, facades: ['#c8b18b', '#a9563f', '#d8c7a3', '#8f8f86', '#b96a4b', '#e4d9c2'],
  },
  {
    id: 'charleroi', name: 'Charleroi', desc: 'Loyer doux, clients fidèles et billets à gratter qui partent comme des petits pains.', rent: 2900, traffic: 0.95,
    crowd: { habitue: 1.8, touriste: 0.3 }, nl: 0.01, de: 0, facades: ['#8a3b2a', '#9c4a36', '#70443a', '#c0714f', '#a65a44', '#5f5a55'],
  },
  {
    id: 'mons', name: 'Mons', desc: 'Étudiants la semaine, familles le week-end et la folie du Doudou.', rent: 3800, traffic: 1,
    crowd: { etudiant: 1.5, parent: 1.1 }, nl: 0.02, de: 0, facades: ['#b5543d', '#dccaa6', '#97412f', '#cfa77a', '#a34d38', '#efe3ca'],
  },
  {
    id: 'lln', name: 'Louvain-la-Neuve', desc: 'Une ville d’étudiants : papeterie, boissons et horaires bizarres.', rent: 4800, traffic: 1.1,
    crowd: { etudiant: 3.2, senior: 0.4, navetteur: 0.8 }, nl: 0.04, de: 0, facades: ['#b9603f', '#c57a55', '#a8553a', '#d08a62', '#b36c4b', '#9a4f37'],
  },
  {
    id: 'tournai', name: 'Tournai', desc: 'Cinq clochers, deux frontières et des clients français de passage.', rent: 3500, traffic: 0.95,
    crowd: { touriste: 1.4, senior: 1.3 }, nl: 0.04, de: 0, facades: ['#d9cbb0', '#a24d36', '#bfae90', '#8d3f2d', '#e8ddc6', '#c58a62'],
  },
  {
    id: 'cote', name: 'La Côte', desc: 'Sur la digue : calme en hiver, la folie en été. Cartes-vues à gogo.', rent: 5200, traffic: 0.9,
    crowd: { touriste: 2.6, senior: 1.6, navetteur: 0.3, etudiant: 0.5 }, nl: 0.45, de: 0.05, facades: ['#f2efe6', '#bfd9e6', '#f6e3b4', '#e8c6b0', '#dbe7df', '#f4f1ea'], tram: true,
  },
  {
    id: 'bastogne', name: 'Bastogne', desc: 'L’Ardenne : touristes curieux, hivers blancs et gros pulls.', rent: 3000, traffic: 0.85,
    crowd: { touriste: 2, habitue: 1.3, etudiant: 0.5 }, nl: 0.12, de: 0.08, facades: ['#9a938a', '#b0a99d', '#e9e4da', '#847d75', '#c8bda9', '#f1ece2'],
  },
  {
    id: 'eupen', name: 'Eupen', desc: 'La Belgique germanophone : « Guten Tag » et ponctualité.', rent: 3200, traffic: 0.85,
    crowd: { navetteur: 1.2, parent: 1.3 }, nl: 0.03, de: 0.6, facades: ['#e6e1d6', '#9b4a37', '#cdbfa5', '#7f8a86', '#f0ebe0', '#b8694c'],
  },
  {
    id: 'dinant', name: 'Dinant', desc: 'Au pied du rocher : des kayaks l’été, des saxophones partout et un loyer gentil.', rent: 3100, traffic: 0.88,
    crowd: { touriste: 2.2, habitue: 1.2, navetteur: 0.7 }, nl: 0.12, de: 0.03, facades: ['#c9c2b2', '#8e8b84', '#b98a63', '#e6dcc6', '#7b7f86', '#a35d45'],
  },
  {
    id: 'spa', name: 'Spa', desc: 'Ville d’eaux : des curistes tout détendus, des chapeaux et de belles vitrines.', rent: 4300, traffic: 0.92,
    crowd: { senior: 2, touriste: 1.7, etudiant: 0.5 }, nl: 0.1, de: 0.15, facades: ['#f4eee0', '#dfe7d9', '#e9d3c0', '#cbd8dc', '#f7f3ea', '#d9c7ae'],
  },
  {
    id: 'binche', name: 'Binche', desc: 'Une petite ville bien calme… sauf à Carnaval, où tout le monde danse.', rent: 2700, traffic: 0.88,
    crowd: { habitue: 1.6, parent: 1.3, touriste: 0.6 }, nl: 0.01, de: 0, facades: ['#b1674a', '#d5c19c', '#8f4a38', '#c98f68', '#a89f90', '#e2d3b4'],
  },
  {
    id: 'gand', name: 'Gand', desc: 'Des étudiants, des milliers de vélos et des clients qui disent « dag ». Grande ville, grand loyer.', rent: 5800, traffic: 1.15,
    crowd: { etudiant: 2, touriste: 1.5, navetteur: 1.2 }, nl: 0.85, de: 0.02, facades: ['#a8543c', '#7d6b5a', '#d9c49a', '#8a3f30', '#bfae8f', '#5f6a6b'], tram: true,
  },
];

export const city = (id: string): City => CITIES.find((c) => c.id === id) ?? CITIES[2];
