/* Which squares are known, one bit each, so it takes little room on its way to a phone. */

export function pack(squares: Uint8Array): string {
	const bytes = new Uint8Array(Math.ceil(squares.length / 8));
	squares.forEach((on, i) => {
		if (on) bytes[i >> 3]! |= 1 << (i & 7);
	});
	return btoa(String.fromCharCode(...bytes));
}

export function unpack(text: string, count: number): Uint8Array {
	const bytes = atob(text);
	return Uint8Array.from({ length: count }, (_, i) => (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1);
}
