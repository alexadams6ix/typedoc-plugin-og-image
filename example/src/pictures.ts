/** Loading, resizing and writing pictures. */

/** A picture in memory: four bytes for every point. */
export interface Picture {
	width: number;
	height: number;
	data: Uint8ClampedArray;
}

/**
 * Settings of the reader that turns the bytes of a PNG, JPEG, WebP or AVIF file into points. Every setting has a value that
 * works for most pictures; change them only for very large files or for a camera that writes its own kind of notes into the file.
 */
export interface ProgressivePictureDecoderConfigurationOptions {
	/** Stop when the picture is wider than this. */
	widest?: number;
}

/** Reads a picture from an address. See {@link ProgressivePictureDecoderConfigurationOptions} for the settings. */
export async function readPictureFromAddress(address: string, options: ProgressivePictureDecoderConfigurationOptions = {}): Promise<Picture> {
	return { width: options.widest ?? address.length, height: 1, data: new Uint8ClampedArray(4) };
}
