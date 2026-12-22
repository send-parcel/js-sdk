import { ResponseFormatError } from '../errors/ResponseFormatError.js';
import type { Transport } from '../http/transport.js';
import { isPostbox, type Postbox } from './postboxes.js';
import { hasExactly, isFilled } from './shape.js';

/**
 * Where the account uses its default lockers, each place with its own: `address_book` — My addresses, offered first
 * when an order is created on the website; `marketplace` — Online stores → Settings, used for orders from connected
 * marketplace stores.
 */
export type DefaultPostboxPlace = 'address_book' | 'marketplace';

/**
 * The default sender parcel locker of one courier; `postbox` is null when none is set, or when the locker left the
 * courier's list.
 */
export interface DefaultPostbox {
    courier: string;
    postbox: Postbox | null;
}

export interface DefaultPostboxInput {
    /** ISO 3166-1 alpha-2, in capitals: a country a parcel of the courier can start from */
    country: string;
    /** the `id` of the locker as `postboxes.list()` gives it */
    postboxId: string;
}

export interface DefaultPostboxes {
    /**
     * @returns one entry for each courier that takes default lockers (`dpd`, `omniva`, `venipak`, `unisend`), in the
     * order of the API
     */
    list(place: DefaultPostboxPlace): Promise<DefaultPostbox[]>;
    /**
     * sets the default locker of a courier, in place of the one before; a locker the courier does not have in the
     * country, or a country it does not send from, is an `ApiError` 422 with `violations`
     */
    set(place: DefaultPostboxPlace, courier: string, input: DefaultPostboxInput): Promise<DefaultPostbox>;
    /**
     * removes the default locker of a courier; one already without a default is not an error
     *
     * @returns the courier without a locker
     */
    remove(place: DefaultPostboxPlace, courier: string): Promise<DefaultPostbox>;
}

const PATH = '/api/v2/me/default-postboxes';

function isDefault(value: unknown): value is DefaultPostbox {
    return hasExactly(value, ['courier', 'postbox'])
        && typeof value['courier'] === 'string'
        && (value['postbox'] === null || isPostbox(value['postbox']));
}

/**
 * The default sender parcel lockers of the signed-in account, `/api/v2/me/default-postboxes`. They are the account's
 * settings: only a login token with the `settings` scope manages them, and an API key is an `ApiError` 403.
 */
export function defaultPostboxes(transport: Transport): DefaultPostboxes {
    return Object.freeze({
        async list(place: DefaultPostboxPlace) {
            if (!isFilled(place)) {
                throw new TypeError('defaultPostboxes.list() needs a place.');
            }

            const answer = await transport.request('GET', `${PATH}?${new URLSearchParams({ place })}`);
            if (!Array.isArray(answer) || !answer.every(isDefault)) {
                throw new ResponseFormatError(`GET ${PATH} answered something other than a list of default parcel lockers.`);
            }

            return answer;
        },

        async set(place: DefaultPostboxPlace, courier: string, input: DefaultPostboxInput) {
            const { country, postboxId }: Partial<DefaultPostboxInput> = input ?? {};
            if (!isFilled(place) || !isFilled(courier) || !isFilled(country) || !isFilled(postboxId)) {
                throw new TypeError('defaultPostboxes.set() needs a place, a courier, a country and a postboxId.');
            }

            const answer = await transport.request('PUT', PATH, { place, courier, country, postboxId });
            if (!isDefault(answer)) {
                throw new ResponseFormatError(`PUT ${PATH} answered something other than a default parcel locker.`);
            }

            return answer;
        },

        async remove(place: DefaultPostboxPlace, courier: string) {
            if (!isFilled(place) || !isFilled(courier)) {
                throw new TypeError('defaultPostboxes.remove() needs a place and a courier.');
            }

            const answer = await transport.request('DELETE', `${PATH}?${new URLSearchParams({ place, courier })}`);
            if (!isDefault(answer)) {
                throw new ResponseFormatError(`DELETE ${PATH} answered something other than a default parcel locker.`);
            }

            return answer;
        },
    });
}
