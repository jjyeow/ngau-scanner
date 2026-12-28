import { describe, expect, it } from 'vitest'
import { normalizeCardName } from './cards.js'
import { EXAMPLES } from './guideExamples.js'
import { allSplits, compareHands, evaluateHand } from './ngau.js'
import { DEFAULT_RULES, PAY_PRESETS, payoutGroups, decodeRules, describePays, encodeRules, loadRules, mergeRules, saveRules } from './rules.js'

const noSwap = { ...DEFAULT_RULES, swapThreeAndSix: false }
const withSpecial = (key, changes) => ({
    ...DEFAULT_RULES,
    specials: { ...DEFAULT_RULES.specials, [key]: { ...DEFAULT_RULES.specials[key], ...changes } },
})

function memoryStorage() {
    const map = new Map()
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k) }
}

describe('evaluateHand', () => {
    it('finds Ngau and scores the last digit of the other two', () => {
        const hand = evaluateHand(['KS', 'QH', '10D', '7C', '5S'])
        expect(hand.name).toBe('Ngau 2')
        expect(hand.points).toBe(2)
        expect(hand.multiplier).toBe(1)
        expect(hand.base.sort()).toEqual(['10D', 'KS', 'QH'])
    })

    it('calls a last digit of 0 Ngau Ngau, paying 3x', () => {
        const hand = evaluateHand(['2S', '8H', 'KD', '4C', '6S'])
        expect(hand.points).toBe(10)
        expect(hand.name).toBe('Ngau Ngau 牛牛')
        expect(hand.multiplier).toBe(3)
    })

    it('reports No Ngau when no three cards make a multiple of 10', () => {
        const hand = evaluateHand(['AS', '2H', '3D', '4C', '9S'])
        expect(hand.points).toBe(0)
        expect(hand.name).toBe('No Ngau 冇牛')
    })

    it('picks the split that gives the most points', () => {
        // 2+8+10 base leaves 9+K = 9; other splits score less.
        const hand = evaluateHand(['2S', '8H', 'KD', '9C', 'JS'])
        expect(hand.points).toBe(9)
        expect(hand.multiplier).toBe(2)
    })

    it('lets a 3 count as 6 to make Ngau', () => {
        // 2+2+3(as 6) = 10. Without the swap no three of these make 10/20/30.
        const cards = ['AS', 'AH', '2C', '2D', '3S']
        expect(evaluateHand(cards, noSwap).points).toBe(0)
        expect(evaluateHand(cards).points).toBeGreaterThan(0)
    })

    it('lets a 6 count as 3 in the point cards', () => {
        // base 2+8+K; point cards 6 + 5: as 6 -> 1, as 3 -> 8. Best is Ngau 8.
        expect(evaluateHand(['2S', '8H', 'KD', '6C', '5S']).points).toBe(8)
    })

    it('scores Five Dukes for five picture cards', () => {
        const hand = evaluateHand(['JS', 'QH', 'KD', 'JC', 'QS'])
        expect(hand.special).toBe('fiveDukes')
        expect(hand.multiplier).toBe(5)
    })

    it('scores Ace of Spades with a picture card as a special', () => {
        const hand = evaluateHand(['2H', '8H', '10D', 'AS', 'KC'])
        expect(hand.special).toBe('spadeAcePicture')
    })

    it('needs the other three to make Ngau for a special', () => {
        expect(evaluateHand(['2H', '7H', '4D', 'AS', 'KC'], noSwap).special).toBeNull()
    })

    it('scores Bou Bou when the top two are the same number', () => {
        const hand = evaluateHand(['2H', '8H', '10D', '4S', '4C'])
        expect(hand.special).toBe('bouBou')
        expect(hand.name).toBe('Bou Bou')
        expect(hand.multiplier).toBe(3)
    })

    it('pays Bou Bou at whatever the table sets', () => {
        const hand = evaluateHand(['2H', '8H', '10D', '4S', '4C'], withSpecial('bouBou', { multiplier: 2 }))
        expect(hand.multiplier).toBe(2)
    })

    it('treats Bou Bou as a normal hand when the table does not play it', () => {
        // 4 + 4 = 8, so it falls back to Ngau 8.
        const hand = evaluateHand(['2H', '8H', '10D', '4S', '4C'], withSpecial('bouBou', { enabled: false }))
        expect(hand.special).toBeNull()
        expect(hand.name).toBe('Ngau 8')
        expect(hand.multiplier).toBe(2)
    })

    it('uses the table payouts for normal hands', () => {
        // "1-8 x1, 9 and Ngau Ngau x2"
        const rules = { ...DEFAULT_RULES, pointPays: PAY_PRESETS[2].pays }
        expect(evaluateHand(['2S', '8H', 'KD', '4C', '6S'], rules).multiplier).toBe(2) // Ngau Ngau
        expect(evaluateHand(['2S', '8H', 'KD', '9C', 'JS'], rules).multiplier).toBe(2) // Ngau 9
        expect(evaluateHand(['2S', '8H', 'KD', '6C', '5S'], rules).multiplier).toBe(1) // Ngau 8
        expect(evaluateHand(['KS', 'QH', '10D', '7C', '5S'], rules).multiplier).toBe(1) // Ngau 2
    })

    it('rejects a hand that is not five different cards', () => {
        expect(() => evaluateHand(['AS', 'AS', '2H', '3D', '4C'])).toThrow()
        expect(() => evaluateHand(['AS', '2H'])).toThrow()
    })
})

describe('comparing', () => {
    it('ranks specials above Ngau Ngau above Ngau 9', () => {
        const pair = evaluateHand(['2H', '8H', '10D', '4S', '4C'])
        const ngauNgau = evaluateHand(['2S', '8C', 'KD', '4D', '6H'])
        const nine = evaluateHand(['2D', '8D', 'QD', '9C', 'JH'])
        expect(compareHands(pair, ngauNgau)).toBeGreaterThan(0)
        expect(compareHands(ngauNgau, nine)).toBeGreaterThan(0)
    })

    it('breaks a tie on the highest card, then suit', () => {
        const spadeKing = evaluateHand(['2S', '8C', 'KS', '9C', '10H'])
        const heartKing = evaluateHand(['2H', '8D', 'KH', '9D', '10C'])
        expect(spadeKing.points).toBe(heartKing.points)
        expect(compareHands(spadeKing, heartKing)).toBeGreaterThan(0)
    })
})

describe('normalizeCardName', () => {
    it('reads the common dataset spellings', () => {
        expect(normalizeCardName('AS')).toBe('AS')
        expect(normalizeCardName('10h')).toBe('10H')
        expect(normalizeCardName('Queen of Diamonds')).toBe('QD')
        expect(normalizeCardName('joker')).toBeNull()
    })
})

describe('saved rules', () => {
    it('gives someone new the defaults', () => {
        expect(loadRules(memoryStorage())).toEqual(DEFAULT_RULES)
    })

    it('keeps this device\'s changes', () => {
        const storage = memoryStorage()
        saveRules(withSpecial('bouBou', { enabled: false }), storage)
        expect(loadRules(storage).specials.bouBou.enabled).toBe(false)
    })

    it('fills in missing rules and ignores nonsense from storage', () => {
        const rules = mergeRules({ specials: { bouBou: { multiplier: 99 } }, pointPays: { 10: 4, 9: 'x' } })
        expect(rules.specials.bouBou).toEqual(DEFAULT_RULES.specials.bouBou)
        expect(rules.pointPays[10]).toBe(4)
        expect(rules.pointPays[9]).toBe(2)
        expect(rules.swapThreeAndSix).toBe(true)
    })

    it('carries over a save from the first version, which had three bands', () => {
        const rules = mergeRules({ pays: { ngauNgau: 2, ngau7to9: 1, ngau1to6: 1 } })
        expect(rules.pointPays[10]).toBe(2)
        expect(rules.pointPays[8]).toBe(1)
        expect(rules.pointPays[3]).toBe(1)
    })

    it('survives a corrupted save', () => {
        const storage = memoryStorage()
        storage.setItem('ngau.rules.v1', '{not json')
        expect(loadRules(storage)).toEqual(DEFAULT_RULES)
    })
})

describe('sharing rules by link', () => {
    it('round-trips a set of rules through the link code', () => {
        const rules = { ...withSpecial('bouBou', { enabled: false, multiplier: 2 }), pointPays: PAY_PRESETS[1].pays, swapThreeAndSix: false, jokersInPlay: true }
        expect(decodeRules(encodeRules(rules))).toEqual(rules)
    })

    it('keeps the default link short', () => {
        expect(encodeRules(DEFAULT_RULES)).toBe('2.1.1.5.1.5.1.3.1.1.1.1.1.1.2.2.2.3.0')
    })

    it('carries the joker rule, and still opens links from before jokers', () => {
        expect(decodeRules(encodeRules({ ...DEFAULT_RULES, jokersInPlay: true })).jokersInPlay).toBe(true)
        const old = decodeRules('1.1.1.5.1.5.0.3.1.1.1.1.1.1.1.1.1.2')
        expect(old.jokersInPlay).toBe(false)
        expect(old.specials.bouBou.enabled).toBe(false)
        expect(old.pointPays[10]).toBe(2)
    })

    it('refuses a broken or tampered link', () => {
        expect(decodeRules('')).toBeNull()
        expect(decodeRules('1.1.1.5')).toBeNull()
        expect(decodeRules('1.1.1.5.1.5.1.99.1.1.1.1.1.1.2.2.2.3')).toBeNull()
        expect(decodeRules('2.1.1.5.1.5.1.3.1.1.1.1.1.1.2.2.2.3')).toBeNull()
        expect(decodeRules('3.1.1.5.1.5.1.3.1.1.1.1.1.1.2.2.2.3.0')).toBeNull()
    })

    it('describes payouts the way a table says them', () => {
        expect(describePays(DEFAULT_RULES.pointPays)).toBe('Ngau 1-6 ×1, Ngau 7-9 ×2, Ngau Ngau ×3')
        expect(describePays(PAY_PRESETS[2].pays)).toBe('Ngau 1-8 ×1, Ngau 9 & Ngau Ngau ×2')
    })
})

describe('jokers (fully wild)', () => {
    const jokerRules = { ...DEFAULT_RULES, jokersInPlay: true }

    it('are only scored when the table plays them', () => {
        expect(() => evaluateHand(['KS', 'QH', '10D', '7C', 'JK1'])).toThrow()
    })

    it('makes the best normal hand it can', () => {
        // K Q 10 make Ngau; 7 + joker: the joker becomes a 3 for Ngau Ngau.
        const hand = evaluateHand(['KS', 'QH', '10D', '7C', 'JK1'], { ...withSpecial('bouBou', { enabled: false }), jokersInPlay: true })
        expect(hand.points).toBe(10)
        expect(hand.multiplier).toBe(3)
        expect(hand.pointCards).toContain('JK1')
    })

    it('prefers a special when one is in reach', () => {
        // 2 + 8 + 10 make Ngau; 4 + joker -> another 4 is Bou Bou, above Ngau Ngau.
        const hand = evaluateHand(['2H', '8H', '10D', '4S', 'JK1'], jokerRules)
        expect(hand.special).toBe('bouBou')
        expect(['4H', '4C', '4D']).toContain(hand.jokerAs.JK1)
    })

    it('can complete Five Dukes', () => {
        const hand = evaluateHand(['JS', 'QH', 'KD', 'JC', 'JK2'], jokerRules)
        expect(hand.special).toBe('fiveDukes')
    })

    it('never plays as a card already in the hand', () => {
        // The only Ace of Spades special would need a second A♠.
        const hand = evaluateHand(['AS', '5H', '5D', 'KC', 'JK1'], jokerRules)
        expect(hand.jokerAs.JK1).not.toBe('AS')
    })

    it('handles two jokers', () => {
        const hand = evaluateHand(['2H', '8H', '10D', 'JK1', 'JK2'], jokerRules)
        expect(hand.special).toBe('spadeAcePicture')
        expect(Object.values(hand.jokerAs)).toContain('AS')
    })

    it('reports no joker substitutions for a normal hand', () => {
        expect(evaluateHand(['KS', 'QH', '10D', '7C', '5S']).jokerAs).toEqual({})
    })
})

describe('the guide\'s example hands', () => {
    for (const [key, example] of Object.entries(EXAMPLES)) {
        if (!example.expect) continue
        it(`${key} scores as the guide says`, () => {
            const hand = evaluateHand(example.cards)
            expect(example.expect === hand.name || example.expect === hand.special).toBe(true)
        })
    }

    it('shows a valid split for each worked example', () => {
        for (const example of [EXAMPLES.basic, EXAMPLES.ngauNgau, EXAMPLES.swap]) {
            expect([...example.base, ...example.points].sort()).toEqual([...example.cards].sort())
        }
    })

    it('needs the swap for the swap example', () => {
        expect(evaluateHand(EXAMPLES.swap.cards, noSwap).points).toBe(0)
    })
})

describe('allSplits (the "other ways" sheet)', () => {
    it('lists all ten splits, best first, agreeing with evaluateHand', () => {
        const splits = allSplits(EXAMPLES.basic.cards)
        expect(splits).toHaveLength(10)
        expect(splits[0].name).toBe(evaluateHand(EXAMPLES.basic.cards).name)
        expect(splits[0].baseSum % 10).toBe(0)
    })

    it('marks every split of a No Ngau hand as not working', () => {
        expect(allSplits(EXAMPLES.noNgau.cards).every((split) => !split.makesNgau)).toBe(true)
    })

    it('shows when a 3 is counted as 6', () => {
        const best = allSplits(EXAMPLES.swap.cards)[0]
        expect(best.baseTerms.map((t) => t.value)).toEqual([6, 4, 10])
        expect(best.baseTerms[0].swapped).toBe(true)
    })

    it('counts a joker as the card it played as', () => {
        const rules = { ...DEFAULT_RULES, jokersInPlay: true }
        const result = evaluateHand(EXAMPLES.joker.cards, rules)
        expect(allSplits(EXAMPLES.joker.cards, rules, result.jokerAs)[0].name).toBe(result.name)
    })
})

describe('payoutGroups (choosing what a loss costs)', () => {
    it('groups every hand by what it pays, lowest first', () => {
        expect(payoutGroups(DEFAULT_RULES)).toEqual([
            { multiplier: 1, hands: ['No Ngau', 'Ngau 1-6'] },
            { multiplier: 2, hands: ['Ngau 7-9'] },
            { multiplier: 3, hands: ['Ngau Ngau', 'Bou Bou'] },
            { multiplier: 5, hands: ['Five Dukes 五公', 'Ace of Spades + Picture 大冬菇'] },
        ])
    })

    it('leaves out specials that are off', () => {
        const rules = { ...DEFAULT_RULES, specials: { ...DEFAULT_RULES.specials, bouBou: { enabled: false, multiplier: 3 } } }
        expect(payoutGroups(rules).find((g) => g.multiplier === 3).hands).toEqual(['Ngau Ngau'])
    })
})
