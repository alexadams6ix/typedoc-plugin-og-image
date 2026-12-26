/**
 * Shapes, colours and pictures: a small made-up library that shows what the cards look like.
 * @module
 */
import type { Picture } from "./pictures.js";

/** Anything with an area. */
export interface Shape {
	/** The area in square pixels. */
	area(): number;
}

/**
 * A circle, given by its centre and its radius. Two circles are equal when both match to a millionth of a pixel,
 * so that rounding in the browser does not make them differ.
 */
export class Circle implements Shape {
	constructor(readonly x: number, readonly y: number, readonly radius: number) {}
	area(): number {
		return Math.PI * this.radius ** 2;
	}
}

/** Ways to put one picture over another. */
export enum BlendMode {
	/** The upper picture hides the lower one. */
	Normal,
	/** Both are multiplied: the result is darker than either. */
	Multiply,
	/** The opposite of `Multiply`. */
	Screen,
}

/**
 * Finds the calmest part of a picture, where words can be read best.
 *
 * It looks at the change of brightness between neighbouring points and returns the largest quiet rectangle.
 * @param picture The picture to look at
 * @param least The smallest useful size, in pixels
 */
export function findCalmPlace(picture: Picture, least = 120): Shape | undefined {
	return picture.width > least ? new Circle(picture.width / 2, picture.height / 2, least) : undefined;
}

/** A colour as `#rrggbb`, `rgb(…)` or one of the names CSS knows. */
export type Colour = `#${string}` | `rgb(${string})` | string;

/** The width of a share picture that Facebook, X, Slack and LinkedIn all show in full. */
export const SHARE_PICTURE_WIDTH = 1200;

export * as pictures from "./pictures.js";
