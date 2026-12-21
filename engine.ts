import { normalizePatterns } from "./patterns";
import { zipSync, unzipSync, strFromU8, strToU8 } from "fflate";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { image, svg } from "./images";
import { pdf } from "./pdf";
import * as CFB from "cfb";
export type Report = (label: string, value: string, keep?: boolean) => void;
export function stop(s: string): never {
	throw Error(s);
}
export const raw = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
export function guardSignatures(s: string) {
	if (
		/_xmlsignatures|documentsignatures|macrosignatures|<(\w+:)?Signature\b|digital-signature|vbaProject|EncryptedPackage|encryption-data|\/ByteRange\b/i.test(
			s,
		)
	)
		stop(
			"Signed, encrypted or macro-enabled file. Use an unsigned, unprotected copy.",
		);
}
export function guard(s: string) {
	guardSignatures(s);
	if (/c2pa|jumbf|caBX|ContentCred/i.test(s))
		stop(
			"Content Credentials detected. Integrity and trust unverified. Original preserved.",
		);
}
export function xml(b: Uint8Array) {
	const s = strFromU8(b);
	if (/<!DOCTYPE|<!ENTITY|\0/i.test(s)) stop("Unsafe or unsupported XML");
	return new DOMParser({ onError: () => stop("Invalid XML") }).parseFromString(
		s,
		"application/xml",
	);
}
export function unpack(b: Uint8Array) {
	let total = 0,
		size = 0;
	const seen = new Set<string>();
	const files = unzipSync(b, {
		filter: (f) => {
			size += f.originalSize;
			if (
				size > 80000000 ||
				++total > 4000 ||
				f.originalSize > 32000000 ||
				seen.has(f.name.toLowerCase()) ||
				/\\|^\/|(^|\/)\.\.(\/|$)|:|__proto__|^constructor$/i.test(f.name)
			)
				stop("Unsafe archive or entry limit exceeded");
			seen.add(f.name.toLowerCase());
			return true;
		},
	});
	return files;
}
function archive(b: Uint8Array, log: Report, removeMarks: boolean) {
	const files = unpack(b);
	const keys = Object.keys(files);
	const mime = raw(files.mimetype ?? new Uint8Array());
	const odf =
		/^application\/vnd.oasis.opendocument.(text|spreadsheet|presentation)$/.test(
			mime,
		) && files["content.xml"];
	const epub =
		mime === "application/epub+zip" && files["META-INF/container.xml"];
	if (
		!odf &&
		!epub &&
		!(
			files["[Content_Types].xml"] &&
			["word/document.xml", "xl/workbook.xml", "ppt/presentation.xml"].some(
				(k) => files[k],
			)
		)
	)
		stop("Unsupported ZIP package");
	let fields = false;
	const thumb = keys.find((k) =>
		/^docProps\/thumbnail\.(jpeg|jpg|png)$/i.test(k),
	);
	const removeThumb =
		thumb &&
		files["_rels/.rels"] &&
		keys.filter(
			(k) => k.endsWith(".rels") && raw(files[k]).includes(thumb.split("/")[1]),
		).length === 1 &&
		raw(files["_rels/.rels"]).includes(thumb) &&
		!/c2pa|watermark|jumbf/i.test(raw(files[thumb]));
	for (const k of keys) {
		const s = raw(files[k]);
		if (
			/^(ID3|OggS|fLaC|RIFF....(WAVE|AVI )|....ftyp)|^PK\x03\x04|^\x1aE\xdf/i.test(
				s,
			) ||
			(files[k].length > 0 &&
				/\/embeddings\/|\/activeX\/|^META-INF\/encryption\.xml/i.test(k))
		)
			stop(
				"Embedded media, encrypted content or unsupported object. Review the original.",
			);
		guard(k + " " + s);
		if (
			/\.(mp[34]|mov|wav|avi|ogg|m4a|webm|aac|flac|mkv|wma|wmv)$/i.test(k) ||
			/<(?:\w+:)?(?:audio|video)(?:File)?\b/i.test(s)
		)
			stop("Embedded audio or video. Remove it in the source app.");
		if (/\.xml$|\.rels$/i.test(k)) {
			xml(files[k]);
			if (/instrText|fldSimple|dataBinding|docProperty/i.test(s)) fields = true;
			for (const [label, re] of Object.entries({
				"Revision history": /:ins\b|:del\b|:delText/,
				"Hidden content": /vanish|state="(?:very)?hidden"/i,
				Comments: /comment/i,
				"External links": /TargetMode="External"/,
				"Custom XML": /^customXml\//,
			}))
				if (re.test(k + " " + s))
					log(k, label + " can reveal source information", true);
			if (
				removeThumb &&
				thumb &&
				["_rels/.rels", "[Content_Types].xml"].includes(k)
			) {
				const d = xml(files[k]);
				for (const el of Array.from(d.getElementsByTagName("*"))) {
					if (
						[el.getAttribute("Target"), el.getAttribute("PartName")].some(
							(x) => x === thumb || x === "/" + thumb,
						)
					)
						el.parentNode?.removeChild(el);
				}
				files[k] = strToU8(new XMLSerializer().serializeToString(d));
			}
		} else if (removeThumb && k === thumb) {
			log(k, "Package thumbnail");
			delete files[k];
		} else if (files[k].length) {
			const img = image(files[k], (a, v, h) => log(k + " / " + a, v, h));
			if (img) files[k] = img;
			else if (k !== "mimetype")
				log(k, "Embedded part not inspected in detail", true);
		}
	}
	if ((odf && files["meta.xml"]) || epub) {
		for (const k of keys.filter((x) =>
			odf ? x === "meta.xml" : x.endsWith(".opf"),
		)) {
			const d = xml(files[k]);
			for (const e of Array.from(d.getElementsByTagName("*"))) {
				if (
					!/^(generator|initial-creator|creator|creation-date|editing-duration|editing-cycles|printed-by|print-date|contributor)$/.test(
						e.localName ?? "",
					) ||
					!["meta", "metadata"].includes(
						e.parentNode?.nodeName.split(":").pop() ?? "",
					)
				)
					continue;
				const keep = e.hasAttribute("id") || /watermark/i.test(e.toString());
				log(k + " / " + e.nodeName, e.textContent ?? "", keep);
				if (!keep) e.parentNode?.removeChild(e);
			}
			files[k] = strToU8(new XMLSerializer().serializeToString(d));
		}
	}
	for (const k of keys.filter((x) => /^docProps\/.*\.xml$/i.test(x))) {
		const d = xml(files[k]);
		for (const el of Array.from(d.documentElement?.childNodes ?? [])) {
			if (el.nodeType !== 1) continue;
			const e = el as import("@xmldom/xmldom").Element;
			const v = e.textContent ?? "",
				name = e.getAttribute("name") || e.nodeName;
			const marked = /watermark|stegan/i.test(name + v);
			const hidden =
				marked &&
				!!files["word/document.xml"] &&
				!fields &&
				!/TitlesOfParts|HeadingPairs/i.test(name);
			const keep =
				fields ||
				(marked && !(hidden && removeMarks)) ||
				/TitlesOfParts|HeadingPairs/i.test(name);
			log((hidden ? "Hidden watermark · " : "") + k + " / " + name, v, keep);
			if (!keep) e.parentNode?.removeChild(e);
		}
		files[k] = strToU8(new XMLSerializer().serializeToString(d));
	}
	log(
		"ZIP dates and comments",
		"Dates normalized to 1980-01-01. Archive comments excluded.",
	);
	return zipSync(
		mime ? { ...files, mimetype: [files.mimetype, { level: 0 }] } : files,
		{ mtime: new Date(1980, 0, 1), level: 4 },
	);
}
async function processBytes(
	b: Uint8Array,
	log: Report,
	removePdf = false,
	removeMarks = true,
) {
	if (removePdf && raw(b).startsWith("%PDF-"))
		return pdf(b, log, true, removeMarks);
	const s = raw(b);
	guard(s);
	const img = image(b, log);
	if (img) return img;
	if (s.trimStart().startsWith("<") || b[0] === 239) return svg(b, log);
	if (s.startsWith("%PDF-")) return pdf(b, log, false, removeMarks);
	if (s.startsWith("PK")) return archive(b, log, removeMarks);
	if (b[0] === 208 && b[1] === 207) {
		const c = CFB.read(b, { type: "array" }),
			w = CFB.find(c, "WordDocument")?.content;
		if (!w || w[0] !== 236 || w[1] !== 165) stop("Unsupported compound file");
		if (w[11] & 1) stop("Password protected. Save an unlocked copy.");
		for (const k of c.FullPaths.filter((x) => /SummaryInformation/.test(x)))
			log(k, "Property stream present", true);
		stop(
			"DOC inspection only. Fast-save history may remain. Save as DOCX in Word.",
		);
	}
	stop("Unsupported or corrupt file. Audio and video are excluded.");
}
export async function handle(
	b: Uint8Array,
	clean: boolean,
	removePdf = false,
	removeMarks = true,
	patterns = false,
) {
	const notes: string[][] = [];
	try {
		let out = await processBytes(
			b,
			(k, v, keep) =>
				notes.push([
					k,
					v,
					keep
						? "Retained"
						: clean
							? k.startsWith("ZIP dates")
								? "Normalized"
								: "Removed"
							: "Found",
				]),
			removePdf,
			removeMarks,
		);
		if (!clean) return { status: "Ready", notes };
		if (patterns) out = await normalizePatterns(out, notes);
		await processBytes(
			out,
			(k, _v, keep) => {
				if (!keep && !k.startsWith("ZIP dates")) stop("Verification failed");
			},
			false,
			removeMarks,
		);
		notes.push([
			"Coverage",
			"Content, nested objects, watermarks and external records may reveal origin.",
			"Not inspected",
		]);
		return { status: "Partial", notes, out };
	} catch (e) {
		for (const n of notes)
			if (n[2] === "Removed" || n[2] === "Normalized") n[2] = "Failed";
		return {
			status: "Unchanged",
			notes: [
				...notes,
				[
					"Skipped",
					e instanceof Error ? e.message : "Corrupt file",
					"Not inspected",
				],
			],
		};
	}
}
