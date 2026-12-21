import { unzlibSync, zlibSync } from "fflate";

// Only touch the low bit in color samples. Preserve alpha and PNG ancillary chunks.
export function clearLowBits(
	samples: Uint8Array,
	channels: number,
	alpha = false,
) {
	let changed = 0;
	for (let i = 0; i < samples.length; i++) {
		if (alpha && (i + 1) % channels === 0) continue;
		if (samples[i] & 1) {
			samples[i] &= 254;
			changed++;
		}
	}
	return changed;
}
export const limit = 24000000;
export function inflate(data: Uint8Array, size: number) {
	if (size > limit)
		throw Error("Pixel or content stream exceeds the cleanup limit.");
	const bytes = unzlibSync(data, { out: new Uint8Array(size + 1) });
	if (bytes.length > size) throw Error("Unexpected decompressed size.");
	return bytes;
}
function paeth(a: number, b: number, c: number) {
	const x = Math.abs(b - c),
		y = Math.abs(a - c),
		z = Math.abs(a + b - 2 * c);
	return x <= y && x <= z ? a : y <= z ? b : c;
}
const table = Uint32Array.from({ length: 256 }, (_, n) => {
	for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
	return n;
});
function crc(b: Uint8Array) {
	let v = 0xffffffff;
	for (const byte of b) v = (v >>> 8) ^ table[(v ^ byte) & 255];
	return (v ^ 0xffffffff) >>> 0;
}
export function normalizePNG(b: Uint8Array) {
	const d = new DataView(b.buffer, b.byteOffset, b.length);
	const type = b[25],
		channels =
			type === 2 ? 3 : type === 6 ? 4 : type === 0 ? 1 : type === 4 ? 2 : 0;
	const stride = d.getUint32(16) * channels + 1,
		size = stride * d.getUint32(20);
	if (!channels || b[24] !== 8 || b[28] || size > limit) return;
	let start = -1,
		end = 0,
		total = 0;
	const data = new Uint8Array(b.length);
	for (let i = 8; i < b.length; ) {
		const length = d.getUint32(i),
			key = String.fromCharCode(...b.subarray(i + 4, i + 8));
		if (
			i + 12 + length > b.length ||
			crc(b.subarray(i + 4, i + 8 + length)) !== d.getUint32(i + 8 + length)
		)
			throw Error("Invalid PNG chunk.");
		if (["acTL", "tRNS", "dSIG"].includes(key)) return;
		if (key === "IDAT") {
			if (start < 0) start = i;
			else if (end !== i) throw Error("Noncontiguous PNG data.");
			data.set(b.subarray(i + 8, i + 8 + length), total);
			total += length;
			end = i + length + 12;
		}
		i += length + 12;
	}
	if (start < 0) return;
	const scan = inflate(data.subarray(0, total), size);
	if (scan.length !== size) throw Error("Incomplete PNG data.");
	// Undo prediction before changing any channel, including the preceding row.
	for (let row = 0; row < size; row += stride) {
		const filter = scan[row];
		if (filter > 4) throw Error("Unknown PNG filter.");
		scan[row] = 0;
		for (let i = row + 1; filter && i < row + stride; i++) {
			const a = i > row + channels ? scan[i - channels] : 0,
				b = row ? scan[i - stride] : 0,
				c = row && i > row + channels ? scan[i - stride - channels] : 0;
			scan[i] +=
				filter === 1
					? a
					: filter === 2
						? b
						: filter === 3
							? (a + b) >>> 1
							: paeth(a, b, c);
		}
	}
	let changed = 0;
	for (let row = 0; row < size; row += stride)
		changed += clearLowBits(
			scan.subarray(row + 1, row + stride),
			channels,
			type === 4 || type === 6,
		);
	if (!changed) return { bytes: b, changed };
	const payload = zlibSync(scan);
	const out = new Uint8Array(start + 12 + payload.length + b.length - end);
	const view = new DataView(out.buffer);
	out.set(b.subarray(0, start));
	view.setUint32(start, payload.length);
	out.set([73, 68, 65, 84], start + 4);
	out.set(payload, start + 8);
	view.setUint32(
		start + 8 + payload.length,
		crc(out.subarray(start + 4, start + 8 + payload.length)),
	);
	out.set(b.subarray(end), start + 12 + payload.length);
	return { bytes: out, changed };
}
