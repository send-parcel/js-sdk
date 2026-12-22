import { ResponseFormatError } from '../errors/ResponseFormatError.js';
import type { Transport } from '../http/transport.js';
import { hasExactly, isFilled } from './shape.js';

/**
 * The hours of one day a parcel locker is open; a day with a break has two entries.
 */
export interface PostboxOpeningHours {
    /** `monday` … `sunday` */
    day: string;
    /** `HH:MM` */
    open: string;
    /** `HH:MM` */
    close: string;
}

/**
 * A parcel locker as the API lists it.
 */
export interface Postbox {
    /** the courier's own code of the locker */
    id: string;
    /** `dpd`, `omniva`, `venipak`, `unisend`, … */
    courier: string;
    name: string;
    address: string;
    postalCode: string;
    city: string;
    /** ISO 3166-1 alpha-2 */
    country: string;
    /** in the language of the request */
    countryName: string;
    /** empty when the courier does not publish them */
    openingHours: PostboxOpeningHours[];
}

/**
 * One page of parcel lockers; a page after the last has no items.
 */
export interface PostboxPage {
    items: Postbox[];
    page: number;
    itemsPerPage: number;
    /** how many lockers match the filters on all pages */
    totalItems: number;
    /** the number of the last page, 0 when nothing matches */
    totalPages: number;
}

/**
 * A city with parcel lockers of a courier.
 */
export interface PostboxCity {
    name: string;
}

export interface PostboxFilters {
    courier: string;
    /** ISO 3166-1 alpha-2, in any case */
    country: string;
    /** only the lockers of this city; spellings that differ only in case or accents are the same city */
    city?: string;
    /** from 1, the first page by default */
    page?: number;
    /** 20 by default, at most 100; more is an `ApiError` 400 */
    itemsPerPage?: number;
}

export interface PostboxCityFilters {
    courier: string;
    /** ISO 3166-1 alpha-2, in any case */
    country: string;
    /** only the cities whose name contains it */
    search?: string;
}

export interface Postboxes {
    /**
     * one page of the lockers of a courier in a country, in the order of the website: addresses that start with a
     * number first, by that number (`2` before `10`), then by address in the alphabet of the country, then by name;
     * a filter the API refuses is an `ApiError` 422 with `violations`
     */
    list(filters: PostboxFilters): Promise<PostboxPage>;
    /**
     * the cities with lockers of a courier in a country, in the alphabet of the country, at most 500
     */
    cities(filters: PostboxCityFilters): Promise<PostboxCity[]>;
}

const POSTBOX = ['id', 'courier', 'name', 'address', 'postalCode', 'city', 'country', 'countryName', 'openingHours'];
const STRINGS = ['id', 'courier', 'name', 'address', 'postalCode', 'city', 'country', 'countryName'];
const HOURS = ['day', 'open', 'close'];
const PAGE = ['items', 'page', 'itemsPerPage', 'totalItems', 'totalPages'];

function isOpeningHours(value: unknown): value is PostboxOpeningHours {
    return hasExactly(value, HOURS) && HOURS.every((field) => typeof value[field] === 'string');
}

/**
 * Whether the value is a parcel locker exactly as the API lists it.
 */
export function isPostbox(value: unknown): value is Postbox {
    return hasExactly(value, POSTBOX)
        && STRINGS.every((field) => typeof value[field] === 'string')
        && Array.isArray(value['openingHours'])
        && value['openingHours'].every(isOpeningHours);
}

function isPage(value: unknown): value is PostboxPage {
    return hasExactly(value, PAGE)
        && Array.isArray(value['items'])
        && value['items'].every(isPostbox)
        && PAGE.slice(1).every((field) => Number.isInteger(value[field]));
}

function isCity(value: unknown): value is PostboxCity {
    return hasExactly(value, ['name']) && typeof value['name'] === 'string';
}

function isPageNumber(value: unknown): boolean {
    return value === undefined || (Number.isInteger(value) && (value as number) > 0);
}

function isOptionalString(value: unknown): boolean {
    return value === undefined || typeof value === 'string';
}

/**
 * The parcel lockers of the couriers, `/api/v2/postboxes`: a login token or an API key with the `postboxes` scope.
 */
export function postboxes(transport: Transport): Postboxes {
    return Object.freeze({
        async list(filters: PostboxFilters) {
            const { courier, country, city, page, itemsPerPage }: Partial<PostboxFilters> = filters ?? {};
            if (!isFilled(courier) || !isFilled(country)) {
                throw new TypeError('postboxes.list() needs a courier and a country.');
            }
            if (!isOptionalString(city)) {
                throw new TypeError('postboxes.list() takes the city as a string.');
            }
            if (!isPageNumber(page) || !isPageNumber(itemsPerPage)) {
                throw new TypeError('postboxes.list() takes the page and itemsPerPage as positive integers.');
            }
            const query = new URLSearchParams({ 'courier[]': courier, 'country[]': country });
            for (const [name, value] of Object.entries({ city, page, itemsPerPage })) {
                if (value !== undefined) {
                    query.set(name, String(value));
                }
            }

            const answer = await transport.request('GET', `/api/v2/postboxes?${query}`);
            if (!isPage(answer)) {
                throw new ResponseFormatError('GET /api/v2/postboxes answered something other than a page of parcel lockers.');
            }

            return answer;
        },

        async cities(filters: PostboxCityFilters) {
            const { courier, country, search }: Partial<PostboxCityFilters> = filters ?? {};
            if (!isFilled(courier) || !isFilled(country)) {
                throw new TypeError('postboxes.cities() needs a courier and a country.');
            }
            if (!isOptionalString(search)) {
                throw new TypeError('postboxes.cities() takes the search as a string.');
            }
            const query = new URLSearchParams({ courier, country, ...(search === undefined ? {} : { search }) });

            const answer = await transport.request('GET', `/api/v2/postboxes/cities?${query}`);
            if (!Array.isArray(answer) || !answer.every(isCity)) {
                throw new ResponseFormatError('GET /api/v2/postboxes/cities answered something other than a list of cities.');
            }

            return answer;
        },
    });
}
