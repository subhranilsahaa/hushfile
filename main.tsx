import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
	Files,
	Upload,
	ShieldCheck,
	FileText,
	Tags,
	X,
	Settings,
	ArrowDownToLine,
} from "lucide-react";
import "@fontsource/bricolage-grotesque/latin-700.css";
import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "./style.css";
import { zipSync } from "fflate";
import { Rename, safe } from "./Rename";
import "./extra.css";
import { names, base } from "./names";
type Row = {
	file: File;
	status: string;
	removable?: boolean;
	removeMarks?: boolean;
	patterns?: boolean;
	supportsPatterns?: boolean;
	removeCredential?: boolean;
	notes?: string[][];
	out?: Uint8Array;
	rename?: string;
};
function save(data: Uint8Array, name: string) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([new Uint8Array(data)]));
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const pages = {
	"How it works":
		"Share the file, not your details. Choose files and review the hidden details. Clean files creates separate copies. Expand a finding to see its value. Check partial results before sharing. Press A to add or Delete to remove a selection.",
	Formats:
		"Word (.docx, .doc) and PDF · JPEG, PNG, WebP · XLSX, PPTX, ODT, ODS, ODP, EPUB, SVG. PDF and DOCX support removal of a single recognized document-level Content Credential. Select the file, open Content Credentials options and confirm removal for that copy. Legacy DOC is inspection only. Other digital signatures, encryption and unsupported layouts block export.",
	Privacy:
		"Files stay in browser memory. No uploads, accounts or analytics. Close this tab to clear the queue. Only your filename suggestion preference is saved.",
};
function PatternOption({
	row,
	busy,
	update,
}: {
	row: Row;
	busy: boolean;
	update: () => void;
}) {
	if (
		!row.supportsPatterns ||
		row.out ||
		!(row.status === "Ready" || row.removable)
	)
		return null;
	return (
		<div className="pattern-option">
			<label>
				<input
					type="checkbox"
					disabled={busy}
					checked={!!row.patterns}
					onChange={(e) => {
						row.patterns = e.target.checked;
						update();
					}}
				/>{" "}
				Reduce hidden patterns in content
			</label>
			<p>
				Changes low color bits in supported images and normalizes small type and
				spacing differences in PDF or DOCX. Colors, line breaks and text may
				change. Review the copy. Some signals can remain.
			</p>
		</div>
	);
}
function App() {
	const [rows, set] = useState<Row[]>([]),
		[idx, pick] = useState(0),
		[sheet, show] = useState(false),
		[msg, say] = useState(""),
		[page, open] = useState(""),
		[busy, lock] = useState(false);
	const [hidden, hide] = useState(false),
		[manual, rename] = useState(false),
		[off, disable] = useState(() => {
			try {
				return localStorage.getItem("dismiss") === "1";
			} catch {
				return false;
			}
		});
	function preference(flag: boolean) {
		disable(flag);
		try {
			localStorage.setItem("dismiss", flag ? "1" : "0");
		} catch {}
	}
	const files = rows.map((x) => x.file.name),
		current = rows.map((x) => x.rename ?? base(x.file.name)),
		valid = current.every(safe);
	const input = useRef<HTMLInputElement>(null),
		r = rows[idx],
		outputs = names(
			rows.map((x) => x.file.name),
			rows.map((x) => x.rename ?? base(x.file.name)),
		);
	function remove(i: number) {
		if (busy) return;
		set(rows.filter((_, j) => i !== j));
		pick(0);
		show(false);
	}
	useEffect(() => {
		document.ondragover = (e) => e.preventDefault();
		document.ondrop = (e) => {
			e.preventDefault();
			if (e.dataTransfer) add([...e.dataTransfer.files]);
		};
		document.onkeydown = (e) => {
			if (e.key === "Escape") {
				show(false);
				open("");
			}
			if (
				e.target instanceof HTMLInputElement ||
				e.ctrlKey ||
				e.metaKey ||
				page
			)
				return;
			if (e.key === "a") input.current?.click();
			if (e.key === "Delete") remove(idx);
		};
	});
	async function run(list: Row[], clean = false) {
		lock(true);
		for (const x of list.filter(
			(x) => x.status === (clean ? "Ready" : "Reading"),
		)) {
			x.status = clean ? "Cleaning" : "Reading";
			set([...list]);
			await new Promise<void>((done) => {
				const w = new Worker(new URL("./worker.ts", import.meta.url), {
					type: "module",
				});
				function finish(result: Partial<Row>) {
					clearTimeout(timer);
					Object.assign(x, result);
					w.terminate();
					set([...list]);
					done();
				}
				const timer = setTimeout(
					() => finish({ status: "Skipped · Processing limit reached" }),
					45000,
				);
				w.onmessage = (e) => finish(e.data);
				w.onerror = () => finish({ status: "Failed · Try a smaller copy" });
				w.postMessage({
					file: x.file,
					clean,
					removeCredential: x.removeCredential,
					removeMarks: x.removeMarks !== false,
					patterns: x.patterns === true,
				});
			});
		}
		lock(false);
	}
	function add(files: File[]) {
		if (busy || files.length + rows.length > 20) {
			say("Wait for reading to finish and keep the queue under 21 files.");
			return;
		}
		if (!files.length) return;
		if (!rows.length) {
			hide(false);
			rename(false);
		}
		say("");
		pick(rows.length);
		run([
			...rows,
			...files.map((file) => ({
				file,
				status: file.size > 50000000 ? "Too large · 50 MB maximum" : "Reading",
			})),
		]);
	}
	const ready = rows.some((x) => x.status === "Ready"),
		any = rows.some((x) => x.out);
	return (
		<>
			<header>
				<nav>
					<a href="#" onClick={() => open("")}>
						<img
							width="155"
							height="45"
							src="./hushfile-logo.svg"
							alt="Hushfile"
						/>
					</a>
					{Object.keys(pages).map((p) => (
						<button key={p} onClick={() => open(p)}>
							{p}
						</button>
					))}
					<button aria-label="Settings" onClick={() => open("Settings")}>
						<Settings size={19} />
					</button>
				</nav>
			</header>
			{page ? (
				<article>
					<button onClick={() => open("")}>← Back to files</button>
					<h1>{page}</h1>
					{page === "Settings" ? (
						<label>
							<input
								type="checkbox"
								checked={!off}
								onChange={() => {
									preference(!off);
									hide(false);
								}}
							/>{" "}
							Suggest download names
						</label>
					) : (
						pages[page as keyof typeof pages]
					)}
				</article>
			) : (
				<main
					className={
						rows.some((x) => x.status === "Cleaning") ? "cleaning" : ""
					}
				>
					<section>
						<div className="drop">
							<input
								hidden
								multiple
								type="file"
								ref={input}
								accept=".docx,.doc,.pdf,.jpg,.jpeg,.png,.webp,.xlsx,.pptx,.odt,.ods,.odp,.epub,.svg"
								onChange={(e) => {
									add([...(e.target.files ?? [])]);
									e.target.value = "";
								}}
							/>
							<svg
								width="124"
								height="104"
								viewBox="0 0 124 104"
								aria-hidden="true"
								stroke="currentColor"
								strokeWidth="2"
								strokeLinejoin="round"
								fill="white"
							>
								<g transform="rotate(-10 55 50)">
									<path d="M25 9H71L89 27V92H25Z" />
									<path
										d="M71 9V27H89M37 40H73M37 50H67M37 60H55"
										fill="none"
									/>
								</g>
								<path d="M82 37Q118 11 94 64" fill="none" />
								<path fill="#F2C14E" d="M85 51L108 61L110 76L77 98L60 74Z" />
								<circle cx="94" cy="65" r="4" />
							</svg>
							<h1>Drop files here</h1>
							<p>Word, PDF, images and more</p>
							<button
								className="primary"
								disabled={busy}
								onClick={() => input.current?.click()}
							>
								<Upload size={20} />
								Choose files
							</button>
							<small>Up to 20 files · 50 MB each</small>
						</div>
						<div className="line">
							<h2>
								File queue <b>{rows.length}</b>
							</h2>
							{rows.length > 0 && (
								<button
									disabled={busy}
									onClick={() => {
										set([]);
										pick(0);
									}}
								>
									Clear all
								</button>
							)}
						</div>
						<div aria-live="polite">
							{msg}
							{!rows.length && (
								<div className="empty">
									<Files /> Your queue is empty
								</div>
							)}
							{rows.map((x, i) => (
								<div
									key={x.file.name + i}
									className={"line row " + (idx === i ? "active" : "")}
								>
									<button
										onClick={() => {
											pick(i);
											show(true);
										}}
									>
										<FileText />
										{x.file.name}
									</button>
									{x.status}
									<button
										disabled={busy}
										aria-label="Remove"
										onClick={() => remove(i)}
									>
										<X />
									</button>
								</div>
							))}
						</div>
						{rows.length > 0 && !busy && (
							<>
								<button onClick={() => rename(true)}>Rename downloads</button>
								{!valid && <p>Choose safe download names before exporting.</p>}
								{(manual || (!off && !hidden)) && (
									<Rename
										key={String(manual) + JSON.stringify(files)}
										manual={manual}
										files={files}
										current={current}
										apply={(a) => {
											set(rows.map((x, i) => ({ ...x, rename: a[i] })));
											rename(false);
											hide(true);
										}}
										close={(forever) => {
											if (forever) preference(true);
											hide(true);
											rename(false);
										}}
									/>
								)}
							</>
						)}
						<div className="bar">
							<button
								className="primary"
								disabled={busy || (!ready && (!any || !valid))}
								onClick={() =>
									ready
										? run(rows, true)
										: save(
												zipSync(
													Object.fromEntries(
														rows.flatMap((x, i) =>
															x.out ? [[outputs[i], x.out]] : [],
														),
													),
												),
												"hushfile.zip",
											)
								}
							>
								{ready || !any ? "Clean files" : "Download ZIP"}
								<ArrowDownToLine size={18} />
							</button>
						</div>
					</section>
					<aside key={idx} className={sheet ? "shown" : ""}>
						<div className="line">
							<h2>File details</h2>
							<button
								className="close"
								onClick={() => show(false)}
								aria-label="Close"
							>
								<X />
							</button>
						</div>
						{!r ? (
							<div className="placeholder">
								<Tags size={42} strokeWidth={1.4} />
								<h3>No file selected</h3>Choose a file to see what it reveals.
							</div>
						) : (
							<>
								<h3>{r.file.name}</h3>
								<p>{r.status}</p>
								{r.notes?.[0]?.[0] === "Skipped" && <p>{r.notes[0][1]}</p>}
								{r.status === "Ready" && <p>Clean document metadata</p>}
								{!r.out &&
									(r.status === "Ready" || r.removable) &&
									r.notes?.some((n) =>
										n[0].startsWith("Hidden watermark · "),
									) && (
										<label>
											<input
												type="checkbox"
												disabled={busy}
												checked={r.removeMarks !== false}
												onChange={(e) => {
													r.removeMarks = e.target.checked;
													set([...rows]);
												}}
											/>{" "}
											Remove detected hidden watermarks
										</label>
									)}
								<PatternOption
									row={r}
									busy={busy}
									update={() => set([...rows])}
								/>
								<p>{outputs[idx]}</p>
								{r.notes?.map(([label, value, state], i) => (
									<details key={label + i}>
										<summary>
											{label} · {state}
										</summary>
										{value}
									</details>
								))}
								{r.out && valid && (
									<button
										className="primary"
										onClick={() => r.out && save(r.out, outputs[idx])}
									>
										Download {outputs[idx]}
									</button>
								)}
							</>
						)}
						{r && (
							<details open={r.removable}>
								<summary>Content Credentials options</summary>
								{r.removable ? (
									<fieldset disabled={busy}>
										<legend>Embedded provenance</legend>
										<label>
											<input
												type="radio"
												name="credentials"
												checked={!r.removeCredential}
												onChange={() => {
													r.removeCredential = false;
													r.status = "Unchanged";
													set([...rows]);
												}}
											/>{" "}
											Keep existing credentials
										</label>
										<label>
											<input
												type="radio"
												name="credentials"
												checked={!!r.removeCredential}
												onChange={() => {
													if (
														window.confirm(
															"Remove embedded Content Credentials from the exported copy of " +
																r.file.name +
																"? The copy will lose its embedded provenance. External copies, records and watermarks may remain. The original stays untouched.",
														)
													) {
														r.removeCredential = true;
														r.status = "Ready";
														set([...rows]);
														show(false);
													}
												}}
											/>{" "}
											Remove embedded C2PA manifest
										</label>
										<p>
											Applies only to this file. Choose Clean files to create
											the copy.
										</p>
									</fieldset>
								) : (
									<p>
										{r.notes?.some((n) => n[0] === "Export verification")
											? "Embedded credentials removed from the copy."
											: r.notes?.some((n) => n[0] === "Content Credentials")
												? "Removal unavailable. Review the inspection results."
												: "No removable credentials identified."}
									</p>
								)}
								<p>Custom signing is unavailable.</p>
								<button
									onClick={() =>
										save(
											new TextEncoder().encode(
												JSON.stringify(
													{
														draft: true,
														title: base(r.file.name),
														creator: "",
														rights: "",
														tool: "Hushfile",
													},
													null,
													2,
												),
											),
											"unsigned-draft.json",
										)
									}
								>
									Download unsigned draft JSON
								</button>
							</details>
						)}
					</aside>
				</main>
			)}
			<footer>
				<strong>
					<ShieldCheck /> Processed on this device
				</strong>
				Removes known metadata and supported hidden watermark fields. Visible
				marks and undetected signals may remain. The document itself may still
				reveal where it came from.
			</footer>
		</>
	);
}
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
