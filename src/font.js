// @ts-check
// Reads from a TTF or OTF file what is needed to set text: which letters it has and how wide each one is.
import { readFileSync } from "node:fs";

/** @typedef {{ file: string, family: string, has(letter: string): boolean, width(text: string, size: number): number }} Font */

/**
 * @param {string} file
 * @returns {Font}
 */
export function readFont(file) {
	const bytes = readFileSync(file);
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const kind = bytes.length > 12 ? view.getUint32(0) : 0;
	const COLLECTION = 0x74746366; // "ttcf"
	if (![0x00010000, 0x4f54544f, 0x74727565, COLLECTION].includes(kind)) throw new Error(`${file} is not a TTF or OTF font`);
	const start = kind === COLLECTION ? view.getUint32(12) : 0;
	/** @type {Record<string, number>} */
	const at = {};
	for (let i = 0; i < view.getUint16(start + 4); i++) {
		const entry = start + 12 + i * 16;
		at[bytes.toString("latin1", entry, entry + 4)] = view.getUint32(entry + 8);
	}
	for (const table of ["head", "hhea", "hmtx", "cmap", "name"]) if (!(table in at)) throw new Error(`${file} has no "${table}" table`);

	const unit = view.getUint16(at.head + 18);
	const wide = view.getUint16(at.hhea + 34);
	/** @param {number} glyph */
	const advance = (glyph) => view.getUint16(at.hmtx + Math.min(glyph, wide - 1) * 4) / unit;
	const glyphs = letters(view, at.cmap);
	return {
		file,
		family: familyName(bytes, view, at.name) ?? "Share card",
		has: (letter) => glyphs.has(letter.codePointAt(0) ?? 0),
		width: (text, size) => [...text].reduce((sum, letter) => sum + advance(glyphs.get(letter.codePointAt(0) ?? 0) ?? 0), 0) * size,
	};
}

/**
 * The table from letters to glyphs, in its two common forms (4: the first 65,536 letters, 12: all of them).
 * @param {DataView} view
 * @param {number} table
 */
function letters(view, table) {
	/** @type {Map<number, number>} */
	const found = new Map();
	const parts = Array.from({ length: view.getUint16(table + 2) }, (_, i) => table + view.getUint32(table + 4 + i * 8 + 4));
	for (const part of new Set(parts)) {
		const form = view.getUint16(part);
		if (form === 12) {
			for (let i = 0; i < view.getUint32(part + 12); i++) {
				const [first, last, glyph] = [0, 4, 8].map((step) => view.getUint32(part + 16 + i * 12 + step));
				for (let code = first; code <= last; code++) found.set(code, glyph + code - first);
			}
		} else if (form === 4) {
			const half = view.getUint16(part + 6); // two bytes for each group of letters
			for (let i = 0; i < half; i += 2) {
				const last = view.getUint16(part + 14 + i);
				const first = view.getUint16(part + 16 + half + i);
				const shift = view.getUint16(part + 16 + half * 2 + i);
				const place = part + 16 + half * 3 + i;
				const far = view.getUint16(place);
				for (let code = first; code <= last && code < 0xffff; code++) {
					const raw = far ? view.getUint16(place + far + (code - first) * 2) : code;
					const glyph = far && !raw ? 0 : (raw + shift) & 0xffff;
					if (glyph && !found.has(code)) found.set(code, glyph);
				}
			}
		}
	}
	return found;
}

/**
 * @param {Buffer} bytes
 * @param {DataView} view
 * @param {number} table
 */
function familyName(bytes, view, table) {
	const texts = table + view.getUint16(table + 4);
	/** @type {Record<number, string>} */
	const names = {};
	for (let i = 0; i < view.getUint16(table + 2); i++) {
		const [platform, , , id, length, offset] = Array.from({ length: 6 }, (_, k) => view.getUint16(table + 6 + i * 12 + k * 2));
		if ((id !== 1 && id !== 16) || platform !== 3) continue;
		names[id] ??= Buffer.from(bytes.subarray(texts + offset, texts + offset + length)).swap16().toString("utf16le");
	}
	return names[16] ?? names[1];
}
