export const base = (s: string) => s.replace(/\.[^.]+$/, "");
export const suggest = (s: string, sep = " ") =>
	base(s).replace(/(?<=[\p{L}\d])_+(?=[\p{L}\d])/gu, sep);
export function names(files: string[], changes: string[]) {
	const seen = new Set<string>();
	return files.map((f, i) => {
		const b = changes[i] ?? base(f),
			ext = f.slice(base(f).length);
		let n = b + "-clean" + ext,
			k = 2;
		while (seen.has(n.toLowerCase())) n = b + "-clean (" + k++ + ")" + ext;
		seen.add(n.toLowerCase());
		return n;
	});
}
