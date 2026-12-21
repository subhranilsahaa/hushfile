import { useState } from "react";
import {
	FileText,
	FileImage,
	FileSpreadsheet,
	File,
	UserRound,
	MapPin,
	Monitor,
	CalendarDays,
	Layers,
	ChevronDown,
	Eye,
	EyeOff,
	Download,
	AlertCircle,
	ShieldCheck,
	X,
	FileCheck2,
} from "lucide-react";
import { Badge, Button, IconButton } from "./ui";
import { base } from "./names";
export type Row = {
	file: File;
	id: number;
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
export function save(data: Uint8Array, name: string) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(new Blob([new Uint8Array(data)]));
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function size(n: number) {
	return n < 1000
		? n + " B"
		: n < 1000000
			? (n / 1000).toFixed(1) + " KB"
			: (n / 1000000).toFixed(1) + " MB";
}
const groups = [
	"Identity",
	"Location",
	"Device and software",
	"Dates",
	"Hidden content",
];
const icons = [UserRound, MapPin, Monitor, CalendarDays, Layers];
function group(k: string) {
	if (/gps|latitude|longitude|location/i.test(k)) return 1;
	if (/lastmodifiedby/i.test(k)) return 0;
	if (/date|time|created|modified|printed/i.test(k)) return 3;
	if (/^Info \/ Creator$/i.test(k)) return 2;
	if (
		/creator|author|company|manager|lastmodifiedby|owner|artist|identity|user|contributor|account/i.test(
			k,
		)
	)
		return 0;
	if (
		/application|software|generator|producer|version|make|camera|lens|serial|device|model/i.test(
			k,
		)
	)
		return 2;
	return 4;
}
function findings(r: Row) {
	return (r.notes ?? []).filter(
		([label, value]) =>
			!!value &&
			![
				"Coverage",
				"Skipped",
				"Removal unavailable",
				"Export verification",
				"Signer trust",
				"Integrity results",
				"Content cleanup",
			].includes(label),
	);
}
function problem(r: Row) {
	return (
		r.notes?.find(
			([k, , v]) =>
				k === "Removal unavailable" || k === "Skipped" || v === "Unverifiable",
		)?.[1] ??
		(/^(Failed|Skipped|Too large|Unsupported)/.test(r.status) ? r.status : "")
	);
}
function amount(n: number, unit: string) {
	return n + " " + unit + (n === 1 ? "" : "s");
}
export function QueueRow({
	row: r,
	selected,
	choose,
	remove,
	running,
}: {
	row: Row;
	selected: boolean;
	choose: () => void;
	remove: () => void;
	running: boolean;
}) {
	const name = r.file.name;
	const Icon = /\.(jpg|jpeg|png|webp|svg)$/i.test(name)
		? FileImage
		: /\.(xlsx|ods)$/i.test(name)
			? FileSpreadsheet
			: /\.(pdf|docx?|odt)$/i.test(name)
				? FileText
				: File;
	const problemText = problem(r);
	const count = findings(r).length;
	const working = r.status === "Reading" || r.status === "Cleaning";
	const status = working
		? running
			? r.status === "Reading"
				? "Scanning"
				: "Cleaning"
			: "Queued"
		: r.out
			? "Copy available · Partial"
			: r.removable && !r.removeCredential
				? "Unchanged · Review credentials"
				: problemText
					? /unsupported|legacy|DOC inspection/i.test(problemText)
						? "Unsupported"
						: r.status.startsWith("Too large")
							? "Too large"
							: "Failed"
					: r.status === "Ready" && count
						? "Ready · " + amount(count, "finding")
						: r.status;
	const cut = name.length > 16 ? Array.from(name).slice(-9).join("") : "";
	return (
		<div className={"row" + (selected ? " active" : "")}>
			<button
				className="select-file"
				aria-pressed={selected}
				title={name}
				onClick={choose}
			>
				<Icon size={24} />
				<span className="filename">
					<span>{cut ? name.slice(0, -cut.length) : name}</span>
					{cut && <span>{cut}</span>}
				</span>
				<span className="file-state">
					<span>{size(r.file.size)}</span>
					<span
						className={
							r.out
								? "ok"
								: problemText
									? "error"
									: !working && count
										? "warn"
										: ""
						}
					>
						{status}
					</span>
				</span>
			</button>
			<IconButton
				label={"Remove " + name}
				className="remove-file"
				onClick={remove}
			>
				<X size={18} />
			</IconButton>
		</div>
	);
}
function Finding({
	note,
	reveal,
	after,
	removing,
	skip,
}: {
	skip: boolean;
	note: string[];
	reveal: boolean;
	after: boolean;
	removing: boolean;
}) {
	const [label, value, state] = note;
	const parts = label.split(" / ");
	const labelPart = parts.pop()?.replace(/^(dc|cp|dcterms|meta):/, "") ?? "";
	const title =
		(
			{
				ModDate: "Modified",
				CreationDate: "Created",
				lastModifiedBy: "Last editor",
				Annots: "Annotations",
				URI: "Link",
			} as Record<string, string>
		)[labelPart] ?? labelPart;
	const action = skip
		? "Kept"
		: state === "Found" || (label === "Content Credentials" && removing)
			? "Will remove"
			: state === "Retained"
				? "Kept"
				: state;
	const text = value.replace(/\0/g, "").trim();
	return (
		<div className="finding">
			<div>
				<strong>{title}</strong>
				{parts.length > 0 && <small>{parts.join(" / ")}</small>}
				<div className="mono">
					{after && <span>Before · </span>}
					{reveal ? text : "••••••••"}
				</div>
			</div>
			<span
				className={
					after && ["Normalized", "Removed"].includes(action) ? "ok" : "muted"
				}
			>
				{action}
			</span>
		</div>
	);
}
export function Details({
	row: r,
	output,
	update,
	close,
	valid,
	running,
}: {
	row: Row;
	output: string;
	update: (change: Partial<Row>) => void;
	close: () => void;
	valid: boolean;
	running: boolean;
}) {
	const [reveal, toggle] = useState(false);
	const notes = findings(r),
		after = !!r.out,
		error = problem(r),
		working = r.status === "Reading" || r.status === "Cleaning";
	const removed = notes.filter((n) => n[2] === "Removed").length;
	const options = !working && !after && (r.status === "Ready" || r.removable);
	const result = r.notes?.find((n) => n[0] === "Export verification");
	const summary = working
		? running
			? r.status === "Reading"
				? "Scanning file…"
				: "Cleaning copy…"
			: "Waiting in queue"
		: after
			? removed +
				" removed · " +
				notes.filter((n) => n[2] === "Retained").length +
				" kept"
			: error
				? "No copy created"
				: notes.length === 0
					? "No supported metadata found"
					: notes.length === 1
						? "1 thing this file reveals"
						: notes.length + " things this file reveals";
	return (
		<aside aria-label="Selected file" className="report">
			<div className="line report-title">
				<h3>{r.file.name}</h3>
				<Badge>{size(r.file.size)}</Badge>
			</div>
			<div className="line summary">
				<h2>{summary}</h2>
				{!working && notes.length > 0 && (
					<Button onClick={() => toggle(!reveal)}>
						{reveal ? <EyeOff size={16} /> : <Eye size={16} />}
						{reveal ? "Hide values" : "Show values"}
					</Button>
				)}
			</div>
			{working && (
				<p className="muted">
					{running
						? "Processing locally on this device."
						: "Files are processed one at a time."}
				</p>
			)}
			{error && (
				<p className="notice error">
					<AlertCircle size={20} />
					{error}
				</p>
			)}
			{after && (
				<>
					<div className="notice">
						<FileCheck2 size={20} />
						<div>
							<strong>Partial coverage</strong>
							<p>
								Check remaining content before sharing. Some areas could not be
								fully inspected.
							</p>
						</div>
					</div>
					{valid && (
						<Button
							variant="secondary"
							className="download-file"
							onClick={() => r.out && save(r.out, output)}
						>
							<Download size={18} />
							Download {output}
						</Button>
					)}
				</>
			)}
			{result && <p className="verified">Export verification · {result[1]}</p>}
			{r.removable && !working && (
				<div className="credentials">
					<h3>
						<ShieldCheck size={20} />
						Content Credentials options
					</h3>
					<p>
						{r.removeCredential
							? "Removal confirmed for this copy. Choose Clean files to continue."
							: "Keeping credentials leaves this file unchanged. To clean a copy, select removal below."}
					</p>
					<label>
						<input
							type="radio"
							name="credentials"
							checked={!r.removeCredential}
							onChange={() =>
								update({ removeCredential: false, status: "Unchanged" })
							}
						/>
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
											"? The copy will lose its embedded provenance. External records and watermarks may remain. The original stays untouched.",
									)
								) {
									update({ removeCredential: true, status: "Ready" });
									close();
								}
							}}
						/>
						Remove embedded C2PA manifest
					</label>
				</div>
			)}
			{r.status === "Ready" && (
				<p className="planned">Planned name · {output}</p>
			)}
			{options && notes.some((n) => n[0].startsWith("Hidden watermark · ")) && (
				<label>
					<input
						type="checkbox"
						checked={r.removeMarks !== false}
						onChange={(e) => update({ removeMarks: e.target.checked })}
					/>
					Remove detected hidden watermarks
				</label>
			)}
			{options && r.supportsPatterns && (
				<div className="pattern-option">
					<label>
						<input
							type="checkbox"
							checked={!!r.patterns}
							onChange={(e) => update({ patterns: e.target.checked })}
						/>
						Reduce hidden patterns in content
					</label>
					<p>Can change colors, spacing and line breaks. Review the copy.</p>
				</div>
			)}
			{!working &&
				groups.map((title, i) => {
					const matches = notes.filter(([label]) => group(label) === i);
					const Icon = icons[i];
					return matches.length ? (
						<section className="group" key={title}>
							<h3>
								<Icon size={18} />
								{title}
								<Badge>{matches.length}</Badge>
							</h3>
							{matches.map((note, j) => (
								<Finding
									key={note[0] + j}
									skip={
										!after &&
										(r.status === "Unchanged" ||
											(r.removeMarks === false &&
												note[0].startsWith("Hidden watermark")))
									}
									note={note}
									reveal={reveal}
									after={after}
									removing={!!r.removeCredential}
								/>
							))}
						</section>
					) : null;
				})}
			{r.notes
				?.filter(([k]) =>
					["Signer trust", "Integrity results", "Content cleanup"].includes(k),
				)
				.map(([k, v]) => (
					<p className="meta" key={k}>
						{k} · {v}
					</p>
				))}
			{!working && (
				<details>
					<summary>
						Unsigned draft <ChevronDown size={16} />
					</summary>
					<p>
						Custom signing is unavailable. The draft contains the file title and
						empty credit and rights fields.
					</p>
					<Button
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
					</Button>
				</details>
			)}
		</aside>
	);
}
