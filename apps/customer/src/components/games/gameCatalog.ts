import type { GameMenuFood } from './FoodTicTacToe';
import type { CustomerThemeKey } from '@/lib/theme';

export type GameCategory = 'card_board' | 'arcade';

export interface GameAppMeta {
  id: 'penalty-shootout' | 'uno' | 'tic-tac-toe' | 'burger-stack';
  href: string;
  title: string;
  shortTitle: string;
  tagline: string;
  description: string;
  category: GameCategory;
  categoryLabel: string;
  playersLabel: string;
  modeBadge: string;
  engineBadge: string;
  emoji: string;
  accentGradient: string;
  chipColor: string;
  features: string[];
  multiplayer: boolean;
}

export const GAME_CATALOG: GameAppMeta[] = [
  {
    id: 'penalty-shootout',
    href: '/games/penalty-shootout',
    title: 'Free Kick Classic 3D',
    shortTitle: 'Free Kick 3D',
    tagline: 'Swipe & curve free kicks past a 3D jumping wall',
    description:
      'Swipe upward to shoot & bend the ball in mid-air around a 3D jumping wall wearing real 2025/26 jerseys for Argentina, Brazil, Bangladesh, Real Madrid, Barça, France, Portugal & Germany. Includes Bullseye targets + FIFA Penalty Shootout mode!',
    category: 'arcade',
    categoryLabel: 'Sports 3D',
    playersLabel: '8 Real Teams',
    modeBadge: 'Free Kick & Penalties',
    engineBadge: '3D WebGL',
    emoji: '⚽',
    accentGradient: 'from-[#0EA5E9] via-[#15803D] to-[#0B3B24]',
    chipColor: '#38BDF8',
    features: ['Swipe & Curve', '3D Jumping Wall', 'Bullseye Targets', 'Real 25/26 Kits'],
    multiplayer: false,
  },
  {
    id: 'uno',
    href: '/games/uno',
    title: 'UNO 3D Tabletop',
    shortTitle: 'UNO 3D',
    tagline: 'Official 108-card tabletop arena in Three.js',
    description:
      'Play on a live 3D felt table with flying card arcs, glowing turn ring, stacking +2/+4, Wild +4 bluff challenges, UNO! catch penalties, and 2–4 player Bots or Pass & Play.',
    category: 'card_board',
    categoryLabel: 'Card & Board',
    playersLabel: '2–4 Players',
    modeBadge: 'Bots / Pass & Play',
    engineBadge: '3D WebGL',
    emoji: '🃏',
    accentGradient: 'from-[#D92D20] via-[#9B1C1C] to-[#18181B]',
    chipColor: '#EAB308',
    features: ['3D Flying Cards', 'Stack +2/+4', 'Bluff Challenge', 'Camera Angles'],
    multiplayer: true,
  },
  {
    id: 'tic-tac-toe',
    href: '/games/tic-tac-toe',
    title: 'Food Tic-Tac-Toe 3D',
    shortTitle: 'Tic-Tac-Toe 3D',
    tagline: '3D cafe serving tray with menu-dish medallions',
    description:
      'Challenge an unbeatable Chef Bot or a friend using real dishes from the restaurant menu or classic burgers, pizzas, and treats dropped onto a glowing 3D board.',
    category: 'card_board',
    categoryLabel: 'Card & Board',
    playersLabel: '1–2 Players',
    modeBadge: 'Chef Bot / 2P',
    engineBadge: '3D WebGL',
    emoji: '🍔',
    accentGradient: 'from-[#F59E0B] via-[#EA580C] to-[#7C2D12]',
    chipColor: '#FF943B',
    features: ['Menu Dish Tokens', '3D Win Beam', 'Minimax AI', 'Confetti FX'],
    multiplayer: true,
  },
  {
    id: 'burger-stack',
    href: '/games/burger-stack',
    title: 'Burger Stack 3D',
    shortTitle: 'Burger Stack 3D',
    tagline: 'Sky-high 3D gourmet tower physics arcade',
    description:
      'Time your drops to stack patties, melted cheese, crispy lettuce, and sesame buns into a towering 3D burger. Overhangs slice off and tumble away — nail combos for Perfect sparks!',
    category: 'arcade',
    categoryLabel: 'Arcade',
    playersLabel: 'Solo High-Score',
    modeBadge: 'Endless Tower',
    engineBadge: '3D WebGL',
    emoji: '🥞',
    accentGradient: 'from-[#16A34A] via-[#0F766E] to-[#0B3B24]',
    chipColor: '#4ADE80',
    features: ['Slice Physics', 'Perfect Streaks', 'Auto Camera', 'Best Score'],
    multiplayer: false,
  },
];

export interface GameLaunchContext {
  restaurantName: string;
  menuFoods: GameMenuFood[];
  returnTo: string | null;
  theme?: CustomerThemeKey;
}

const CONTEXT_STORAGE_KEY = 'qrdine_game_context';

export function saveGameLaunchContext(ctx: GameLaunchContext): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(CONTEXT_STORAGE_KEY, JSON.stringify(ctx));
  } catch {
    // ignore storage quota errors
  }
}

export function readGameLaunchContext(): GameLaunchContext {
  const fallback: GameLaunchContext = {
    restaurantName: 'QR Dine Arcade',
    menuFoods: [],
    returnTo: null,
  };
  if (typeof window === 'undefined') return fallback;

  let stored: Partial<GameLaunchContext> | null = null;
  try {
    const raw = window.sessionStorage.getItem(CONTEXT_STORAGE_KEY);
    if (raw) stored = JSON.parse(raw) as Partial<GameLaunchContext>;
  } catch {
    stored = null;
  }

  let urlReturnTo: string | null = null;
  try {
    const sp = new URLSearchParams(window.location.search);
    const rt = sp.get('returnTo');
    if (rt && rt.startsWith('/') && !rt.startsWith('//')) {
      urlReturnTo = rt;
    }
  } catch {
    urlReturnTo = null;
  }

  const returnTo =
    urlReturnTo ??
    (stored?.returnTo && stored.returnTo.startsWith('/') && !stored.returnTo.startsWith('//')
      ? stored.returnTo
      : null);

  return {
    restaurantName:
      typeof stored?.restaurantName === 'string' && stored.restaurantName.trim()
        ? stored.restaurantName
        : fallback.restaurantName,
    menuFoods: Array.isArray(stored?.menuFoods) ? stored.menuFoods : [],
    returnTo,
    theme: stored?.theme,
  };
}
