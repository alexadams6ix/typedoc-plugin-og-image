// @ts-check
// What stands on the card of a page: read from the page's own entry and its comment.
import { ReflectionKind } from "typedoc";

/**
 * @typedef {object} Words
 * @property {string} project
 * @property {string} kind "Class", "Function" and so on, empty for the first page
 * @property {string} colour the group of colours: "class", "function", ...
 * @property {string} name
 * @property {string} place the modules or namespaces around it
 * @property {string} summary
 */

/** @type {[number, string][]} */
const COLOURS = [
	[ReflectionKind.Class, "class"],
	[ReflectionKind.Interface, "interface"],
	[ReflectionKind.Enum, "enum"],
	[ReflectionKind.Function, "function"],
	[ReflectionKind.Variable, "variable"],
	[ReflectionKind.TypeAlias, "type"],
];

/**
 * @param {import("typedoc").PageEvent<any>} page
 * @returns {Words}
 */
export function wordsOf({ model, project }) {
	const title = project.packageVersion ? `${project.name} ${project.packageVersion}` : project.name;
	if (model === project) {
		return {
			project: project.packageVersion ? `v${project.packageVersion}` : "",
			kind: "",
			colour: "project",
			name: project.name,
			place: "",
			summary: firstParagraph(project.readme) || firstParagraph(project.comment?.summary),
		};
	}
	const around = [];
	for (let parent = model.parent; parent && parent !== project; parent = parent.parent) around.unshift(parent.name);
	if (around[0] === "index") around.shift(); // the main file of a package: it says nothing about the entry
	const callable = model.kindOf(ReflectionKind.Function) && !/^\p{Lu}/u.test(model.name); // components and classes made by functions are named without ()
	return {
		project: title,
		kind: ReflectionKind.singularString(model.kind),
		colour: COLOURS.find(([kind]) => model.kindOf(kind))?.[1] ?? "module",
		name: callable ? `${model.name}()` : model.name,
		place: around.join(" › "),
		summary: firstParagraph(model.comment?.summary) || firstParagraph(model.signatures?.[0]?.comment?.summary) || firstParagraph(model.readme) || firstParagraph(model.content) || outline(model),
	};
}

/**
 * For an entry without a comment: its parameters and type, or the names of what is in it.
 * @param {any} model
 */
export function outline(model) {
	const signature = model.signatures?.[0];
	if (signature) {
		const parameters = (signature.parameters ?? []).map((/** @type {any} */ one) => `${one.flags?.isRest ? "..." : ""}${one.name}${one.flags?.isOptional ? "?" : ""}: ${one.type ?? "any"}`);
		return `(${parameters.join(", ")}): ${signature.type ?? "any"}`;
	}
	if (model.type) return String(model.type);
	return (model.children ?? []).filter((/** @type {any} */ one) => one.name !== "constructor").map((/** @type {any} */ one) => (one.signatures ? `${one.name}()` : one.name)).join(", ");
}

/**
 * The first paragraph of a comment or a readme as plain text: no Markdown, no badges, no headings.
 * @param {import("typedoc").CommentDisplayPart[] | undefined} parts
 */
export function firstParagraph(parts) {
	if (!parts) return "";
	const text = parts.map((part) => (part.kind === "inline-tag" ? linkText(part) : part.text)).join("");
	for (const block of text.replace(/\r/g, "").replace(/```[\s\S]*?(```|$)/g, "\n\n").replace(/<!--[\s\S]*?(-->|$)/g, "").split(/\n\s*\n/)) {
		if (/^\s*(#{1,6}\s|\||[-*_]{3,}\s*$|:::)/.test(block)) {
			const rest = block.replace(/^\s*#{1,6}[^\n]*\n?/, "");
			if (rest === block || !rest.trim() || /^\s*#/.test(rest)) continue;
			const below = plain(rest);
			if (below) return below;
			continue;
		}
		const line = plain(block);
		if (line) return line;
	}
	return "";
}

/** @param {import("typedoc").InlineTagDisplayPart} part */
function linkText(part) {
	if (!/^@link/.test(part.tag)) return part.tag === "@inheritDoc" ? "" : part.text;
	const target = part.target;
	return part.text.trim() || (typeof target === "object" && target && "name" in target ? String(target.name) : typeof target === "string" ? target : "");
}

/** @param {string} markdown */
export function plain(markdown) {
	/** Code and signs written with a backslash: nothing in them is Markdown. @type {string[]} */
	const kept = [];
	/** @param {string} text */
	const keep = (text) => `\ue000${kept.push(text) - 1}\ue001`;
	return markdown
		.replace(/(`+)\s?([\s\S]*?)\s?\1(?!`)/g, (_, __, code) => keep(code))
		.replace(/\\([\\`*_{}[\]()#+\-.!<>|~])/g, (_, sign) => keep(sign))
		.replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "") // a badge that is a link
		.replace(/!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g, "")
		.replace(/^\s*>\s?(\[!\w+\]\s*)?/gm, "")
		.replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, "")
		.replace(/\[([^\]]+)\](\([^)]*\)|\[[^\]]*\])/g, "$1")
		.replace(/<(https?:[^>\s]+)>/g, "$1")
		.replace(/<\/?[a-zA-Z][^>]*>/g, "")
		.replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2")
		.replace(/(?<![\w*])\*(?=[^\s*])([^*\n]*[^\s*])\*(?!\w)/g, "$1")
		.replace(/(?<!\w)_(?=[^\s_])([^_\n]*[^\s_])_(?!\w)/g, "$1")
		.replace(/~~([^~]+)~~/g, "$1")
		.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
		.replace(/\ue000(\d+)\ue001/g, (_, place) => kept[place])
		.replace(/\s+/g, " ")
		.trim();
}
