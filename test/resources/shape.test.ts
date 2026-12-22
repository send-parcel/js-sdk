import { describe, expect, it } from 'vitest';
import { hasExactly, isFilled } from '../../src/resources/shape.js';

describe('hasExactly', () => {
    it.each([
        ['the same fields in another order', { b: 2, a: 1 }, true],
        ['a field missing', { a: 1 }, false],
        ['a field added', { a: 1, b: 2, c: 3 }, false],
        ['an inherited field in place of an own one', Object.assign(Object.create({ b: 2 }), { a: 1, c: 3 }), false],
        ['null', null, false],
        ['a string', 'ab', false],
    ])('takes %s as %s', (name, value, expected) => {
        expect(hasExactly(value, ['a', 'b'])).toBe(expected);
    });

    it('does not take a list for an object, even one whose indexes are the fields', () => {
        expect(hasExactly(['x', 'y'], ['0', '1'])).toBe(false);
    });
});

describe('isFilled', () => {
    it.each([
        ['a string', 'dpd', true],
        ['a space', ' ', true],
        ['an empty string', '', false],
        ['a number', 7, false],
        ['undefined', undefined, false],
    ])('takes %s as %s', (name, value, expected) => {
        expect(isFilled(value)).toBe(expected);
    });
});
