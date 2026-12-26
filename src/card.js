// @ts-check
// Sets the words on a card of 1200 by 630 and returns it as SVG.
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { readFont } from "./font.js";

export const WIDTH = 1200;
export const HEIGHT = 630;
const EDGE = 76;
const ROOM = WIDTH - 2 * EDGE;

/** The colours of the kinds, close to the ones TypeDoc uses, all easy to read on the dark card. */
const KINDS = { project: "#8fb4ff", module: "#c3a6ff", class: "#9db4ff", interface: "#7fd88f", enum: "#f0b866", function: "#dd9bff", variable: "#6fc7ff", type: "#ff9db1" };

/** The settings TypeDoc learns from this plugin. @type {Record<string, { help: string, file?: true }>} */
export const SETTINGS = {
	ogImageBackground: { help: "Colour of the share pictures, for example #101014" },
	ogImageText: { help: "Colour of the name on the share pictures" },
	ogImageAccent: { help: "One colour for the line on top and the kind of the entry, in place of one for each kind" },
	ogImageLogo: { help: "PNG, JPEG or SVG file, shown in the upper left corner", file: true },
	ogImageFont: { help: "TTF or OTF file for the text", file: true },
	ogImageFontBold: { help: "TTF or OTF file for the name", file: true },
};
const OWN = { font: fileURLToPath(new URL("../fonts/Inter-Regular.ttf", import.meta.url)), fontBold: fileURLToPath(new URL("../fonts/Inter-Bold.ttf", import.meta.url)) };
const PICTURES = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml" };

/**
 * Says what is wrong with a setting, in words.
 * @param {string} key
 * @param {string} value
 */
export function check(key, value) {
	if (!value) return;
	if (!SETTINGS[key].file) {
		if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) throw new Error(`"${key}" has to be a colour such as #ff6f61, not "${value}"`);
		return;
	}
	if (!existsSync(value)) throw new Error(`"${key}": there is no file ${value}`);
	if (key !== "ogImageLogo") readFont(value);
	else if (!(extname(value).toLowerCase() in PICTURES)) throw new Error(`"${key}" has to be a PNG, JPEG or SVG file, not "${value}"`);
}

/** @param {string} colour */
function light(colour) {
	const hex = colour.length === 4 ? [...colour.slice(1)].map((c) => c + c).join("") : colour.slice(1);
	const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * How far two colours are apart, 1 to 21, as in the web's accessibility rules (WCAG 2).
 * @param {string} a
 * @param {string} b
 */
export function contrast(a, b) {
	const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
	return (high + 0.05) / (low + 0.05);
}

/**
 * @param {string} from
 * @param {string} to
 * @param {number} part
 */
function mix(from, to, part) {
	const [a, b] = [from, to].map((colour) => (colour.length === 4 ? [...colour.slice(1)].map((c) => c + c).join("") : colour.slice(1)));
	return `#${[0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - part) + parseInt(b.slice(i, i + 2), 16) * part).toString(16).padStart(2, "0")).join("")}`;
}

/** @param {Partial<Record<string, string>>} settings */
export function prepare({ ogImageBackground, ogImageText, ogImageAccent, ogImageLogo, ogImageFont, ogImageFontBold }) {
	const regular = readFont(ogImageFont || OWN.font);
	const bold = ogImageFontBold ? readFont(ogImageFontBold) : ogImageFont ? regular : readFont(OWN.fontBold);
	const background = ogImageBackground || "#101014";
	const text = ogImageText || (light(background) > 0.18 ? "#17171c" : "#f5f5f7");
	// The quieter grey keeps at least the contrast of 4.5 that small text needs.
	let quiet = text;
	for (const part of [0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1]) if (contrast(mix(text, background, part), background) >= 4.5) { quiet = mix(text, background, part); break; }
	const logo = ogImageLogo && `data:${PICTURES[/** @type {keyof PICTURES} */ (extname(ogImageLogo).toLowerCase())]};base64,${readFileSync(ogImageLogo).toString("base64")}`;
	/** @param {string} kind */
	const line = (kind) => ogImageAccent || (KINDS[/** @type {keyof KINDS} */ (kind)] ?? KINDS.module);
	/** The same colour, moved towards the text until words in it are easy to read. @param {string} kind */
	const accent = (kind) => {
		const colour = line(kind);
		for (let part = 0; part <= 1; part += 0.1) if (contrast(mix(colour, text, part), background) >= 4.5) return mix(colour, text, part);
		return text;
	};
	return { regular, bold, background, text, quiet, logo, line, accent, files: [...new Set([regular.file, bold.file])], family: regular.family };
}

/**
 * Breaks a name into lines. Names of code have no spaces, so it may also break before a capital letter, and after . / _ - and the like.
 * @param {string} name
 * @param {(text: string) => number} width
 * @param {number} room
 */
export function breakName(name, width, room) {
	const pieces = name.split(/(?<=[./_\-:@\s›<(,|&])|(?<=[\p{Ll}\p{N}])(?=\p{Lu})|(?<=\p{Lu})(?=\p{Lu}\p{Ll})/u);
	const lines = [""];
	for (const piece of pieces) {
		const last = lines.length - 1;
		if (width((lines[last] + piece).trimEnd()) <= room) lines[last] += piece;
		else if (lines[last] === "") lines[last] = piece;
		else lines.push(piece);
	}
	return lines.map((line) => line.trim()).filter(Boolean);
}

/**
 * Sets running text in at most `most` lines; what does not fit ends with three dots.
 * @param {string} text
 * @param {(text: string) => number} width
 * @param {number} room
 * @param {number} most
 */
export function breakText(text, width, room, most) {
	/** @type {string[]} */
	const lines = [];
	let line = "";
	// Chinese and Japanese have no spaces: there every letter may start a line.
	const words = text.match(/[\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]+\s*|\s+/g) ?? [];
	for (let i = 0; i < words.length; i++) {
		if (width((line + words[i]).trimEnd()) <= room) {
			line += words[i];
			continue;
		}
		if (lines.length === most - 1 || !line || width(words[i].trimEnd()) > room) return [...lines, cut(line + words.slice(i).join(""), width, room)];
		lines.push(line.trimEnd());
		line = words[i];
	}
	if (line.trim()) lines.push(width(line.trimEnd()) <= room ? line.trimEnd() : cut(line, width, room));
	return lines;
}

/**
 * The same with lines of about equal length, so that no single word stands alone on the last one.
 * @param {string} text
 * @param {(text: string) => number} width
 * @param {number} room
 * @param {number} most
 */
export function even(text, width, room, most) {
	const wide = breakText(text, width, room, most);
	if (wide.length < 2 || wide.at(-1)?.endsWith("…")) return wide;
	let best = wide;
	for (let narrow = room * 0.96; narrow > room * 0.55; narrow -= room * 0.04) {
		const lines = breakText(text, width, narrow, most);
		if (lines.length > wide.length || lines.at(-1)?.endsWith("…")) break;
		best = lines;
	}
	return best;
}

/**
 * @param {string} text
 * @param {(text: string) => number} width
 * @param {number} room
 */
function cut(text, width, room) {
	const letters = [...text];
	while (letters.length && width(`${letters.join("").trimEnd()}…`) > room) letters.pop();
	const short = letters.join("");
	const space = short.lastIndexOf(" ");
	return `${(space > short.length * 0.6 ? short.slice(0, space) : short).replace(/[\s,;:.–-]+$/, "")}…`;
}

/** @param {string} text */
const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * @param {import("./words.js").Words} words
 * @param {ReturnType<typeof prepare>} look
 * @returns {{ svg: string, missing: string[] }} `missing`: letters the font does not have. Their text is left out.
 */
export function drawCard(words, look) {
	const { regular, bold } = look;
	/** @type {Set<string>} */
	const missing = new Set();
	/** @param {string} text @param {import("./font.js").Font} font */
	const readable = (text, font) => {
		const clean = text.replace(/[\p{Extended_Pictographic}\u200d\ufe0f\u{1f1e6}-\u{1f1ff}\u{1f3fb}-\u{1f3ff}]/gu, (sign) => (font.has(sign) ? sign : "")).replace(/\s+/g, " ").trim();
		const gaps = [...clean].filter((letter) => !font.has(letter));
		for (const letter of gaps) missing.add(letter);
		return gaps.length ? "" : clean;
	};
	const project = readable(words.project, regular);
	const kind = readable([words.kind, words.place].filter(Boolean).join("  ·  "), regular) || readable(words.kind, regular);
	const name = readable(words.name, bold);
	const summary = readable(words.summary, regular);

	// The largest size at which the name fits: up to two lines when large, three when small.
	let size = 0;
	/** @type {string[]} */
	let lines = [];
	for (const [tall, most] of /** @type {const} */ ([[104, 1], [92, 2], [80, 2], [70, 2], [62, 3], [54, 3], [48, 3]])) {
		size = tall;
		lines = breakName(name, (text) => bold.width(text, tall) * 1.01, ROOM);
		if (lines.length <= most && lines.every((line) => bold.width(line, tall) * 1.01 <= ROOM)) break;
		if (tall === 48) lines = [...lines.slice(0, 2), cut(lines.slice(2).join(""), (text) => bold.width(text, tall) * 1.01, ROOM)].map((line) => (bold.width(line, tall) * 1.01 <= ROOM ? line : cut(line, (text) => bold.width(text, tall) * 1.01, ROOM)));
	}
	const small = even(summary, (text) => regular.width(text, 34) * 1.01, ROOM, lines.length > 2 ? 2 : 3);

	/** @type {string[]} */
	const out = [];
	/** @param {string} text @param {number} x @param {number} y @param {number} tall @param {string} colour @param {boolean} [strong] @param {string} [end] */
	const put = (text, x, y, tall, colour, strong, end) => {
		if (text) out.push(`<text x="${x}" y="${Math.round(y)}" font-size="${tall}" fill="${colour}"${strong ? ' font-weight="700"' : ""}${strong && bold.family !== regular.family ? ` font-family="${escape(bold.family)}"` : ""}${end ? ` text-anchor="${end}"` : ""}>${escape(text)}</text>`);
	};
	// Built from the bottom up: the summary, the name above it, the kind above the name.
	let y = HEIGHT - EDGE - 8;
	for (const line of small.toReversed()) {
		put(line, EDGE, y, 34, look.quiet);
		y -= 47;
	}
	if (small.length) y -= 24;
	for (const line of lines.toReversed()) {
		put(line, EDGE - size * 0.04, y, size, look.text, true);
		y -= size * 1.1;
	}
	put(breakText(kind, (text) => regular.width(text, 30) * 1.01, ROOM, 1)[0] ?? "", EDGE, y - 2, 30, look.accent(words.colour));
	if (look.logo) out.push(`<image x="${EDGE}" y="${EDGE - 10}" width="420" height="64" preserveAspectRatio="xMinYMid meet" href="${look.logo}"/>`);
	const top = breakText(project, (text) => regular.width(text, 30) * 1.01, look.logo ? ROOM - 460 : ROOM, 1)[0] ?? "";
	put(top, look.logo ? WIDTH - EDGE : EDGE, EDGE + 32, 30, look.quiet, false, look.logo ? "end" : "");
	return {
		missing: [...missing],
		svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" font-family="${escape(regular.family)}"><rect width="${WIDTH}" height="${HEIGHT}" fill="${look.background}"/><rect width="${WIDTH}" height="12" fill="${look.line(words.colour)}"/>${out.join("")}</svg>`,
	};
}
