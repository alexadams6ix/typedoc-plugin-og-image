import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkDocs } from "./check-docs.js";

const here = (/** @type {string} */ path) => fileURLToPath(new URL(path, import.meta.url));
const version = JSON.parse(await readFile(here("../node_modules/typedoc/package.json"), "utf8")).version;
const base = "https://docs.example.com/api/";
/** @type {string} */
let folder;

before(async () => {
	folder = await mkdtemp(join(tmpdir(), "og-image-"));
	await cp(here("../example"), folder, { recursive: true, filter: (from) => !/node_modules|[\\/]out$/.test(from) });
	await writeFile(join(folder, "src/hard.ts"), [
		"/** 找到图片中最安静的位置，让文字更容易阅读。 */\nexport function 查找安静位置(): void {}",
		"/** Mixes **two** colours, with `a < b`, \"quotes\" & [the guide](https://example.com/a_b). */\nexport function mix_colours(): void {}",
		"export const nothing = 1;",
		"export function bare(first: string, second?: number, ...rest: Date[]): Promise<string[]> { return Promise.resolve([first + second + rest.length]); }",
		"export interface Box { width: number; height: number; area(): number }",
		"/** A component. */\nexport function Button(): void {}",
		"/** Small letters: another file on Windows and macOS only if the folder differs. */\nexport function button(): void {}",
	].join("\n"));
});
after(() => rm(folder, { recursive: true, force: true }));

/** @param {string[]} settings @returns {Promise<{ code: number, text: string }>} */
const typedoc = (...settings) =>
	new Promise((done) => {
		execFile(process.execPath, [here("../node_modules/typedoc/bin/typedoc"), "--plugin", here("../index.js"), "--entryPoints", "src/index.ts", "--entryPoints", "src/hard.ts", ...settings], { cwd: folder }, (error, out, err) => {
			done({ code: error ? Number(error.code) : 0, text: out + err });
		});
	});

const layouts = version.startsWith("0.28") ? ["kind", "kind-dir", "structure", "structure-dir", "group", "category"] : [""];
for (const layout of layouts) {
	test(`every page has its picture ${layout && `(${layout})`}`, async () => {
		const out = `out-${layout}`;
		const run = await typedoc("--hostedBaseUrl", base, "--out", out, ...(layout ? ["--router", layout] : []));
		assert.equal(run.code, 0, run.text);
		assert.match(run.text, /The font of the share pictures has no "/);
		const { pages, pictures, wrong } = await checkDocs(join(folder, out), base);
		assert.deepEqual(wrong, []);
		assert.ok(pages >= 20 && pictures === pages - 2, `${pages} pages, ${pictures} pictures`); // the first page, the list of modules and the class hierarchy share one
		assert.equal(Number(/(\d+) share pictures in assets\/share\//.exec(run.text)?.[1]), pictures);
	});
}

test("the words of a page are its own", async () => {
	/** @param {string} page */
	const tags = async (page) => {
		const html = await readFile(join(folder, `out-${layouts[0]}/${page}`), "utf8");
		return Object.fromEntries([...html.matchAll(/<meta property="og:(\w+)" content="([^"]*)"\/>/g)].map(([, name, content]) => [name, content.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&amp;", "&")]));
	};
	const mix = await tags("functions/hard.mix_colours.html");
	assert.equal(mix.title, "mix_colours() | Shapes");
	assert.equal(mix.description, 'Mixes two colours, with a < b, "quotes" & the guide.');
	assert.equal(mix.url, `${base}functions/hard.mix_colours.html`);
	// Without a comment: parameters and type, or the names of the members.
	assert.equal((await tags("variables/hard.nothing.html")).description, "1");
	assert.equal((await tags("functions/hard.bare.html")).description, "(first: string, second?: number, ...rest: Date[]): Promise<string[]>");
	assert.equal((await tags("interfaces/hard.Box.html")).description, "height, width, area()");
	const first = await tags("index.html");
	assert.equal(first.title, "Shapes");
	assert.equal(first.url, base);
	assert.equal(first.description, "Shapes, colours and pictures: a small made-up library that shows what the share cards look like.");
});

test("without an address there are no tags and a hint", async () => {
	await writeFile(join(folder, "plain.json"), JSON.stringify({ name: "Shapes", out: "out-plain" }));
	const run = await typedoc("--options", "plain.json");
	assert.equal(run.code, 0, run.text);
	assert.match(run.text, /Set "hostedBaseUrl" to the address of your docs/);
	assert.ok(!(await readFile(join(folder, "out-plain/index.html"), "utf8")).includes("og:"));
	await assert.rejects(stat(join(folder, "out-plain/assets/share")));
});

test("a wrong setting stops with a sentence that helps", async () => {
	const run = await typedoc("--hostedBaseUrl", base, "--ogImageAccent", "red", "--out", "out-wrong");
	assert.notEqual(run.code, 0);
	assert.match(run.text, /"ogImageAccent" has to be a colour such as #ff6f61, not "red"/);
	const logo = await typedoc("--hostedBaseUrl", base, "--ogImageLogo", "nowhere.png", "--out", "out-wrong");
	assert.match(logo.text, /"ogImageLogo": there is no file/);
});

test("logo, colours and an own font come from the settings file", async () => {
	await writeFile(join(folder, "logo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60"><rect width="60" height="60" fill="#ff0000"/></svg>');
	await cp(here("../fonts/Inter-Bold.ttf"), join(folder, "Own.ttf"));
	await writeFile(join(folder, "own.json"), JSON.stringify({ name: "Shapes", out: "out-own", hostedBaseUrl: "https://docs.example.com/api", ogImageBackground: "#ffffff", ogImageLogo: "logo.svg", ogImageFont: "Own.ttf" }));
	const run = await typedoc("--options", "own.json");
	assert.equal(run.code, 0, run.text);
	assert.deepEqual((await checkDocs(join(folder, "out-own"), base)).wrong, []);
	const png = await readFile(join(folder, "out-own/assets/share/index.png"));
	const palette = png.subarray(png.indexOf("PLTE") + 4, png.indexOf("IDAT") - 8);
	const has = (/** @type {number[]} */ colour) => Array.from({ length: palette.length / 3 }, (_, i) => palette.subarray(i * 3, i * 3 + 3)).some((entry) => entry.equals(Buffer.from(colour)));
	assert.ok(has([255, 0, 0]), "the logo is red");
	assert.ok(has([255, 255, 255]), "the ground is white");
});
