import { describe, it, expect } from 'vitest';
import {
  createUnoDeck,
  createInitialMatch,
  canPlayCard,
  playCard,
  drawFromDeck,
  resolveWild4Challenge,
  shoutUno,
  catchUno,
  calculateHandPoints,
  chooseBotAction,
  UNO_COLORS,
  type UnoCard,
  type UnoGameState,
  type UnoRulesConfig,
} from '../apps/customer/src/components/games/unoEngine';

const DEFAULT_RULES: UnoRulesConfig = {
  stacking: true,
  allowChallengeWild4: true,
  drawUntilPlayable: false,
};

function makeCard(id: string, color: UnoCard['color'], value: UnoCard['value']): UnoCard {
  return { id, color, value };
}

function makeTestState(overrides: Partial<UnoGameState> = {}): UnoGameState {
  const base = createInitialMatch({
    mode: 'bots',
    playerCount: 3,
    rules: DEFAULT_RULES,
    rng: () => 0.1,
  });
  return {
    ...base,
    players: [
      { id: 'p-0', name: 'P1', avatar: '😎', isBot: false, hand: [], saidUno: false, score: 0, roundsWon: 0 },
      { id: 'p-1', name: 'P2', avatar: '👨‍🍳', isBot: true, hand: [], saidUno: false, score: 0, roundsWon: 0 },
      { id: 'p-2', name: 'P3', avatar: '👩‍🍳', isBot: true, hand: [], saidUno: false, score: 0, roundsWon: 0 },
    ],
    discardPile: [makeCard('top', 'red', '5')],
    activeColor: 'red',
    currentPlayerIndex: 0,
    direction: 1,
    pendingDraw: 0,
    pendingDrawKind: null,
    drawnPlayableCardId: null,
    unoVulnerablePlayerIndex: null,
    wild4Challenge: null,
    phase: 'playing',
    ...overrides,
  };
}

describe('UNO Engine', () => {
  it('creates an exact official 108-card deck', () => {
    const deck = createUnoDeck();
    expect(deck).toHaveLength(108);

    for (const color of UNO_COLORS) {
      const colorCards = deck.filter((c) => c.color === color);
      expect(colorCards).toHaveLength(25);
      expect(colorCards.filter((c) => c.value === '0')).toHaveLength(1);
      for (const n of ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const) {
        expect(colorCards.filter((c) => c.value === n)).toHaveLength(2);
      }
      expect(colorCards.filter((c) => c.value === 'skip')).toHaveLength(2);
      expect(colorCards.filter((c) => c.value === 'reverse')).toHaveLength(2);
      expect(colorCards.filter((c) => c.value === 'draw2')).toHaveLength(2);
    }

    expect(deck.filter((c) => c.value === 'wild')).toHaveLength(4);
    expect(deck.filter((c) => c.value === 'wild4')).toHaveLength(4);
  });

  it('enforces legal plays for color, value, wild, and stacking rules', () => {
    const state = makeTestState();
    expect(canPlayCard(makeCard('1', 'red', '9'), state)).toBe(true);
    expect(canPlayCard(makeCard('2', 'blue', '5'), state)).toBe(true);
    expect(canPlayCard(makeCard('3', 'wild', 'wild'), state)).toBe(true);
    expect(canPlayCard(makeCard('4', 'wild', 'wild4'), state)).toBe(true);
    expect(canPlayCard(makeCard('5', 'green', '8'), state)).toBe(false);

    const stackedState = makeTestState({
      pendingDraw: 2,
      pendingDrawKind: 'draw2',
      discardPile: [makeCard('d2', 'blue', 'draw2')],
      activeColor: 'blue',
    });
    expect(canPlayCard(makeCard('s1', 'green', 'draw2'), stackedState)).toBe(true);
    expect(canPlayCard(makeCard('s2', 'blue', '9'), stackedState)).toBe(false);
    expect(canPlayCard(makeCard('s3', 'wild', 'wild4'), stackedState)).toBe(false);
  });

  it('treats Reverse as Skip in 2-player games and flips direction in 3-player games', () => {
    const twoP = makeTestState({
      players: [
        {
          id: 'p-0',
          name: 'P1',
          avatar: '😎',
          isBot: false,
          hand: [makeCard('rev', 'red', 'reverse'), makeCard('k', 'red', '2')],
          saidUno: false,
          score: 0,
          roundsWon: 0,
        },
        {
          id: 'p-1',
          name: 'P2',
          avatar: '👨‍🍳',
          isBot: true,
          hand: [makeCard('x', 'blue', '4')],
          saidUno: false,
          score: 0,
          roundsWon: 0,
        },
      ],
    });
    const after2PRev = playCard(twoP, 0, 'rev');
    expect(after2PRev.currentPlayerIndex).toBe(0);

    const threeP = makeTestState();
    threeP.players[0].hand = [makeCard('rev', 'red', 'reverse'), makeCard('k', 'red', '2')];
    const after3PRev = playCard(threeP, 0, 'rev');
    expect(after3PRev.direction).toBe(-1);
    expect(after3PRev.currentPlayerIndex).toBe(2);
  });

  it('stacks +2 cards and applies full accumulated draw when accepted', () => {
    const state = makeTestState();
    state.players[0].hand = [makeCard('a', 'red', 'draw2'), makeCard('k1', 'yellow', '3')];
    state.players[1].hand = [makeCard('b', 'green', 'draw2'), makeCard('k2', 'blue', '4')];
    state.players[2].hand = [makeCard('c', 'blue', '7')];

    const s1 = playCard(state, 0, 'a');
    expect(s1.pendingDraw).toBe(2);
    expect(s1.currentPlayerIndex).toBe(1);

    const s2 = playCard(s1, 1, 'b');
    expect(s2.pendingDraw).toBe(4);
    expect(s2.currentPlayerIndex).toBe(2);

    const s3 = drawFromDeck(s2, 2);
    expect(s3.players[2].hand).toHaveLength(5); // 1 initial + 4 penalty
    expect(s3.pendingDraw).toBe(0);
    expect(s3.currentPlayerIndex).toBe(0);
  });

  it('resolves Wild +4 bluff challenge accurately (caught vs innocent)', () => {
    // Bluff: P1 has another red card (activeColor = red)
    const bluffState = makeTestState();
    bluffState.players[0].hand = [makeCard('w4', 'wild', 'wild4'), makeCard('r2', 'red', '2')];
    bluffState.players[1].hand = [makeCard('b1', 'blue', '1'), makeCard('b2', 'green', '2')];

    const afterBluffPlay = playCard(bluffState, 0, 'w4', 'blue');
    expect(afterBluffPlay.wild4Challenge?.hadMatchingColor).toBe(true);

    const caught = resolveWild4Challenge(afterBluffPlay, true);
    expect(caught.players[0].hand).toHaveLength(5); // 1 remaining + 4 penalty
    expect(caught.players[1].hand).toHaveLength(2);
    expect(caught.currentPlayerIndex).toBe(1); // target keeps turn

    // Innocent: P1 has NO red cards
    const fairState = makeTestState();
    fairState.players[0].hand = [makeCard('w4', 'wild', 'wild4'), makeCard('g2', 'green', '2')];
    fairState.players[1].hand = [makeCard('b1', 'blue', '1'), makeCard('b2', 'green', '2')];

    const afterFairPlay = playCard(fairState, 0, 'w4', 'green');
    expect(afterFairPlay.wild4Challenge?.hadMatchingColor).toBe(false);

    const failed = resolveWild4Challenge(afterFairPlay, true);
    expect(failed.players[1].hand).toHaveLength(8); // 2 + 6 penalty
    expect(failed.currentPlayerIndex).toBe(2); // challenger loses turn
  });

  it('auto-reshuffles discard pile when draw pile runs empty', () => {
    const state = makeTestState({
      drawPile: [makeCard('last-draw', 'yellow', '1')],
      discardPile: [
        makeCard('old-1', 'blue', '2'),
        makeCard('old-2', 'green', '3'),
        makeCard('old-3', 'red', '4'),
        makeCard('top', 'red', '5'),
      ],
      pendingDraw: 3,
      pendingDrawKind: 'draw2',
    });
    state.players[0].hand = [];
    const next = drawFromDeck(state, 0);
    expect(next.players[0].hand).toHaveLength(3);
    expect(next.discardPile).toHaveLength(1);
    expect(next.discardPile[0].id).toBe('top');
  });

  it('handles UNO shout and Catch +2 penalty when forgotten', () => {
    const state = makeTestState();
    state.players[0].hand = [makeCard('c1', 'red', '8'), makeCard('c2', 'blue', '9')];
    state.players[1].hand = [makeCard('b1', 'red', '1'), makeCard('b2', 'red', '2')];

    // Forgotten UNO
    const forgot = playCard(state, 0, 'c1');
    expect(forgot.unoVulnerablePlayerIndex).toBe(0);

    const caught = catchUno(forgot, 1);
    expect(caught.players[0].hand).toHaveLength(3); // 1 + 2 penalty
    expect(caught.unoVulnerablePlayerIndex).toBeNull();

    // Shouted UNO beforehand
    const shouted = shoutUno(state, 0);
    const safe = playCard(shouted, 0, 'c1');
    expect(safe.unoVulnerablePlayerIndex).toBeNull();
  });

  it('calculates official round points and declares round winner', () => {
    const state = makeTestState();
    state.players[0].hand = [makeCard('win', 'red', '9')];
    state.players[1].hand = [makeCard('a', 'blue', '7'), makeCard('b', 'green', 'skip')]; // 27
    state.players[2].hand = [makeCard('c', 'wild', 'wild4')]; // 50

    expect(calculateHandPoints(state.players[1].hand)).toBe(27);
    expect(calculateHandPoints(state.players[2].hand)).toBe(50);

    const afterWin = playCard(state, 0, 'win');
    expect(afterWin.phase).toBe('round_over');
    expect(afterWin.winnerIndex).toBe(0);
    expect(afterWin.lastRoundPoints).toBe(77);
    expect(afterWin.players[0].score).toBe(77);
    expect(afterWin.players[0].roundsWon).toBe(1);
  });

  it('bot AI always returns a valid action across seeded matches', () => {
    let state = createInitialMatch({
      mode: 'bots',
      playerCount: 4,
      rules: DEFAULT_RULES,
      rng: () => 0.42,
    });
    // Force bot turn loop test
    state = { ...state, currentPlayerIndex: 1 };
    for (let step = 0; step < 30 && state.phase === 'playing'; step += 1) {
      const action = chooseBotAction(state, () => 0.25);
      if (action.type === 'play') {
        const prevSeq = state.moveSeq;
        state = playCard(state, state.currentPlayerIndex, action.cardId, action.chosenColor, () => 0.25);
        expect(state.moveSeq).toBe(prevSeq + 1);
      } else if (action.type === 'draw') {
        const prevSeq = state.moveSeq;
        state = drawFromDeck(state, state.currentPlayerIndex, () => 0.25);
        expect(state.moveSeq).toBe(prevSeq + 1);
      } else if (action.type === 'pass') {
        const prevSeq = state.moveSeq;
        state = drawFromDeck(state, state.currentPlayerIndex, () => 0.25);
        expect(state.moveSeq).toBe(prevSeq + 1);
      } else if (action.type === 'challenge') {
        const prevSeq = state.moveSeq;
        state = resolveWild4Challenge(state, action.challenge, () => 0.25);
        expect(state.moveSeq).toBe(prevSeq + 1);
      }
    }
  });
});
