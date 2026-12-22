import { describe, expect, it } from 'vitest';
import { ResponseFormatError } from '../../src/errors/ResponseFormatError.js';
import type { Transport } from '../../src/http/transport.js';
import { type PostboxPage, postboxes } from '../../src/resources/postboxes.js';
import { LOCKER } from '../support/lockers.js';

const PAGE: PostboxPage = { items: [LOCKER], page: 2, itemsPerPage: 1, totalItems: 3, totalPages: 3 };

function resourceAnswering(body: unknown) {
    const requests: unknown[][] = [];
    const transport: Transport = {
        async request(...args) {
            requests.push(args);

            return body;
        },
    };

    return { lockers: postboxes(transport), requests };
}

function without(value: object, field: string): Record<string, unknown> {
    const copy: Record<string, unknown> = { ...value };
    delete copy[field];

    return copy;
}

describe('postboxes.list', () => {
    it('gets one page of the lockers of a courier in a country', async () => {
        const { lockers, requests } = resourceAnswering(PAGE);

        expect(await lockers.list({ courier: 'dpd', country: 'LT' })).toStrictEqual(PAGE);
        expect(requests).toStrictEqual([['GET', '/api/v2/postboxes?courier%5B%5D=dpd&country%5B%5D=LT']]);
    });

    it('sends every filter it was given, encoded', async () => {
        const { lockers, requests } = resourceAnswering(PAGE);

        await lockers.list({ courier: 'dpd', country: 'LT', city: 'Šiauliai & Joniškis', page: 2, itemsPerPage: 1 });

        expect(requests).toStrictEqual([[
            'GET',
            '/api/v2/postboxes?courier%5B%5D=dpd&country%5B%5D=LT&city=%C5%A0iauliai+%26+Joni%C5%A1kis&page=2&itemsPerPage=1',
        ]]);
    });

    it('sends an empty city as given: the API decides what it means', async () => {
        const { lockers, requests } = resourceAnswering(PAGE);

        await lockers.list({ courier: 'dpd', country: 'LT', city: '' });

        expect(requests).toStrictEqual([['GET', '/api/v2/postboxes?courier%5B%5D=dpd&country%5B%5D=LT&city=']]);
    });

    it('gets a page after the last, without lockers', async () => {
        const empty: PostboxPage = { items: [], page: 9, itemsPerPage: 20, totalItems: 3, totalPages: 1 };

        expect(await resourceAnswering(empty).lockers.list({ courier: 'dpd', country: 'LT', page: 9 })).toStrictEqual(empty);
    });

    it('gets lockers without opening hours', async () => {
        const page = { ...PAGE, items: [{ ...LOCKER, openingHours: [] }] };

        expect(await resourceAnswering(page).lockers.list({ courier: 'dpd', country: 'LT' })).toStrictEqual(page);
    });

    it.each([
        ['a bare list of lockers', [LOCKER]],
        ['null', null],
        ['a page without a field', without(PAGE, 'totalPages')],
        ['a page with an unknown field', { ...PAGE, next: null }],
        ['items that are not a list', { ...PAGE, items: { 0: LOCKER } }],
        ['a page number that is not an integer', { ...PAGE, page: '2' }],
        ['a total that is not an integer', { ...PAGE, totalItems: 3.5 }],
        ['a locker without a field', { ...PAGE, items: [without(LOCKER, 'countryName')] }],
        ['a locker with an unknown field', { ...PAGE, items: [{ ...LOCKER, distance: 1 }] }],
        ['a locker id that is a number', { ...PAGE, items: [{ ...LOCKER, id: 90001 }] }],
        ['a postal code that is null', { ...PAGE, items: [{ ...LOCKER, postalCode: null }] }],
        ['opening hours that are null', { ...PAGE, items: [{ ...LOCKER, openingHours: null }] }],
        ['opening hours without a field', { ...PAGE, items: [{ ...LOCKER, openingHours: [{ day: 'monday', open: '08:00' }] }] }],
        ['opening hours with a time that is not a string', {
            ...PAGE,
            items: [{ ...LOCKER, openingHours: [{ day: 'monday', open: '08:00', close: 2000 }] }],
        }],
    ])('fails with a ResponseFormatError on %s', async (name, body) => {
        await expect(resourceAnswering(body).lockers.list({ courier: 'dpd', country: 'LT' })).rejects.toStrictEqual(
            new ResponseFormatError('GET /api/v2/postboxes answered something other than a page of parcel lockers.')
        );
    });

    it.each([
        ['no filters', undefined, 'postboxes.list() needs a courier and a country.'],
        ['no courier', { country: 'LT' }, 'postboxes.list() needs a courier and a country.'],
        ['an empty country', { courier: 'dpd', country: '' }, 'postboxes.list() needs a courier and a country.'],
        ['a list of couriers', { courier: ['dpd'], country: 'LT' }, 'postboxes.list() needs a courier and a country.'],
        ['a city that is not a string', { courier: 'dpd', country: 'LT', city: null }, 'postboxes.list() takes the city as a string.'],
        ['page zero', { courier: 'dpd', country: 'LT', page: 0 }, 'postboxes.list() takes the page and itemsPerPage as positive integers.'],
        ['a page that is a string', { courier: 'dpd', country: 'LT', page: '2' }, 'postboxes.list() takes the page and itemsPerPage as positive integers.'],
        ['a fraction of items', { courier: 'dpd', country: 'LT', itemsPerPage: 2.5 }, 'postboxes.list() takes the page and itemsPerPage as positive integers.'],
    ])('refuses %s and sends nothing', async (name, filters, message) => {
        const { lockers, requests } = resourceAnswering(PAGE);

        await expect(lockers.list(filters as never)).rejects.toStrictEqual(new TypeError(message));
        expect(requests).toStrictEqual([]);
    });

    it('is frozen', () => {
        expect(Object.isFrozen(resourceAnswering(PAGE).lockers)).toBe(true);
    });
});

describe('postboxes.cities', () => {
    it('gets the cities of a courier in a country in the order of the API', async () => {
        const cities = [{ name: 'Kaunas' }, { name: 'Šiauliai' }];
        const { lockers, requests } = resourceAnswering(cities);

        expect(await lockers.cities({ courier: 'venipak', country: 'LT' })).toStrictEqual(cities);
        expect(requests).toStrictEqual([['GET', '/api/v2/postboxes/cities?courier=venipak&country=LT']]);
    });

    it('sends the search it was given', async () => {
        const { lockers, requests } = resourceAnswering([]);

        expect(await lockers.cities({ courier: 'venipak', country: 'LT', search: 'Šia' })).toStrictEqual([]);
        expect(requests).toStrictEqual([['GET', '/api/v2/postboxes/cities?courier=venipak&country=LT&search=%C5%A0ia']]);
    });

    it.each([
        ['a page', { items: [], page: 1, itemsPerPage: 20, totalItems: 0, totalPages: 0 }],
        ['a list of names', ['Kaunas']],
        ['a city without a name', [{}]],
        ['a city with an unknown field', [{ name: 'Kaunas', country: 'LT' }]],
        ['a name that is not a string', [{ name: null }]],
    ])('fails with a ResponseFormatError on %s', async (name, body) => {
        await expect(resourceAnswering(body).lockers.cities({ courier: 'venipak', country: 'LT' })).rejects.toStrictEqual(
            new ResponseFormatError('GET /api/v2/postboxes/cities answered something other than a list of cities.')
        );
    });

    it.each([
        ['no filters', undefined, 'postboxes.cities() needs a courier and a country.'],
        ['no country', { courier: 'venipak' }, 'postboxes.cities() needs a courier and a country.'],
        ['an empty courier', { courier: '', country: 'LT' }, 'postboxes.cities() needs a courier and a country.'],
        ['a search that is not a string', { courier: 'venipak', country: 'LT', search: null }, 'postboxes.cities() takes the search as a string.'],
    ])('refuses %s and sends nothing', async (name, filters, message) => {
        const { lockers, requests } = resourceAnswering([]);

        await expect(lockers.cities(filters as never)).rejects.toStrictEqual(new TypeError(message));
        expect(requests).toStrictEqual([]);
    });
});
