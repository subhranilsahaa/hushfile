import { useId } from "react";
import { Button, Dialog } from "./ui";
import { ChevronRight } from "lucide-react";
import { Limitation } from "./home";
const topics = {
	"How it works": [
		[
			"Add files",
			"Choose up to 20 files, each 50 MB or smaller. Press A to open the picker or drop files anywhere on the page.",
		],
		[
			"Review the findings",
			"Select a row to inspect it. Show values reveals private details. Content Credentials are kept by default, so those files are skipped unless you confirm removal on a copy.",
		],
		[
			"Save the copies",
			"Download saves a single copy in its original format. For multiple copies, download all as a ZIP or select a file to save it individually. Partial means some areas remain unverified. Delete removes the selected row.",
		],
	],
	Formats: [
		[
			"Word and PDF",
			"DOCX and PDF support metadata cleaning and selected hidden watermark fields. Legacy DOC is inspection only. Save a separate DOCX copy in Word to clean it.",
		],
		[
			"Images",
			"JPG, PNG, WebP and SVG have different metadata coverage. Pixel changes require the separate content option.",
		],
		[
			"Other documents",
			"XLSX, PPTX, ODT, ODS, ODP and EPUB support selected property cleanup. Review partial results in the source app.",
		],
		[
			"Limitations",
			"Encrypted files, other digital signatures, unsupported layouts, audio and video are skipped. Some embedded objects cannot be inspected.",
		],
	],
	Privacy: [
		[
			"On this device",
			"Files are processed in browser workers. No file uploads, analytics, external fonts or remote credential checks.",
		],
		[
			"Your choices",
			"Only appearance and filename suggestion preferences are stored in this browser. Removing a file drops it from the queue. Reload to clear this session.",
		],
		[
			"Before sharing",
			"Downloads are separate copies. Optional content cleanup can change colors and spacing. Removing credentials cannot erase remote records.",
		],
	],
};
export function InfoDialog({
	page,
	open,
	theme,
	setTheme,
	off,
	toggle,
}: {
	page: string;
	open: (p: string) => void;
	theme: string;
	setTheme: (v: string) => void;
	off: boolean;
	toggle: () => void;
}) {
	const id = useId();
	return (
		<Dialog title={page} close={() => open("")} className="help">
			{page === "Menu" ? (
				Object.keys(topics).map((item) => (
					<Button key={item} onClick={() => open(item)}>
						{item}
						<ChevronRight size={16} />
					</Button>
				))
			) : page === "Settings" ? (
				<>
					<label htmlFor={id}>Appearance</label>
					<select
						id={id}
						value={theme}
						onChange={(e) => setTheme(e.target.value)}
					>
						<option value="system">Use system theme</option>
						<option value="light">Light</option>
						<option value="dark">Dark</option>
					</select>
					<label>
						<input type="checkbox" checked={!off} onChange={toggle} />
						Suggest download names
					</label>
					<Button onClick={() => open("")}>← Back to files</Button>
				</>
			) : (
				<>
					{topics[page as keyof typeof topics].map(([name, body]) => (
						<section key={name}>
							<h3>{name}</h3>
							<p>{body}</p>
						</section>
					))}
					<Limitation />
				</>
			)}
		</Dialog>
	);
}
