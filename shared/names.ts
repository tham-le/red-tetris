const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,19}$/u

export const NAME_PATTERN = String.raw`[\p{L}\p{N}][\p{L}\p{N} _.\-]{0,19}`

export const isName = (value: string): boolean => NAME.test(value)
