import assert from "node:assert/strict";
import { test } from "node:test";
import { firstParagraph, plain } from "../src/words.js";

const text = (/** @type {string} */ text) => /** @type {any} */ ([{ kind: "text", text }]);

test("Markdown becomes plain text", () => {
	for (const [from, to] of [
		["Finds the **calmest** part of a _picture_.", "Finds the calmest part of a picture."],
		["Use `a < b` & [the guide](https://example.com/a_b_c), or <https://example.com>.", "Use a < b & the guide, or https://example.com."],
		["[![build](https://a.example/b.svg)](https://a.example) A library", "A library"],
		["![picture](a.png) Words", "Words"],
		["snake_case_name and 2 * 3 * 4 stay", "snake_case_name and 2 * 3 * 4 stay"],
		["`__proto__` and \\*stars\\*", "__proto__ and *stars*"],
		["Array&lt;T&gt; &amp; more<br>", "Array<T> & more"],
		["> [!NOTE]\n> Read this", "Read this"],
		["- one\n- two", "one two"],
		["~~old~~ new", "old new"],
	]) assert.equal(plain(from), to);
});

test("the first paragraph with words is taken", () => {
	for (const [from, to] of [
		["One.\n\nTwo.", "One."],
		["# Shapes\n\n[![b](https://a.example/b.svg)](https://a.example)\n\nA small library.\n\n## Install", "A small library."],
		["# Shapes\nRight below the heading.", "Right below the heading."],
		["```sh\nnpm install shapes\n```\n\nAfter the code.", "After the code."],
		["<!-- a note -->\n\n| a | b |\n|---|---|\n\nAfter the table.", "After the table."],
		["<p align=\"center\"><img src=\"logo.svg\"></p>\n\nAfter the logo.", "After the logo."],
		["---\n\nAfter the line.", "After the line."],
		["# Only a heading", ""],
		["", ""],
	]) assert.equal(firstParagraph(text(from)), to, JSON.stringify(from));
	assert.equal(firstParagraph(undefined), "");
});

test("links to other entries keep their words", () => {
	assert.equal(
		firstParagraph(/** @type {any} */ ([
			{ kind: "text", text: "See " },
			{ kind: "inline-tag", tag: "@link", text: "", target: { name: "Circle" } },
			{ kind: "text", text: " and " },
			{ kind: "inline-tag", tag: "@linkcode", text: "the shape", target: {} },
			{ kind: "text", text: " or " },
			{ kind: "code", text: "`area()`" },
		])),
		"See Circle and the shape or area()",
	);
});
