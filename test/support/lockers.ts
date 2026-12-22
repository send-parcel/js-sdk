import type { Postbox } from '../../src/resources/postboxes.js';

/**
 * A parcel locker exactly as GET /api/v2/postboxes lists it, with a break on Monday.
 */
export const LOCKER: Postbox = {
    id: 'LT90001',
    courier: 'dpd',
    name: 'Akropolis',
    address: 'Ozo g. 25',
    postalCode: '07150',
    city: 'Vilnius',
    country: 'LT',
    countryName: 'Lithuania',
    openingHours: [
        { day: 'monday', open: '08:00', close: '12:00' },
        { day: 'monday', open: '13:00', close: '20:00' },
    ],
};
