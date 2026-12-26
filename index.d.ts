import type { Application } from "typedoc";

/** TypeDoc calls this when it loads the plugin. */
export function load(app: Application): void;

declare module "typedoc" {
	export interface TypeDocOptionMap {
		/** Colour of the share pictures, for example `#101014`. */
		ogImageBackground: string;
		/** Colour of the name. */
		ogImageText: string;
		/** One colour for the line on top and the kind of the entry, in place of one for each kind. */
		ogImageAccent: string;
		/** PNG, JPEG or SVG file, shown in the upper left corner. */
		ogImageLogo: string;
		/** TTF or OTF file for the text. */
		ogImageFont: string;
		/** TTF or OTF file for the name. */
		ogImageFontBold: string;
	}
}
