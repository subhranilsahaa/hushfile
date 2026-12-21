import {
	FileLock2,
	ShieldCheck,
	Plus,
	Upload,
	Info,
	FilePlus2,
	ScanSearch,
	Download,
	Menu,
	Settings,
} from "lucide-react";
import { Button, IconButton, Badge } from "./ui";
export function Header({
	open,
	dark,
}: {
	open: (p: string) => void;
	dark: boolean;
}) {
	return (
		<header>
			<nav className="wrap line" aria-label="Main">
				<button className="brand" onClick={() => open("")}>
					<img
						width="132"
						height="36"
						src={
							dark
								? "./hushfile-logo-dark-bg.svg"
								: "./hushfile-logo-light-bg.svg"
						}
						alt="hushfile"
					/>
				</button>
				<div className="links">
					{["How it works", "Formats", "Privacy"].map((p) => (
						<Button key={p} onClick={() => open(p)}>
							{p}
						</Button>
					))}
				</div>
				<IconButton label="Settings" onClick={() => open("Settings")}>
					<Settings size={20} />
				</IconButton>
				<IconButton className="menu" label="Menu" onClick={() => open("Menu")}>
					<Menu size={22} />
				</IconButton>
			</nav>
		</header>
	);
}
export function Drop({
	choose,
	drag,
	compact = false,
}: {
	choose: () => void;
	drag: boolean;
	compact?: boolean;
}) {
	return (
		<button
			className={"drop " + (compact ? "compact " : "") + (drag ? "drag" : "")}
			onClick={choose}
		>
			{compact ? (
				<>
					<Plus size={20} />
					{drag ? "Release to add" : "Add more"}
				</>
			) : (
				<>
					<span className="paper-stack" aria-hidden="true">
						<FileLock2 size={76} strokeWidth={1.25} />
					</span>
					{drag ? (
						<span className="drop-title">Release to add</span>
					) : (
						<span className="drop-title desktop">Drop files here</span>
					)}
					<span className="primary">
						<Upload size={20} />
						Choose files
					</span>
					<span className="limits">Up to 20 files · 50 MB each</span>
				</>
			)}
		</button>
	);
}
export function Limitation() {
	return (
		<p className="limit-note">
			<Info size={18} />
			Visible marks, undetected signals and the content itself can still reveal
			where a file came from.
		</p>
	);
}
export function Empty({
	choose,
	drag,
	open,
}: {
	choose: () => void;
	drag: boolean;
	open: (page: string) => void;
}) {
	return (
		<main className="intro">
			<h1>Clean a file before you share it.</h1>
			<p className="lead">
				Remove hidden metadata.{" "}
				<span>
					<ShieldCheck size={18} />
					Your files never leave this device.
				</span>
			</p>
			<Drop choose={choose} drag={drag} />
			<div className="formats">
				{["DOCX", "PDF", "JPG", "PNG", "WebP", "XLSX", "PPTX"].map((x) => (
					<Badge key={x}>{x}</Badge>
				))}
				<Button onClick={() => open("Formats")}>All formats</Button>
			</div>
			<ol className="steps">
				{[
					[FilePlus2, "Add", "Choose your files."],
					[ScanSearch, "Review", "See what they reveal."],
					[Download, "Download", "Save cleaned copies."],
				].map(([Icon, title, sub]) => (
					<li key={String(title)}>
						<Icon size={22} />
						<div>
							<strong>{String(title)}</strong>
							<p>{String(sub)}</p>
						</div>
					</li>
				))}
			</ol>
			<Limitation />
		</main>
	);
}
