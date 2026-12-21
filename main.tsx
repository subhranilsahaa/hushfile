import { InfoDialog } from "./info";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/manrope";
import "@fontsource-variable/jetbrains-mono";
import "./foundation.css";
import "./home.css";
import { Empty, Header } from "./home";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { zipSync } from "fflate";
import {
	Download,
	ShieldCheck,
	Trash2,
	Sparkles,
	ChevronRight,
} from "lucide-react";
import { Button, Dialog, Toast, Card, Badge } from "./ui";
import { Limitation, Drop } from "./home";
import { QueueRow, Details, save, type Row } from "./report";
import { names, base } from "./names";
import { Rename, safe } from "./Rename";
import "./workspace.css";
function App() {
	const [rows, set] = useState<Row[]>([]),
		[idx, pick] = useState(0),
		[sheet, show] = useState(false),
		[msg, say] = useState(""),
		[page, open] = useState(""),
		nextId = useRef(0);
	const active = rows.find(
		(x) => x.status === "Reading" || x.status === "Cleaning",
	);
	const busy = !!active;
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
		valid = current.every((name, i) => !rows[i].out || safe(name));
	const input = useRef<HTMLInputElement>(null),
		r = rows[idx],
		outputs = names(
			rows.map((x) => x.file.name),
			rows.map((x) => x.rename ?? base(x.file.name)),
		);
	function remove(i: number) {
		say("");
		set((prev) => prev.filter((_, j) => j !== i));
		pick((prev) =>
			Math.max(0, prev > i ? prev - 1 : Math.min(prev, rows.length - 2)),
		);
		show(false);
	}
	useEffect(() => {
		if (!active) return;
		const clean = active.status === "Cleaning";
		const w = new Worker(new URL("./worker.ts", import.meta.url), {
			type: "module",
		});
		let done = false;
		function finish(result: Partial<Row>) {
			if (done) return;
			done = true;
			clearTimeout(timer);
			w.terminate();
			set((prev) =>
				prev.map((x) => (x.id === active?.id ? { ...x, ...result } : x)),
			);
		}
		const timer = setTimeout(
			() => finish({ status: "Skipped · Processing limit reached" }),
			45000,
		);
		w.onerror = () => finish({ status: "Failed · Try a smaller copy" });
		w.onmessageerror = () =>
			finish({ status: "Failed · Could not read the result" });
		w.onmessage = (e) => finish(e.data);
		w.postMessage({
			file: active.file,
			clean,
			removeCredential: active.removeCredential,
			removeMarks: active.removeMarks !== false,
			patterns: active.patterns === true,
		});
		return () => {
			done = true;
			clearTimeout(timer);
			w.terminate();
		};
	}, [active]);
	function cleanReady() {
		set((prev) =>
			prev.map((x) =>
				x.status === "Ready" ? { ...x, status: "Cleaning" } : x,
			),
		);
	}
	function add(files: File[]) {
		if (files.length + rows.length > 20) {
			say("The queue holds 20 files. Remove a file or choose a smaller batch.");
			return;
		}
		if (!files.length) return;
		if (!rows.length) {
			hide(false);
			rename(false);
		}
		say("");
		pick(rows.length);
		requestAnimationFrame(() => {
			const list = document.querySelector(".queue-list");
			if (list) list.scrollTop = rows.length ? list.scrollHeight : 0;
		});
		const additions = files.map((file) => ({
			id: ++nextId.current,
			file,
			status: file.size > 50000000 ? "Too large · 50 MB maximum" : "Reading",
		}));
		set((prev) => [...prev, ...additions]);
	}
	const [drag, highlight] = useState(false);
	const [theme, changeTheme] = useState(() => {
		try {
			return localStorage.getItem("theme") || "system";
		} catch {
			return "system";
		}
	});
	const systemDark = useMedia("(prefers-color-scheme:dark)");
	const mobile = useMedia("(max-width:767px)");
	const dark = theme === "dark" || (theme === "system" && systemDark);
	useLayoutEffect(() => {
		document.documentElement.dataset.theme = dark ? "dark" : "light";
	}, [dark]);
	useEffect(() => {
		if (!mobile) show(false);
	}, [mobile]);
	function choose() {
		input.current?.click();
	}
	function inspect(i: number) {
		pick(i);
		if (mobile) show(true);
		else {
			document.querySelector(".details-panel")?.scrollTo(0, 0);
			if (
				(document.querySelector(".workspace")?.getBoundingClientRect().top ??
					0) < 0
			)
				window.scrollTo(0, 0);
		}
	}
	useEffect(() => {
		const onDrag = (e: DragEvent) => {
			e.preventDefault();
			if (!sheet && !page) {
				highlight(true);
				if (rows.length)
					document
						.querySelector(".compact")
						?.scrollIntoView({ block: "nearest" });
			}
		};
		const onLeave = (e: DragEvent) => {
			if (!e.relatedTarget) highlight(false);
		};
		const onDrop = (e: DragEvent) => {
			e.preventDefault();
			highlight(false);
			if (!sheet && !page && e.dataTransfer) add([...e.dataTransfer.files]);
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") highlight(false);
			if (
				sheet ||
				page ||
				e.ctrlKey ||
				e.metaKey ||
				e.altKey ||
				e.target instanceof HTMLInputElement ||
				e.target instanceof HTMLSelectElement
			)
				return;
			if (e.key === "a") choose();
			if (e.key === "Delete" && r) remove(idx);
		};
		window.addEventListener("dragover", onDrag);
		window.addEventListener("dragenter", onDrag);
		window.addEventListener("dragleave", onLeave);
		window.addEventListener("drop", onDrop);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("dragover", onDrag);
			window.removeEventListener("dragenter", onDrag);
			window.removeEventListener("dragleave", onLeave);
			window.removeEventListener("drop", onDrop);
			window.removeEventListener("keydown", onKey);
		};
	});
	const ready = rows.filter((x) => x.status === "Ready").length;
	const copies = rows.flatMap((row, i) =>
		row.out ? [[outputs[i], row.out] as const] : [],
	);
	const done = copies.length;
	const review =
		r?.removable && !r.removeCredential
			? idx
			: rows.findIndex((x) => x.removable && !x.removeCredential);
	const pending = rows.filter(
		(x) => x.status === "Reading" || x.status === "Cleaning",
	).length;
	const details = r && (
		<Details
			key={r.id}
			row={r}
			valid={safe(current[idx])}
			output={outputs[idx]}
			running={active === r}
			close={() => show(false)}
			update={(change) =>
				set((prev) =>
					prev.map((x) => (x.id === r.id ? { ...x, ...change } : x)),
				)
			}
		/>
	);
	const progress = active
		? (active.status === "Reading" ? "Scanning" : "Cleaning") +
			" · " +
			pending +
			" left"
		: ready
			? ready + " ready to clean"
			: done
				? done === 1
					? "1 copy available"
					: done + " copies available"
				: "Review your files";
	function download() {
		if (copies.length === 1) {
			const [name, bytes] = copies[0];
			save(bytes, name);
		} else if (copies.length > 1) {
			save(zipSync(Object.fromEntries(copies)), "hushfile.zip");
		}
	}
	return (
		<>
			<Header open={open} dark={dark} />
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
			{!rows.length ? (
				<Empty open={open} choose={choose} drag={drag} />
			) : (
				<>
					<main className="workspace wrap">
						<h1 className="sr-only">Review and clean files</h1>
						<section className="queue" aria-label="Files">
							<div className="line queue-head">
								<h2>
									File queue <Badge>{rows.length}</Badge>
								</h2>
								<Button
									onClick={() => {
										set([]);
										pick(0);
										show(false);
										say("");
										rename(false);
									}}
								>
									<Trash2 size={16} />
									Clear all
								</Button>
							</div>
							<div className="queue-list">
								{rows.map((x, i) => (
									<QueueRow
										key={x.id}
										row={x}
										selected={idx === i}
										running={active === x}
										choose={() => inspect(i)}
										remove={() => remove(i)}
									/>
								))}
							</div>
							<Drop compact drag={drag} choose={choose} />
							<div className="line limits">
								<span>{rows.length} of 20 · 50 MB each</span>
								<Button disabled={busy} onClick={() => rename(true)}>
									Rename downloads
								</Button>
							</div>
							{!valid && (
								<p className="error">
									Choose Rename downloads to fix an invalid output name.
								</p>
							)}
							{!busy && (manual || (!off && !hidden)) && (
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
							<Limitation />
						</section>
						{!mobile && <Card className="details-panel">{details}</Card>}
					</main>
					{mobile && sheet && (
						<Dialog
							className="sheet"
							title="File details"
							close={() => show(false)}
						>
							{details}
						</Dialog>
					)}
					<div className="bar">
						<div className="wrap line">
							<div
								className={"progress" + (busy ? " processing" : "")}
								role="status"
								aria-live="polite"
							>
								<ShieldCheck size={20} />
								<span>{progress}</span>
								<span className="desktop muted">Processed on this device</span>
							</div>
							{busy ? (
								<Button variant="secondary" loading>
									{progress}
								</Button>
							) : ready ? (
								<Button variant="primary" onClick={cleanReady}>
									<Sparkles size={18} />
									{ready === 1 ? "Clean file" : "Clean " + ready + " files"}
								</Button>
							) : done ? (
								<Button variant="primary" disabled={!valid} onClick={download}>
									<Download size={20} />
									{done > 1 ? "Download all (ZIP)" : "Download"}
								</Button>
							) : review >= 0 ? (
								<Button variant="primary" onClick={() => inspect(review)}>
									Review credentials
									<ChevronRight size={18} />
								</Button>
							) : (
								<Button variant="secondary" onClick={() => inspect(idx)}>
									Review file
									<ChevronRight size={18} />
								</Button>
							)}
						</div>
					</div>
				</>
			)}
			{msg && <Toast close={() => say("")}>{msg}</Toast>}
			{page && (
				<InfoDialog
					key={page}
					page={page}
					open={open}
					theme={theme}
					setTheme={(v) => {
						changeTheme(v);
						try {
							localStorage.setItem("theme", v);
						} catch {}
					}}
					off={off}
					toggle={() => {
						preference(!off);
						hide(false);
					}}
				/>
			)}
		</>
	);
}
function useMedia(query: string) {
	const [matches, update] = useState(() => window.matchMedia(query).matches);
	useEffect(() => {
		const media = window.matchMedia(query);
		function sync() {
			update(media.matches);
		}
		media.addEventListener("change", sync);
		sync();
		return () => media.removeEventListener("change", sync);
	}, [query]);
	return matches;
}
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
