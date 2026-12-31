export type UnoColor = 'red' | 'yellow' | 'green' | 'blue';
export type UnoCardColor = UnoColor | 'wild';
export type UnoCardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | 'draw2'
  | 'wild'
  | 'wild4';

export interface UnoCard {
  id: string;
  color: UnoCardColor;
  value: UnoCardValue;
}

export interface UnoPlayer {
  id: string;
  name: string;
  avatar: string;
  isBot: boolean;
  hand: UnoCard[];
  saidUno: boolean;
  score: number;
  roundsWon: number;
}

export type UnoMode = 'bots' | 'pass_and_play';

export interface UnoRulesConfig {
  stacking: boolean;
  allowChallengeWild4: boolean;
  drawUntilPlayable: boolean;
}

export interface Wild4ChallengeInfo {
  offenderIndex: number;
  targetIndex: number;
  previousColor: UnoColor;
  hadMatchingColor: boolean;
}

export type UnoPhase = 'playing' | 'handoff' | 'round_over';

export interface UnoGameState {
  mode: UnoMode;
  rules: UnoRulesConfig;
  players: UnoPlayer[];
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: UnoColor;
  currentPlayerIndex: number;
  direction: 1 | -1;
  pendingDraw: number;
  pendingDrawKind: 'draw2' | 'wild4' | null;
  drawnPlayableCardId: string | null;
  unoVulnerablePlayerIndex: number | null;
  wild4Challenge: Wild4ChallengeInfo | null;
  phase: UnoPhase;
  roundNumber: number;
  winnerIndex: number | null;
  lastRoundPoints: number;
  statusMessage: string;
  lastActionTone: 'neutral' | 'action' | 'uno' | 'penalty' | 'win';
  moveSeq: number;
}

export const UNO_COLORS: readonly UnoColor[] = ['red', 'yellow', 'green', 'blue'];

const NUMBER_VALUES: readonly UnoCardValue[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
const ACTION_VALUES: readonly UnoCardValue[] = ['skip', 'reverse', 'draw2'];

const BOT_PROFILES: ReadonlyArray<{ name: string; avatar: string }> = [
  { name: 'Chef Bot', avatar: 'CB' },
  { name: 'Sous Bot', avatar: 'SB' },
  { name: 'Pastry Bot', avatar: 'PB' },
];

const COLOR_LABELS: Record<UnoColor, string> = {
  red: 'Red',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
};

const COLOR_SORT_ORDER: Record<UnoCardColor, number> = {
  red: 0,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
};

const VALUE_SORT_ORDER: Record<UnoCardValue, number> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  draw2: 12,
  wild: 13,
  wild4: 14,
};

export function shuffleCards<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Official 108-card UNO deck:
 * Per color (4): 1×0, 2×1..9, 2×skip, 2×reverse, 2×draw2 = 25 × 4 = 100
 * Wilds: 4×wild + 4×wild4 = 8
 * Total = 108 cards
 */
export function createUnoDeck(rng: () => number = Math.random): UnoCard[] {
  const cards: UnoCard[] = [];
  let seq = 0;

  for (const color of UNO_COLORS) {
    cards.push({ id: `c-${seq++}`, color, value: '0' });
    for (const val of NUMBER_VALUES) {
      cards.push({ id: `c-${seq++}`, color, value: val });
      cards.push({ id: `c-${seq++}`, color, value: val });
    }
    for (const act of ACTION_VALUES) {
      cards.push({ id: `c-${seq++}`, color, value: act });
      cards.push({ id: `c-${seq++}`, color, value: act });
    }
  }

  for (let i = 0; i < 4; i += 1) {
    cards.push({ id: `c-${seq++}`, color: 'wild', value: 'wild' });
    cards.push({ id: `c-${seq++}`, color: 'wild', value: 'wild4' });
  }

  return shuffleCards(cards, rng);
}

export function getCardPoints(card: UnoCard): number {
  if (card.value === 'wild' || card.value === 'wild4') return 50;
  if (card.value === 'skip' || card.value === 'reverse' || card.value === 'draw2') return 20;
  return Number(card.value) || 0;
}

export function calculateHandPoints(hand: readonly UnoCard[]): number {
  return hand.reduce((sum, card) => sum + getCardPoints(card), 0);
}

export function sortUnoHand(hand: readonly UnoCard[]): UnoCard[] {
  return [...hand].sort((a, b) => {
    const colorDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
    if (colorDiff !== 0) return colorDiff;
    return VALUE_SORT_ORDER[a.value] - VALUE_SORT_ORDER[b.value];
  });
}

export function getNextPlayerIndex(
  current: number,
  direction: 1 | -1,
  playerCount: number,
  steps = 1
): number {
  const offset = direction * steps;
  return (((current + offset) % playerCount) + playerCount) % playerCount;
}

export function drawCardsFromPile(
  drawPile: UnoCard[],
  discardPile: UnoCard[],
  count: number,
  rng: () => number = Math.random
): { drawn: UnoCard[]; drawPile: UnoCard[]; discardPile: UnoCard[] } {
  const nextDraw = [...drawPile];
  let nextDiscard = [...discardPile];
  const drawn: UnoCard[] = [];

  for (let i = 0; i < count; i += 1) {
    if (nextDraw.length === 0) {
      if (nextDiscard.length <= 1) break;
      const top = nextDiscard[nextDiscard.length - 1];
      const recycled = shuffleCards(nextDiscard.slice(0, -1), rng);
      nextDraw.push(...recycled);
      nextDiscard = [top];
    }
    const card = nextDraw.pop();
    if (!card) break;
    drawn.push(card);
  }

  return { drawn, drawPile: nextDraw, discardPile: nextDiscard };
}

export function getTopDiscard(state: Pick<UnoGameState, 'discardPile'>): UnoCard {
  return state.discardPile[state.discardPile.length - 1];
}

export function canPlayCard(card: UnoCard, state: UnoGameState): boolean {
  if (state.phase !== 'playing') return false;

  if (state.drawnPlayableCardId) {
    return card.id === state.drawnPlayableCardId;
  }

  if (state.pendingDraw > 0) {
    if (!state.rules.stacking) return false;
    if (state.pendingDrawKind === 'draw2') return card.value === 'draw2';
    if (state.pendingDrawKind === 'wild4') return card.value === 'wild4';
    return false;
  }

  const top = getTopDiscard(state);
  if (!top) return true;
  if (card.color === 'wild') return true;
  if (card.color === state.activeColor) return true;
  return card.value === top.value;
}

export function getPlayableCards(state: UnoGameState, playerIndex = state.currentPlayerIndex): UnoCard[] {
  const player = state.players[playerIndex];
  if (!player) return [];
  return player.hand.filter((c) => canPlayCard(c, state));
}

function describeCard(card: UnoCard): string {
  const valueLabel =
    card.value === 'draw2'
      ? '+2'
      : card.value === 'wild4'
        ? 'Wild +4'
        : card.value === 'wild'
          ? 'Wild'
          : card.value === 'skip'
            ? 'Skip'
            : card.value === 'reverse'
              ? 'Reverse'
              : card.value;
  if (card.color === 'wild') return valueLabel;
  return `${COLOR_LABELS[card.color]} ${valueLabel}`;
}

function pickMostAbundantColor(hand: readonly UnoCard[], rng: () => number): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of hand) {
    if (c.color !== 'wild') counts[c.color] += 1;
  }
  let max = -1;
  let best: UnoColor[] = [];
  for (const color of UNO_COLORS) {
    if (counts[color] > max) {
      max = counts[color];
      best = [color];
    } else if (counts[color] === max) {
      best.push(color);
    }
  }
  return best[Math.floor(rng() * best.length)] ?? 'red';
}

function dealRound(
  basePlayers: UnoPlayer[],
  mode: UnoMode,
  rules: UnoRulesConfig,
  roundNumber: number,
  startingPlayerIndex: number,
  rng: () => number
): UnoGameState {
  let deck = createUnoDeck(rng);
  const players: UnoPlayer[] = basePlayers.map((p) => ({
    ...p,
    hand: [],
    saidUno: false,
  }));

  for (let round = 0; round < 7; round += 1) {
    for (let i = 0; i < players.length; i += 1) {
      const card = deck.pop();
      if (card) players[i].hand.push(card);
    }
  }

  for (const p of players) {
    if (!p.isBot) {
      p.hand = sortUnoHand(p.hand);
    }
  }

  // Flip opening discard card; reshuffle if Wild +4 (official rule)
  let topCard = deck.pop()!;
  while (topCard.value === 'wild4') {
    deck.unshift(topCard);
    deck = shuffleCards(deck, rng);
    topCard = deck.pop()!;
  }

  const discardPile: UnoCard[] = [topCard];
  let drawPile = deck;
  let direction: 1 | -1 = 1;
  let currentPlayerIndex = startingPlayerIndex % players.length;
  let activeColor: UnoColor =
    topCard.color === 'wild'
      ? UNO_COLORS[Math.floor(rng() * UNO_COLORS.length)]
      : topCard.color;
  let pendingDraw = 0;
  let pendingDrawKind: 'draw2' | 'wild4' | null = null;
  let statusMessage = `${players[currentPlayerIndex].name} starts · Top: ${describeCard(topCard)}`;
  let lastActionTone: UnoGameState['lastActionTone'] = 'neutral';

  if (topCard.value === 'wild') {
    statusMessage = `Opening Wild! Color set to ${COLOR_LABELS[activeColor]} · ${players[currentPlayerIndex].name}'s turn`;
    lastActionTone = 'action';
  } else if (topCard.value === 'skip') {
    const skipped = players[currentPlayerIndex].name;
    currentPlayerIndex = getNextPlayerIndex(currentPlayerIndex, direction, players.length, 1);
    statusMessage = `Opening Skip! ${skipped} skipped · ${players[currentPlayerIndex].name}'s turn`;
    lastActionTone = 'action';
  } else if (topCard.value === 'reverse') {
    direction = -1;
    if (players.length === 2) {
      const skipped = players[currentPlayerIndex].name;
      currentPlayerIndex = getNextPlayerIndex(currentPlayerIndex, direction, players.length, 1);
      statusMessage = `Opening Reverse! ${skipped} skipped · ${players[currentPlayerIndex].name}'s turn`;
    } else {
      statusMessage = `Opening Reverse! Direction reversed · ${players[currentPlayerIndex].name}'s turn`;
    }
    lastActionTone = 'action';
  } else if (topCard.value === 'draw2') {
    const victim = players[currentPlayerIndex];
    const drawRes = drawCardsFromPile(drawPile, discardPile, 2, rng);
    victim.hand.push(...drawRes.drawn);
    drawPile = drawRes.drawPile;
    currentPlayerIndex = getNextPlayerIndex(currentPlayerIndex, direction, players.length, 1);
    statusMessage = `Opening +2! ${victim.name} draws 2 · ${players[currentPlayerIndex].name}'s turn`;
    lastActionTone = 'penalty';
    pendingDraw = 0;
    pendingDrawKind = null;
  }

  return {
    mode,
    rules,
    players,
    drawPile,
    discardPile,
    activeColor,
    currentPlayerIndex,
    direction,
    pendingDraw,
    pendingDrawKind,
    drawnPlayableCardId: null,
    unoVulnerablePlayerIndex: null,
    wild4Challenge: null,
    phase: mode === 'pass_and_play' ? 'handoff' : 'playing',
    roundNumber,
    winnerIndex: null,
    lastRoundPoints: 0,
    statusMessage,
    lastActionTone,
    moveSeq: 0,
  };
}

export function createInitialMatch(options: {
  mode: UnoMode;
  playerCount: 2 | 3 | 4;
  rules: UnoRulesConfig;
  playerNames?: string[];
  rng?: () => number;
}): UnoGameState {
  const { mode, playerCount, rules, playerNames, rng = Math.random } = options;
  const players: UnoPlayer[] = [];

  for (let i = 0; i < playerCount; i += 1) {
    if (mode === 'bots') {
      if (i === 0) {
        players.push({
          id: 'p-0',
          name: playerNames?.[0]?.trim() || 'You',
          avatar: 'P1',
          isBot: false,
          hand: [],
          saidUno: false,
          score: 0,
          roundsWon: 0,
        });
      } else {
        const bot = BOT_PROFILES[(i - 1) % BOT_PROFILES.length];
        players.push({
          id: `p-${i}`,
          name: bot.name,
          avatar: bot.avatar,
          isBot: true,
          hand: [],
          saidUno: false,
          score: 0,
          roundsWon: 0,
        });
      }
    } else {
      const avatars = ['P1', 'P2', 'P3', 'P4'];
      players.push({
        id: `p-${i}`,
        name: playerNames?.[i]?.trim() || `Player ${i + 1}`,
        avatar: avatars[i % avatars.length],
        isBot: false,
        hand: [],
        saidUno: false,
        score: 0,
        roundsWon: 0,
      });
    }
  }

  return dealRound(players, mode, rules, 1, 0, rng);
}

export function startNextRound(prev: UnoGameState, rng: () => number = Math.random): UnoGameState {
  const starter =
    prev.winnerIndex !== null
      ? prev.winnerIndex
      : (prev.roundNumber) % prev.players.length;
  return dealRound(prev.players, prev.mode, prev.rules, prev.roundNumber + 1, starter, rng);
}

export function revealHandoff(state: UnoGameState): UnoGameState {
  if (state.phase !== 'handoff') return state;
  return { ...state, phase: 'playing' };
}

function finalizeTurnPhase(mode: UnoMode, prevPlayer: number, nextPlayer: number): UnoPhase {
  if (mode === 'pass_and_play' && prevPlayer !== nextPlayer) return 'handoff';
  return 'playing';
}

export function playCard(
  state: UnoGameState,
  playerIndex: number,
  cardId: string,
  chosenColor?: UnoColor,
  rng: () => number = Math.random
): UnoGameState {
  if (state.phase !== 'playing') return state;
  if (playerIndex !== state.currentPlayerIndex) return state;

  const player = state.players[playerIndex];
  const cardIdx = player.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) return state;

  const card = player.hand[cardIdx];
  if (!canPlayCard(card, state)) return state;

  const prevActiveColor = state.activeColor;
  const hadMatchingColorBefore = player.hand.some(
    (c) => c.id !== card.id && c.color === prevActiveColor
  );

  const players = state.players.map((p, idx) =>
    idx === playerIndex ? { ...p, hand: p.hand.filter((c) => c.id !== cardId) } : { ...p, hand: [...p.hand] }
  );
  const actor = players[playerIndex];

  let drawPile = [...state.drawPile];
  const discardPile = [...state.discardPile, card];
  let direction: 1 | -1 = state.direction;
  let activeColor: UnoColor =
    card.color === 'wild'
      ? chosenColor ?? pickMostAbundantColor(actor.hand, rng)
      : card.color;
  let pendingDraw = state.pendingDraw;
  let pendingDrawKind = state.pendingDrawKind;
  let wild4Challenge: Wild4ChallengeInfo | null = null;
  let unoVulnerablePlayerIndex: number | null = null;
  let nextPlayerIndex = getNextPlayerIndex(playerIndex, direction, players.length, 1);
  let statusMessage = `${actor.name} played ${describeCard(card)}`;
  let lastActionTone: UnoGameState['lastActionTone'] = 'neutral';

  // Round win!
  if (actor.hand.length === 0) {
    const roundPoints = players.reduce(
      (sum, p, idx) => (idx === playerIndex ? sum : sum + calculateHandPoints(p.hand)),
      0
    );
    actor.score += roundPoints;
    actor.roundsWon += 1;
    actor.saidUno = false;

    return {
      ...state,
      players,
      drawPile,
      discardPile,
      activeColor,
      direction,
      pendingDraw: 0,
      pendingDrawKind: null,
      drawnPlayableCardId: null,
      unoVulnerablePlayerIndex: null,
      wild4Challenge: null,
      phase: 'round_over',
      winnerIndex: playerIndex,
      lastRoundPoints: roundPoints,
      statusMessage: `${actor.name} wins Round ${state.roundNumber} (+${roundPoints} pts)!`,
      lastActionTone: 'win',
      moveSeq: state.moveSeq + 1,
    };
  }

  // UNO check when hitting 1 card
  let unoSuffix = '';
  if (actor.hand.length === 1) {
    if (actor.saidUno) {
      unoSuffix = ' · UNO!';
      lastActionTone = 'uno';
    } else if (actor.isBot && rng() < 0.78) {
      actor.saidUno = true;
      unoSuffix = ' · shouts UNO!';
      lastActionTone = 'uno';
    } else {
      unoVulnerablePlayerIndex = playerIndex;
      unoSuffix = ' · forgot UNO!';
    }
  } else {
    actor.saidUno = false;
  }

  // Apply card effects
  if (card.value === 'skip') {
    const skipped = players[nextPlayerIndex].name;
    nextPlayerIndex = getNextPlayerIndex(playerIndex, direction, players.length, 2);
    statusMessage = `${actor.name} skipped ${skipped}!${unoSuffix}`;
    if (lastActionTone === 'neutral') lastActionTone = 'action';
  } else if (card.value === 'reverse') {
    if (players.length === 2) {
      nextPlayerIndex = playerIndex;
      statusMessage = `${actor.name} reversed — goes again!${unoSuffix}`;
    } else {
      direction = direction === 1 ? -1 : 1;
      nextPlayerIndex = getNextPlayerIndex(playerIndex, direction, players.length, 1);
      statusMessage = `${actor.name} reversed the turn order!${unoSuffix}`;
    }
    if (lastActionTone === 'neutral') lastActionTone = 'action';
  } else if (card.value === 'draw2') {
    if (state.rules.stacking) {
      pendingDraw = state.pendingDraw + 2;
      pendingDrawKind = 'draw2';
      statusMessage = `${actor.name} played +2! Stack is now +${pendingDraw} for ${players[nextPlayerIndex].name}${unoSuffix}`;
      if (lastActionTone === 'neutral') lastActionTone = 'penalty';
    } else {
      const victim = players[nextPlayerIndex];
      const drawRes = drawCardsFromPile(drawPile, discardPile, 2, rng);
      victim.hand.push(...drawRes.drawn);
      victim.saidUno = false;
      drawPile = drawRes.drawPile;
      nextPlayerIndex = getNextPlayerIndex(playerIndex, direction, players.length, 2);
      statusMessage = `${actor.name} hit ${victim.name} with +2!${unoSuffix}`;
      if (lastActionTone === 'neutral') lastActionTone = 'penalty';
    }
  } else if (card.value === 'wild') {
    statusMessage = `${actor.name} picked ${COLOR_LABELS[activeColor]}!${unoSuffix}`;
    if (lastActionTone === 'neutral') lastActionTone = 'action';
  } else if (card.value === 'wild4') {
    if (state.rules.stacking || state.rules.allowChallengeWild4) {
      const prevPending = state.pendingDraw;
      pendingDraw = prevPending + 4;
      pendingDrawKind = 'wild4';
      if (prevPending === 0 && state.rules.allowChallengeWild4) {
        wild4Challenge = {
          offenderIndex: playerIndex,
          targetIndex: nextPlayerIndex,
          previousColor: prevActiveColor,
          hadMatchingColor: hadMatchingColorBefore,
        };
      }
      statusMessage = `${actor.name} dropped Wild +4 (${COLOR_LABELS[activeColor]})! +${pendingDraw} awaits ${players[nextPlayerIndex].name}${unoSuffix}`;
      if (lastActionTone === 'neutral') lastActionTone = 'penalty';
    } else {
      const victim = players[nextPlayerIndex];
      const drawRes = drawCardsFromPile(drawPile, discardPile, 4, rng);
      victim.hand.push(...drawRes.drawn);
      victim.saidUno = false;
      drawPile = drawRes.drawPile;
      nextPlayerIndex = getNextPlayerIndex(playerIndex, direction, players.length, 2);
      statusMessage = `${actor.name} hit ${victim.name} with Wild +4 (${COLOR_LABELS[activeColor]})!${unoSuffix}`;
      if (lastActionTone === 'neutral') lastActionTone = 'penalty';
    }
  } else {
    statusMessage = `${actor.name} played ${describeCard(card)}${unoSuffix}`;
  }

  return {
    ...state,
    players,
    drawPile,
    discardPile,
    activeColor,
    currentPlayerIndex: nextPlayerIndex,
    direction,
    pendingDraw,
    pendingDrawKind,
    drawnPlayableCardId: null,
    unoVulnerablePlayerIndex,
    wild4Challenge,
    phase: finalizeTurnPhase(state.mode, playerIndex, nextPlayerIndex),
    statusMessage,
    lastActionTone,
    moveSeq: state.moveSeq + 1,
  };
}

export function drawFromDeck(
  state: UnoGameState,
  playerIndex: number,
  rng: () => number = Math.random
): UnoGameState {
  if (state.phase !== 'playing') return state;
  if (playerIndex !== state.currentPlayerIndex) return state;

  const players = state.players.map((p) => ({ ...p, hand: [...p.hand] }));
  const actor = players[playerIndex];
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];

  // Accepting stacked / pending draw penalty
  if (state.pendingDraw > 0) {
    const count = state.pendingDraw;
    const drawRes = drawCardsFromPile(drawPile, discardPile, count, rng);
    actor.hand.push(...drawRes.drawn);
    actor.saidUno = false;
    drawPile = drawRes.drawPile;
    discardPile = drawRes.discardPile;

    const nextPlayerIndex = getNextPlayerIndex(playerIndex, state.direction, players.length, 1);
    return {
      ...state,
      players,
      drawPile,
      discardPile,
      pendingDraw: 0,
      pendingDrawKind: null,
      wild4Challenge: null,
      drawnPlayableCardId: null,
      unoVulnerablePlayerIndex:
        state.unoVulnerablePlayerIndex === playerIndex ? null : state.unoVulnerablePlayerIndex,
      currentPlayerIndex: nextPlayerIndex,
      phase: finalizeTurnPhase(state.mode, playerIndex, nextPlayerIndex),
      statusMessage: `${actor.name} drew ${drawRes.drawn.length} penalty cards!`,
      lastActionTone: 'penalty',
      moveSeq: state.moveSeq + 1,
    };
  }

  // Normal draw (Draw-1 or Draw-Until-Playable)
  const tempState: UnoGameState = {
    ...state,
    drawnPlayableCardId: null,
    pendingDraw: 0,
    pendingDrawKind: null,
  };
  const maxDraws = state.rules.drawUntilPlayable ? 12 : 1;
  let playableDrawn: UnoCard | null = null;
  let totalDrawn = 0;

  for (let i = 0; i < maxDraws; i += 1) {
    const drawRes = drawCardsFromPile(drawPile, discardPile, 1, rng);
    drawPile = drawRes.drawPile;
    discardPile = drawRes.discardPile;
    const card = drawRes.drawn[0];
    if (!card) break;
    actor.hand.push(card);
    totalDrawn += 1;
    if (canPlayCard(card, tempState)) {
      playableDrawn = card;
      break;
    }
  }

  actor.saidUno = false;

  if (playableDrawn) {
    return {
      ...state,
      players,
      drawPile,
      discardPile,
      drawnPlayableCardId: playableDrawn.id,
      unoVulnerablePlayerIndex:
        state.unoVulnerablePlayerIndex === playerIndex ? null : state.unoVulnerablePlayerIndex,
      statusMessage: `${actor.name} drew ${totalDrawn > 1 ? `${totalDrawn} cards and found` : ''} a playable card!`,
      lastActionTone: 'action',
      moveSeq: state.moveSeq + 1,
    };
  }

  const nextPlayerIndex = getNextPlayerIndex(playerIndex, state.direction, players.length, 1);
  return {
    ...state,
    players,
    drawPile,
    discardPile,
    drawnPlayableCardId: null,
    unoVulnerablePlayerIndex:
      state.unoVulnerablePlayerIndex === playerIndex ? null : state.unoVulnerablePlayerIndex,
    currentPlayerIndex: nextPlayerIndex,
    phase: finalizeTurnPhase(state.mode, playerIndex, nextPlayerIndex),
    statusMessage: `${actor.name} drew ${totalDrawn} ${totalDrawn === 1 ? 'card' : 'cards'} & passed`,
    lastActionTone: 'neutral',
    moveSeq: state.moveSeq + 1,
  };
}

export function passAfterDraw(state: UnoGameState, playerIndex: number): UnoGameState {
  if (state.phase !== 'playing') return state;
  if (playerIndex !== state.currentPlayerIndex) return state;
  if (!state.drawnPlayableCardId) return state;

  const actor = state.players[playerIndex];
  const nextPlayerIndex = getNextPlayerIndex(playerIndex, state.direction, state.players.length, 1);

  return {
    ...state,
    drawnPlayableCardId: null,
    currentPlayerIndex: nextPlayerIndex,
    phase: finalizeTurnPhase(state.mode, playerIndex, nextPlayerIndex),
    statusMessage: `${actor.name} kept the drawn card & passed`,
    lastActionTone: 'neutral',
    moveSeq: state.moveSeq + 1,
  };
}

export function resolveWild4Challenge(
  state: UnoGameState,
  challenge: boolean,
  rng: () => number = Math.random
): UnoGameState {
  if (state.phase !== 'playing') return state;
  const info = state.wild4Challenge;
  if (!info) return state;

  const players = state.players.map((p) => ({ ...p, hand: [...p.hand] }));
  let drawPile = [...state.drawPile];
  let discardPile = [...state.discardPile];
  const offender = players[info.offenderIndex];
  const target = players[info.targetIndex];

  if (!challenge) {
    const drawRes = drawCardsFromPile(drawPile, discardPile, state.pendingDraw, rng);
    target.hand.push(...drawRes.drawn);
    target.saidUno = false;
    drawPile = drawRes.drawPile;
    discardPile = drawRes.discardPile;
    const nextPlayerIndex = getNextPlayerIndex(info.targetIndex, state.direction, players.length, 1);

    return {
      ...state,
      players,
      drawPile,
      discardPile,
      pendingDraw: 0,
      pendingDrawKind: null,
      wild4Challenge: null,
      currentPlayerIndex: nextPlayerIndex,
      phase: finalizeTurnPhase(state.mode, info.targetIndex, nextPlayerIndex),
      statusMessage: `${target.name} took +${drawRes.drawn.length} cards`,
      lastActionTone: 'penalty',
      moveSeq: state.moveSeq + 1,
    };
  }

  if (info.hadMatchingColor) {
    // Bluff caught! Offender draws 4, target keeps their turn.
    const drawRes = drawCardsFromPile(drawPile, discardPile, 4, rng);
    offender.hand.push(...drawRes.drawn);
    offender.saidUno = false;
    drawPile = drawRes.drawPile;
    discardPile = drawRes.discardPile;

    return {
      ...state,
      players,
      drawPile,
      discardPile,
      pendingDraw: 0,
      pendingDrawKind: null,
      wild4Challenge: null,
      unoVulnerablePlayerIndex:
        state.unoVulnerablePlayerIndex === info.offenderIndex ? null : state.unoVulnerablePlayerIndex,
      currentPlayerIndex: info.targetIndex,
      phase: 'playing',
      statusMessage: `Bluff caught! ${offender.name} had ${COLOR_LABELS[info.previousColor]} & draws 4!`,
      lastActionTone: 'uno',
      moveSeq: state.moveSeq + 1,
    };
  }

  // Innocent Wild +4! Challenger draws 6 and loses their turn.
  const drawRes = drawCardsFromPile(drawPile, discardPile, 6, rng);
  target.hand.push(...drawRes.drawn);
  target.saidUno = false;
  drawPile = drawRes.drawPile;
  discardPile = drawRes.discardPile;
  const nextPlayerIndex = getNextPlayerIndex(info.targetIndex, state.direction, players.length, 1);

  return {
    ...state,
    players,
    drawPile,
    discardPile,
    pendingDraw: 0,
    pendingDrawKind: null,
    wild4Challenge: null,
    currentPlayerIndex: nextPlayerIndex,
    phase: finalizeTurnPhase(state.mode, info.targetIndex, nextPlayerIndex),
    statusMessage: `Challenge failed! ${offender.name} played fairly — ${target.name} draws 6!`,
    lastActionTone: 'penalty',
    moveSeq: state.moveSeq + 1,
  };
}

export function shoutUno(state: UnoGameState, playerIndex: number): UnoGameState {
  const player = state.players[playerIndex];
  if (!player || state.phase === 'round_over') return state;
  if (player.hand.length > 2) return state;

  const players = state.players.map((p, idx) =>
    idx === playerIndex ? { ...p, saidUno: true } : p
  );

  return {
    ...state,
    players,
    unoVulnerablePlayerIndex:
      state.unoVulnerablePlayerIndex === playerIndex ? null : state.unoVulnerablePlayerIndex,
    statusMessage: `${player.name} shouted UNO!`,
    lastActionTone: 'uno',
    moveSeq: state.moveSeq + 1,
  };
}

export function catchUno(
  state: UnoGameState,
  catcherIndex: number,
  rng: () => number = Math.random
): UnoGameState {
  const victimIdx = state.unoVulnerablePlayerIndex;
  if (victimIdx === null || victimIdx === catcherIndex || state.phase === 'round_over') {
    return state;
  }

  const players = state.players.map((p) => ({ ...p, hand: [...p.hand] }));
  const victim = players[victimIdx];
  const catcher = players[catcherIndex];
  if (!victim || !catcher) return state;

  const drawRes = drawCardsFromPile(state.drawPile, state.discardPile, 2, rng);
  victim.hand.push(...drawRes.drawn);
  victim.saidUno = false;

  return {
    ...state,
    players,
    drawPile: drawRes.drawPile,
    discardPile: drawRes.discardPile,
    unoVulnerablePlayerIndex: null,
    statusMessage: `${catcher.name} caught ${victim.name}! +2 penalty cards!`,
    lastActionTone: 'penalty',
    moveSeq: state.moveSeq + 1,
  };
}

export function sortPlayerHandInState(state: UnoGameState, playerIndex: number): UnoGameState {
  const players = state.players.map((p, idx) =>
    idx === playerIndex ? { ...p, hand: sortUnoHand(p.hand) } : p
  );
  return { ...state, players };
}

export type BotAction =
  | { type: 'play'; cardId: string; chosenColor?: UnoColor }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'challenge'; challenge: boolean };

export function chooseBotAction(state: UnoGameState, rng: () => number = Math.random): BotAction {
  const botIdx = state.currentPlayerIndex;
  const bot = state.players[botIdx];
  const playable = getPlayableCards(state, botIdx);

  // If facing a Wild +4 challenge
  if (state.wild4Challenge && state.wild4Challenge.targetIndex === botIdx) {
    // Stack if possible
    const stackCard = playable.find((c) => c.value === 'wild4');
    if (stackCard && state.rules.stacking) {
      return {
        type: 'play',
        cardId: stackCard.id,
        chosenColor: pickMostAbundantColor(bot.hand.filter((c) => c.id !== stackCard.id), rng),
      };
    }
    const shouldChallenge = rng() < 0.34;
    return { type: 'challenge', challenge: shouldChallenge };
  }

  // If bot just drew a playable card, play it immediately
  if (state.drawnPlayableCardId) {
    const drawnCard = bot.hand.find((c) => c.id === state.drawnPlayableCardId);
    if (drawnCard && canPlayCard(drawnCard, state)) {
      return {
        type: 'play',
        cardId: drawnCard.id,
        chosenColor:
          drawnCard.color === 'wild'
            ? pickMostAbundantColor(bot.hand.filter((c) => c.id !== drawnCard.id), rng)
            : undefined,
      };
    }
    return { type: 'pass' };
  }

  if (playable.length === 0) {
    return { type: 'draw' };
  }

  const nextIdx = getNextPlayerIndex(botIdx, state.direction, state.players.length, 1);
  const nextThreat = state.players[nextIdx]?.hand.length <= 2;

  const colorCounts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of bot.hand) {
    if (c.color !== 'wild') colorCounts[c.color] += 1;
  }

  const scored = playable.map((card) => {
    let score = 0;
    if (card.color !== 'wild') {
      score += 30 + colorCounts[card.color] * 5;
      if (card.value === 'draw2') score += nextThreat ? 45 : 18;
      if (card.value === 'skip') score += nextThreat ? 40 : 14;
      if (card.value === 'reverse') score += nextThreat ? 35 : 12;
      score += getCardPoints(card) * 0.4;
    } else if (card.value === 'wild') {
      score += 12;
    } else {
      // Save Wild +4 unless threatened or only option
      score += nextThreat ? 55 : playable.length === 1 ? 20 : 4;
    }
    return { card, score: score + rng() * 3 };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0].card;

  return {
    type: 'play',
    cardId: best.id,
    chosenColor:
      best.color === 'wild'
        ? pickMostAbundantColor(bot.hand.filter((c) => c.id !== best.id), rng)
        : undefined,
  };
}
