// Reads finished docs and says for every page whether its share tags are complete and its picture is there.
// Also a small program: node test/check-docs.js <folder> <address of the docs>
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * @param {string} folder
 * @param {string} base
 */
export async function checkDocs(folder, base) {
	const pages = (await readdir(folder, { recursive: true })).filter((file) => file.endsWith(".html")).map((file) => file.replaceAll("\\", "/"));
	/** @type {string[]} */
	const wrong = [];
	/** @type {Set<string>} */
	const pictures = new Set();
	for (const page of pages) {
		const html = await readFile(join(folder, page), "utf8");
		const head = html.slice(0, html.indexOf("</head>"));
		/** @type {Record<string, string>} */
		const tags = {};
		for (const [, name, content] of head.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+)" content="([^"]*)"/g)) {
			if (name in tags) wrong.push(`${page}: ${name} stands there twice`);
			tags[name] = content.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
		}
		for (const name of ["og:type", "og:site_name", "og:title", "og:description", "og:url", "og:image", "og:image:type", "og:image:width", "og:image:height", "og:image:alt", "twitter:card"]) {
			if (!tags[name]) wrong.push(`${page}: no ${name}`);
		}
		if (tags["og:url"] !== new URL(encodeURI(page === "index.html" ? "" : page), base).toString() && tags["og:url"] !== new URL(page === "index.html" ? "" : page, base).toString()) wrong.push(`${page}: og:url is ${tags["og:url"]}`);
		const picture = tags["og:image"] ?? "";
		if (!picture.startsWith(base)) wrong.push(`${page}: og:image is ${picture}`);
		const file = decodeURI(picture.slice(base.length));
		const bytes = await readFile(join(folder, file)).catch(() => undefined);
		if (!bytes) wrong.push(`${page}: there is no picture ${file}`);
		else if (bytes.readUInt32BE(0) !== 0x89504e47 || bytes.readUInt32BE(16) !== 1200 || bytes.readUInt32BE(20) !== 630) wrong.push(`${page}: ${file} is not a PNG of 1200 by 630`);
		else pictures.add(file);
	}
	const extra = (await readdir(join(folder, "assets/share"), { recursive: true }).catch(() => [])).filter((file) => file.endsWith(".png")).length - pictures.size;
	if (extra) wrong.push(`${extra} pictures belong to no page`);
	if (!pages.length) wrong.push("no pages");
	return { pages: pages.length, pictures: pictures.size, wrong };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const [folder, base] = process.argv.slice(2);
	await stat(folder);
	const { pages, pictures, wrong } = await checkDocs(folder, base);
	console.log(`${pages} pages, ${pictures} pictures, ${wrong.length} mistakes`);
	for (const line of wrong) console.log(line);
	if (wrong.length) process.exitCode = 1;
}
