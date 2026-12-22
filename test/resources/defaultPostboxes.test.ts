import { describe, expect, it } from 'vitest';
import { ResponseFormatError } from '../../src/errors/ResponseFormatError.js';
import type { Transport } from '../../src/http/transport.js';
import { type DefaultPostbox, defaultPostboxes } from '../../src/resources/defaultPostboxes.js';
import { LOCKER } from '../support/lockers.js';

const SET: DefaultPostbox = { courier: 'dpd', postbox: LOCKER };
const NONE: DefaultPostbox = { courier: 'dpd', postbox: null };

function resourceAnswering(body: unknown) {
    const requests: unknown[][] = [];
    const transport: Transport = {
        async request(...args) {
            requests.push(args);

            return body;
        },
    };

    return { defaults: defaultPostboxes(transport), requests };
}

const BAD_DEFAULTS: Array<[string, unknown]> = [
    ['null', null],
    ['a default without the locker', { courier: 'dpd' }],
    ['a default with an unknown field', { ...SET, place: 'address_book' }],
    ['a courier that is not a string', { ...SET, courier: null }],
    ['a locker that is not a locker', { ...SET, postbox: { id: 'LT90001' } }],
    ['a locker that is a string', { ...SET, postbox: 'LT90001' }],
];

describe('defaultPostboxes.list', () => {
    it('gets the default of every courier of the place, set or not, in the order of the API', async () => {
        const list = [SET, { courier: 'omniva', postbox: null }];
        const { defaults, requests } = resourceAnswering(list);

        expect(await defaults.list('address_book')).toStrictEqual(list);
        expect(requests).toStrictEqual([['GET', '/api/v2/me/default-postboxes?place=address_book']]);
    });

    it('asks for the defaults of Online stores by their own place', async () => {
        const list = [{ courier: 'dpd', postbox: null }];
        const { defaults, requests } = resourceAnswering(list);

        expect(await defaults.list('marketplace')).toStrictEqual(list);
        expect(requests).toStrictEqual([['GET', '/api/v2/me/default-postboxes?place=marketplace']]);
    });

    it.each([
        ['a single default', SET],
        ...BAD_DEFAULTS.map(([name, body]): [string, unknown] => [`a list with ${name}`, [body]]),
    ])('fails with a ResponseFormatError on %s', async (name, body) => {
        await expect(resourceAnswering(body).defaults.list('address_book')).rejects.toStrictEqual(
            new ResponseFormatError('GET /api/v2/me/default-postboxes answered something other than a list of default parcel lockers.')
        );
    });

    it.each([['no place', undefined], ['an empty place', '']])('refuses %s and sends nothing', async (name, place) => {
        const { defaults, requests } = resourceAnswering([]);

        await expect(defaults.list(place as never)).rejects.toStrictEqual(new TypeError('defaultPostboxes.list() needs a place.'));
        expect(requests).toStrictEqual([]);
    });

    it('is frozen', () => {
        expect(Object.isFrozen(resourceAnswering([]).defaults)).toBe(true);
    });
});

describe('defaultPostboxes.set', () => {
    it('puts the whole choice in the body and gives the default as the API lists it', async () => {
        const { defaults, requests } = resourceAnswering(SET);

        expect(await defaults.set('address_book', 'dpd', { country: 'LT', postboxId: 'LT90001' })).toStrictEqual(SET);
        expect(requests).toStrictEqual([[
            'PUT',
            '/api/v2/me/default-postboxes',
            { place: 'address_book', courier: 'dpd', country: 'LT', postboxId: 'LT90001' },
        ]]);
    });

    it.each(BAD_DEFAULTS)('fails with a ResponseFormatError on %s', async (name, body) => {
        await expect(resourceAnswering(body).defaults.set('address_book', 'dpd', { country: 'LT', postboxId: 'LT90001' }))
            .rejects.toStrictEqual(new ResponseFormatError('PUT /api/v2/me/default-postboxes answered something other than a default parcel locker.'));
    });

    it.each([
        ['no place', [undefined, 'dpd', { country: 'LT', postboxId: 'LT90001' }]],
        ['no courier', ['address_book', '', { country: 'LT', postboxId: 'LT90001' }]],
        ['no input', ['address_book', 'dpd', undefined]],
        ['no country', ['address_book', 'dpd', { postboxId: 'LT90001' }]],
        ['an empty locker', ['address_book', 'dpd', { country: 'LT', postboxId: '' }]],
    ])('refuses %s and sends nothing', async (name, args) => {
        const { defaults, requests } = resourceAnswering(SET);

        await expect(defaults.set(...(args as [never, never, never]))).rejects.toStrictEqual(
            new TypeError('defaultPostboxes.set() needs a place, a courier, a country and a postboxId.')
        );
        expect(requests).toStrictEqual([]);
    });
});

describe('defaultPostboxes.remove', () => {
    it('removes the default of the courier by the query and gives the courier without a locker', async () => {
        const { defaults, requests } = resourceAnswering(NONE);

        expect(await defaults.remove('address_book', 'dpd')).toStrictEqual(NONE);
        expect(requests).toStrictEqual([['DELETE', '/api/v2/me/default-postboxes?place=address_book&courier=dpd']]);
    });

    it.each(BAD_DEFAULTS)('fails with a ResponseFormatError on %s', async (name, body) => {
        await expect(resourceAnswering(body).defaults.remove('address_book', 'dpd')).rejects.toStrictEqual(
            new ResponseFormatError('DELETE /api/v2/me/default-postboxes answered something other than a default parcel locker.')
        );
    });

    it.each([['no place', [undefined, 'dpd']], ['no courier', ['address_book', '']]])('refuses %s and sends nothing', async (name, args) => {
        const { defaults, requests } = resourceAnswering(NONE);

        await expect(defaults.remove(...(args as [never, never]))).rejects.toStrictEqual(
            new TypeError('defaultPostboxes.remove() needs a place and a courier.')
        );
        expect(requests).toStrictEqual([]);
    });
});
