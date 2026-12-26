// @ts-check
// A share picture for every page of the docs: drawn while TypeDoc writes them, named in the head of the page.
import { mkdir, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { renderAsync } from "@resvg/resvg-js";
import { JSX, ParameterType, RendererEvent } from "typedoc";
import { check, contrast, drawCard, HEIGHT, prepare, SETTINGS, WIDTH } from "./src/card.js";
import { smallPng } from "./src/png.js";
import { wordsOf } from "./src/words.js";

const NAME = "typedoc-plugin-og-image";
const FOLDER = "assets/share/";

/** @param {import("typedoc").Application} app */
export function load(app) {
	for (const [key, { help, file }] of Object.entries(SETTINGS)) {
		app.options.addDeclaration({
			name: /** @type {any} */ (key),
			help: `[${NAME}] ${help}`,
			type: file ? ParameterType.Path : ParameterType.String,
			/** @param {string} value */
			validate: (value) => check(key, value),
		});
	}

	/** @type {Map<string, import("./src/words.js").Words>} */
	const cards = new Map();
	/** Finished pictures by their drawing: with --watch only changed ones are drawn again. @type {Map<string, Buffer>} */
	let finished = new Map();
	let base = "";

	app.renderer.on(RendererEvent.BEGIN, () => {
		cards.clear();
		base = app.options.getValue("hostedBaseUrl");
		if (base && !base.endsWith("/")) base += "/";
		if (base) app.renderer.postRenderAsyncJobs.push(draw);
		else say("warn", 'Set "hostedBaseUrl" to the address of your docs. A share picture needs its full address, so none were made.');
	});

	app.renderer.hooks.on("head.end", ({ page }) => {
		if (!base) return JSX.createElement(JSX.Fragment, null);
		const words = wordsOf(page);
		// The lists of modules and the class hierarchy belong to the whole project and share its picture.
		const file = `${FOLDER}${page.model === page.project ? "index" : page.url.replace(/\.html$/, "")}.png`;
		cards.set(file, words);
		const about = words.summary.length > 200 ? `${words.summary.slice(0, 197).replace(/\s+\S*$/, "")}…` : words.summary;
		const home = page.project.name;
		/** @type {[string, string, string][]} */
		const tags = [
			["property", "og:type", "website"],
			["property", "og:site_name", home],
			["property", "og:title", words.name === home ? home : `${words.name} | ${home}`],
			["property", "og:description", about || `Documentation for ${home}`],
			["property", "og:url", new URL(page.url === "index.html" ? "" : page.url, base).toString()],
			["property", "og:image", new URL(encodeURI(file), base).toString()],
			["property", "og:image:type", "image/png"],
			["property", "og:image:width", String(WIDTH)],
			["property", "og:image:height", String(HEIGHT)],
			["property", "og:image:alt", [words.kind, words.name, words.name === home ? "" : `in the docs of ${home}`].filter(Boolean).join(" ")],
			["name", "twitter:card", "summary_large_image"],
		];
		return JSX.createElement(JSX.Fragment, null, ...tags.map(([key, name, content]) => JSX.createElement("meta", { [key]: name, content })));
	});

	/** @param {import("typedoc").RendererEvent} output */
	async function draw(output) {
		if (!cards.size) return say("warn", "The theme of these docs leaves no room in the head of its pages, so no share pictures were made.");
		const look = prepare(Object.fromEntries(Object.keys(SETTINGS).map((key) => [key, /** @type {any} */ (app.options).getValue(key)])));
		const apart = contrast(look.text, look.background);
		if (apart < 4.5) say("warn", `The text of the share pictures is hard to read: its contrast with the background is ${apart.toFixed(1)}, and 4.5 is the least for small text.`);
		const waiting = [...cards];
		/** @type {Set<string>} */
		const missing = new Set();
		const before = finished;
		finished = new Map();
		const work = async () => {
			for (let next = waiting.pop(); next; next = waiting.pop()) {
				const [file, words] = next;
				const card = drawCard(words, look);
				for (const letter of card.missing) missing.add(letter);
				let picture = before.get(card.svg);
				if (!picture) {
					const drawing = await renderAsync(card.svg, { font: { fontFiles: look.files, loadSystemFonts: false, defaultFontFamily: look.family } });
					picture = (await smallPng(drawing.pixels, WIDTH, HEIGHT)) ?? drawing.asPng();
				}
				finished.set(card.svg, picture);
				const path = join(output.outputDirectory, file);
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, picture);
			}
		};
		await Promise.all(Array.from({ length: Math.min(availableParallelism(), 8) }, work));
		if (missing.size) say("warn", `The font of the share pictures has no "${[...missing].slice(0, 12).join("")}". Lines with these letters were left out. Name a font that has them, for example "ogImageFont": "./fonts/MyFont.ttf"`);
		say("info", `${cards.size} share pictures in ${FOLDER}`);
	}

	/** @param {"warn" | "info"} level @param {string} text */
	function say(level, text) {
		app.logger[level](/** @type {any} */ (`[${NAME}] ${text}`));
	}
}
