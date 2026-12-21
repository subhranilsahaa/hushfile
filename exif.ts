import { raw, type Report } from "./engine";
// Preserve offsets to opaque entries, including MakerNote and thumbnail pointers.
export function scrub(t: Uint8Array, log: Report) {
	const copy = new Uint8Array(t),
		d = new DataView(copy.buffer);
	const le = d.getUint16(0) === 0x4949,
		u16 = (p: number) => d.getUint16(p, le),
		u32 = (p: number) => d.getUint32(p, le);
	if (u16(2) !== 42 || /watermark|c2pa/i.test(raw(t).replaceAll("\0", "")))
		return t;
	const spans: { a: number; b: number }[] = [],
		pending: Array<() => void> = [];
	function reserve(a: number, b: number) {
		if (
			a < 0 ||
			b > t.length ||
			a >= b ||
			spans.some((x) => a < x.b && b > x.a)
		)
			throw Error("Ambiguous EXIF offsets");
		spans.push({ a, b });
	}
	reserve(0, 8);
	const tags: Record<number, string> = {
		270: "Description",
		271: "Make",
		272: "Camera",
		305: "Software",
		306: "Modified",
		315: "Artist",
		33432: "Copyright",
		36867: "Created",
		36868: "Digitized",
		37510: "User comment",
		42032: "Owner",
		42033: "Serial",
		42035: "Lens make",
		42036: "Lens model",
		42037: "Lens serial",
		40091: "Title",
		40092: "Comment",
		40093: "Author",
		40094: "Keywords",
		40095: "Subject",
	};
	function read(p: number, gps = false, depth = 0) {
		if (!p) return;
		if (depth > 5 || u16(p) > 512) throw Error("EXIF limit");
		const n = u16(p),
			end = p + 2 + n * 12;
		reserve(p, end + 4);
		const kept: number[] = [];
		let thumb = 0,
			length = 0;
		for (let j = p + 2; j < end; j += 12) {
			const id = u16(j),
				format = u16(j + 2),
				count = u32(j + 4),
				v = u32(j + 8);
			const size = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][format] * count;
			if (!size) throw Error("Unknown EXIF layout");
			const a = size > 4 ? v : j + 8;
			if (size > 4) reserve(a, a + size);
			if (id === 513) thumb = v;
			if (id === 514) length = v;
			if (id === 34665 || id === 34853 || id === 40965)
				read(v, id === 34853, depth + 1);
			const key = gps ? "GPS " + id : tags[id];
			if (key && id !== 33432) {
				pending.push(() => {
					log("EXIF / " + key, raw(t.subarray(a, a + Math.min(size, 512))));
					if (size > 4) copy.fill(0, a, a + size);
				});
			} else if (id !== 34853) kept.push(j);
		}
		if (thumb && length) reserve(thumb, thumb + length);
		read(u32(end), false, depth + 1);
		pending.push(() => {
			d.setUint16(p, kept.length, le);
			let pos = p + 2;
			for (const src of kept) {
				copy.copyWithin(pos, src, src + 12);
				pos += 12;
			}
			copy.copyWithin(pos, end, end + 4);
			copy.fill(0, pos + 4, end + 4);
		});
	}
	try {
		read(u32(4));
	} catch {
		return t;
	}
	for (const edit of pending) edit();
	return copy;
}
