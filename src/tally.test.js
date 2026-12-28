import { describe, expect, it } from 'vitest'
import { EMPTY_TALLY, addEntry, entryForHand, formatPoints, loadTally, removeEntry, saveTally, setBet, total, undoLast } from './tally.js'

const memoryStorage = () => {
    const data = {}
    return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v } }
}

describe('points counter', () => {
    it('adds up wins and losses', () => {
        let t = addEntry(EMPTY_TALLY, 3, 'Won', null, 1)
        t = addEntry(t, -2, 'Lost', null, 2)
        t = addEntry(t, 5, 'Won', null, 3)
        expect(total(t)).toBe(6)
        expect(total(undoLast(t))).toBe(1)
        expect(total(removeEntry(t, t.entries[0].id))).toBe(3)
    })

    it('ignores a zero or broken amount, except a tie', () => {
        expect(addEntry(EMPTY_TALLY, 0)).toBe(EMPTY_TALLY)
        expect(addEntry(EMPTY_TALLY, 0, 'Tie · Ngau 5').entries).toHaveLength(1)
        expect(addEntry(EMPTY_TALLY, NaN)).toBe(EMPTY_TALLY)
    })

    it('remembers which hand an entry came from', () => {
        const t = addEntry(EMPTY_TALLY, 4, 'Won', '2H 3H AH', 1)
        expect(entryForHand(t, '2H 3H AH').amount).toBe(4)
        expect(entryForHand(t, 'KS QS JS')).toBeUndefined()
        expect(entryForHand(t, null)).toBeUndefined()
    })

    it('only takes a positive bet', () => {
        expect(setBet(EMPTY_TALLY, 5).bet).toBe(5)
        expect(setBet(EMPTY_TALLY, 0.5).bet).toBe(0.5)
        expect(setBet(EMPTY_TALLY, 0).bet).toBe(1)
        expect(setBet(EMPTY_TALLY, 'abc').bet).toBe(1)
    })

    it('formats with a sign', () => {
        expect(formatPoints(12)).toBe('+12')
        expect(formatPoints(-3)).toBe('−3')
        expect(formatPoints(0)).toBe('0')
        expect(formatPoints(0.1 + 0.2)).toBe('+0.3')
    })

    it('saves and loads, and survives junk', () => {
        const storage = memoryStorage()
        saveTally(setBet(addEntry(EMPTY_TALLY, 7, 'Won', null, 1), 2), storage)
        const loaded = loadTally(storage)
        expect(total(loaded)).toBe(7)
        expect(loaded.bet).toBe(2)
        storage.setItem('ngau.tally.v1', '{not json')
        expect(loadTally(storage)).toEqual(EMPTY_TALLY)
    })
})
