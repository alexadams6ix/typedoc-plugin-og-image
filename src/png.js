// @ts-check
// Writes a PNG with a palette. A card is flat and has about a hundred colours, so this loses nothing and takes less than half the space.
import { promisify } from "node:util";
import { crc32, deflate } from "node:zlib";

const pack = promisify(/** @type {(data: Buffer, options: import("node:zlib").ZlibOptions, done: (error: Error | null, result: Buffer) => void) => void} */ (deflate));

/**
 * @param {Uint8Array} pixels four bytes for each point: red, green, blue, opacity. All points are taken as solid.
 * @param {number} width
 * @param {number} height
 * @returns {Promise<Buffer | undefined>} nothing when there are more than 256 colours, for example because of a photo as the logo
 */
export async function smallPng(pixels, width, height) {
	/** @type {Map<number, number>} */
	const places = new Map();
	const rows = Buffer.alloc((width + 1) * height);
	let from = 0;
	let to = 0;
	let last = -1;
	let lastPlace = 0;
	for (let y = 0; y < height; y++) {
		to++; // the first byte of a row names its filter: 0, none
		for (let x = 0; x < width; x++, from += 4) {
			const colour = (pixels[from] << 16) | (pixels[from + 1] << 8) | pixels[from + 2];
			if (colour !== last) {
				let place = places.get(colour);
				if (place === undefined) {
					if (places.size === 256) return undefined;
					places.set(colour, (place = places.size));
				}
				last = colour;
				lastPlace = place;
			}
			rows[to++] = lastPlace;
		}
	}
	const head = Buffer.alloc(13);
	head.writeUInt32BE(width, 0);
	head.writeUInt32BE(height, 4);
	head.set([8, 3], 8); // eight bits for each point, colours from a palette
	const palette = Buffer.from([...places.keys()].flatMap((colour) => [colour >> 16, (colour >> 8) & 255, colour & 255]));
	return Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		chunk("IHDR", head),
		chunk("PLTE", palette),
		chunk("IDAT", await pack(rows, { level: 7, memLevel: 9 })),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

/** @param {string} name @param {Buffer} data */
function chunk(name, data) {
	const out = Buffer.alloc(data.length + 12);
	out.writeUInt32BE(data.length, 0);
	out.write(name, 4, "latin1");
	data.copy(out, 8);
	out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
	return out;
}
