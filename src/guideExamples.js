/**
 * The example hands the guide draws. Kept apart from the page so ngau.test.js can check
 * every one scores the way the guide says it does - a wrong example teaches the wrong game.
 * `expect` is the result under the default rules.
 */
export const EXAMPLES = {
    basic: {
        cards: ['QS', '8H', '2D', '9C', '5S'],
        base: ['QS', '8H', '2D'], baseSum: '10 + 8 + 2 = 20',
        points: ['9C', '5S'], pointSum: '9 + 5 = 14 → 4',
        expect: 'Ngau 4',
    },
    ngauNgau: {
        cards: ['10S', 'JH', 'KD', '4C', '6S'],
        base: ['10S', 'JH', 'KD'], baseSum: '10 + 10 + 10 = 30',
        points: ['4C', '6S'], pointSum: '4 + 6 = 10 → 0',
        expect: 'Ngau Ngau 牛牛',
    },
    noNgau: {
        cards: ['AS', '2H', '4D', '8C', '9S'],
        expect: 'No Ngau 冇牛',
    },
    swap: {
        cards: ['3S', '4H', 'QD', '5C', '9S'],
        base: ['3S', '4H', 'QD'], baseSum: '3 counts as 6: 6 + 4 + 10 = 20',
        points: ['5C', '9S'], pointSum: '5 + 9 = 14 → 4',
        expect: 'Ngau 4',
    },
    fiveDukes: { cards: ['JS', 'QH', 'KD', 'JC', 'QS'], expect: 'fiveDukes' },
    spadeAcePicture: { cards: ['2H', '8H', '10D', 'AS', 'KC'], expect: 'spadeAcePicture' },
    bouBou: { cards: ['2H', '8H', '10D', '4S', '4C'], expect: 'bouBou' },
    joker: { cards: ['KS', 'QH', '10D', '7C', 'JK1'] },
}

// The value row at the top of the guide.
export const VALUE_CARDS = ['AS', '2H', '5C', '9D', '10S', 'JH', 'QC', 'KD']
