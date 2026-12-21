/**
 * Whether the value is an object with exactly these fields: no field missing, none added. The resources check every
 * answer this way, so a changed API is a `ResponseFormatError` at once, not `undefined` somewhere later.
 */
export function hasExactly(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
    return value !== null
        && typeof value === 'object'
        && !Array.isArray(value)
        && Object.keys(value).length === fields.length
        && fields.every((field) => Object.hasOwn(value, field));
}

/**
 * Whether the value is a string that is not empty, for the arguments the API needs.
 */
export function isFilled(value: unknown): value is string {
    return typeof value === 'string' && value !== '';
}
