import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { Resvg } from "@resvg/resvg-js";
import { breakName, breakText, check, contrast, drawCard, even, HEIGHT, prepare, WIDTH } from "../src/card.js";
import { smallPng } from "../src/png.js";

const look = prepare({});
const words = { project: "Shapes 2.1.0", kind: "Class", colour: "class", name: "Circle", place: "", summary: "A circle." };
const draw = (/** @type {any} */ some, wear = look) => {
	const card = drawCard({ ...words, ...some }, wear);
	const picture = new Resvg(card.svg, { font: { fontFiles: wear.files, loadSystemFonts: false, defaultFontFamily: wear.family } }).render();
	return { ...card, pixels: picture.pixels, texts: [...card.svg.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]) };
};

test("names break where a reader expects it", () => {
	const width = (/** @type {string} */ text) => text.length;
	assert.deepEqual(breakName("ProgressivePictureDecoder", width, 12), ["Progressive", "Picture", "Decoder"]);
	assert.deepEqual(breakName("XMLHttpRequest", width, 8), ["XMLHttp", "Request"]);
	assert.deepEqual(breakName("SHARE_PICTURE_WIDTH", width, 14), ["SHARE_PICTURE_", "WIDTH"]);
	assert.deepEqual(breakName("@scope/some-package", width, 12), ["@scope/some-", "package"]);
	assert.deepEqual(breakName("Circle", width, 20), ["Circle"]);
});

test("text that is too long ends with three dots", () => {
	const width = (/** @type {string} */ text) => text.length;
	assert.deepEqual(breakText("one two three four five", width, 9, 2), ["one two", "three…"]);
	assert.deepEqual(breakText("one two", width, 9, 2), ["one two"]);
	assert.deepEqual(breakText("", width, 9, 2), []);
	assert.deepEqual(even("aaaa bbbb cccc dd", width, 14, 3), ["aaaa bbbb", "cccc dd"]);
	for (const line of breakText("x".repeat(500), width, 40, 3)) assert.ok(line.length <= 40);
});

test("nothing leaves the card, whatever the words are", () => {
	// Made-up names of one to six parts, from very short to far too long, each with a text of another length.
	let seed = 7;
	const next = (/** @type {number} */ most) => (seed = (seed * 48271) % 2147483647) % most;
	const parts = ["Map", "HTTP", "Configuration", "id", "Wm", "Illustrator", "_private", "$", "Übergröße", "WWWWWWWWWWWWWWWWWWWWWWWW", "of", "Интерфейс"];
	const some = "every word of this text counts for something and Donaudampfschifffahrtsgesellschaftskapitänsmützenabzeichenverleihungsurkunde too ".split(" ");
	for (let i = 0; i < 400; i++) {
		const name = Array.from({ length: 1 + next(6) }, () => parts[next(parts.length)]).join(["", "_", ".", ""][next(4)]);
		const summary = Array.from({ length: next(60) }, () => some[next(some.length)]).join(" ");
		const { pixels, texts } = draw({ name, summary, place: Array.from({ length: next(8) }, () => parts[next(parts.length)]).join(" › "), project: `${name} 1.0.0` });
		const at = (/** @type {number} */ x, /** @type {number} */ y) => pixels.readUIntBE((y * WIDTH + x) * 4, 3);
		const ground = at(2, 20);
		for (let y = 14; y < HEIGHT; y += 1) {
			for (const x of [40, 60, WIDTH - 70, WIDTH - 60, WIDTH - 30, WIDTH - 1]) assert.equal(at(x, y), ground, `something stands at ${x}, ${y}: ${name}`);
		}
		for (const y of [30, 60, HEIGHT - 60, HEIGHT - 20]) for (let x = 0; x < WIDTH; x += 3) assert.equal(at(x, y), ground, `something stands at ${x}, ${y}: ${name}`);
		assert.ok(texts.length >= 2, name);
	}
});

test("every colour of words can be read, on dark and on light", () => {
	for (const settings of [{}, { ogImageBackground: "#ffffff" }, { ogImageBackground: "#fffdf7", ogImageAccent: "#ff6f61" }, { ogImageBackground: "#123" }, { ogImageBackground: "#0a5", ogImageText: "#000" }]) {
		const wear = prepare(settings);
		for (const colour of ["project", "module", "class", "interface", "enum", "function", "variable", "type"]) {
			for (const [, used] of draw({ colour, summary: "Text" }, wear).svg.matchAll(/<text[^>]*fill="(#[0-9a-f]+)"/g)) {
				assert.ok(contrast(used, wear.background) >= 4.5, `${used} on ${wear.background}`);
			}
		}
	}
	assert.equal(contrast("#000000", "#ffffff"), 21);
});

test("letters the font does not have are named, and their line is left out", () => {
	const card = draw({ name: "Circle", summary: "找到图片" });
	assert.deepEqual(card.missing.sort(), [..."找到图片"].sort());
	assert.deepEqual(card.texts, ["Shapes 2.1.0", "Class", "Circle"].sort((a, b) => card.texts.indexOf(a) - card.texts.indexOf(b)));
	assert.deepEqual(draw({ summary: "Fast 🎨 pictures 👩‍👩‍👧" }).missing, []);
	assert.ok(draw({ summary: "Fast 🎨 pictures 👩‍👩‍👧" }).texts.includes("Fast pictures"));
	assert.deepEqual(draw({ summary: "Łódź, Ελλάδα, Київ, Việt Nam, ½ ≥ → ∑ €" }).missing, []);
});

test("signs with a meaning in SVG are safe", () => {
	const { svg, texts } = draw({ name: 'Map<"K" & V>', summary: "a < b && c > d" });
	assert.ok(texts.includes("Map&lt;&quot;K&quot; &amp; V&gt;"));
	assert.ok(!/<K|& /.test(svg.replace(/&(amp|lt|gt|quot);/g, "")));
});

test("the small PNG holds exactly the same points", async () => {
	const { pixels } = draw({ summary: "A circle, given by its centre and its radius." });
	const png = await smallPng(pixels, WIDTH, HEIGHT);
	assert.ok(png && png.length < 30_000);
	assert.equal(png.readUInt32BE(16), WIDTH);
	assert.equal(png.readUInt32BE(20), HEIGHT);
	/** @type {Record<string, Buffer>} */
	const parts = {};
	for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) parts[png.toString("latin1", at + 4, at + 8)] = png.subarray(at + 8, at + 8 + png.readUInt32BE(at));
	const rows = inflateSync(parts.IDAT);
	let wrong = 0;
	for (let y = 0; y < HEIGHT; y++) {
		assert.equal(rows[y * (WIDTH + 1)], 0);
		for (let x = 0; x < WIDTH; x++) if (parts.PLTE.readUIntBE(rows[y * (WIDTH + 1) + 1 + x] * 3, 3) !== pixels.readUIntBE((y * WIDTH + x) * 4, 3)) wrong++;
	}
	assert.equal(wrong, 0);
	const many = Buffer.from(Array.from({ length: 300 }, (_, i) => [i & 255, i >> 8, 0, 255]).flat());
	assert.equal(await smallPng(many, 300, 1), undefined);
});

test("wrong settings are explained", () => {
	assert.throws(() => check("ogImageAccent", "red"), /has to be a colour such as #ff6f61, not "red"/);
	assert.throws(() => check("ogImageLogo", "/nowhere/logo.png"), /there is no file/);
	assert.throws(() => check("ogImageLogo", import.meta.filename), /has to be a PNG, JPEG or SVG file/);
	assert.throws(() => check("ogImageFont", import.meta.filename), /is not a TTF or OTF font/);
	assert.doesNotThrow(() => check("ogImageAccent", "#fff"));
	assert.doesNotThrow(() => check("ogImageLogo", ""));
});
