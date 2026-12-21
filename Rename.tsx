import { useState } from "react";
import { names, base, suggest } from "./names";
export function safe(s: string) {
	return (
		!!s.trim() &&
		s.length <= 180 &&
		!/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]|[. ]$/.test(s) &&
		!/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)
	);
}
export function Rename({
	files,
	current,
	apply,
	close,
	manual = false,
}: {
	files: string[];
	current: string[];
	apply: (arr: string[]) => void;
	close: (forever: boolean) => void;
	manual?: boolean;
}) {
	const [sep, choose] = useState(manual ? "" : " "),
		[custom, edit] = useState(current),
		[skip, toggle] = useState<number[]>([]);
	const eligible = files.map(
		(f, i) => manual || (base(f) !== suggest(f) && current[i] === base(f)),
	);
	const next = files.map((f, i) =>
		!eligible[i] || skip.includes(i)
			? current[i]
			: sep
				? suggest(f, sep)
				: custom[i],
	);
	const before = names(files, current),
		after = names(files, next);
	if (!eligible.some(Boolean)) return null;
	return (
		<div className="recs">
			<h3>{manual ? "Rename downloads" : "Recommendations"}</h3>
			{sep
				? "Replace underscores with " +
					(sep === " " ? "spaces" : "hyphens") +
					" in your download?"
				: "Use custom names for your download?"}
			<select
				aria-label="Separator"
				value={sep}
				onChange={(e) => choose(e.target.value)}
			>
				<option value=" ">Spaces</option>
				<option value="-">Hyphens</option>
				<option value="">Custom</option>
			</select>
			{files.map(
				(f, i) =>
					eligible[i] && (
						<div key={f + i}>
							<label>
								<input
									type="checkbox"
									checked={!skip.includes(i)}
									onChange={() =>
										toggle(
											skip.includes(i)
												? skip.filter((j) => j !== i)
												: [...skip, i],
										)
									}
								/>{" "}
								{before[i]} → {after[i]}
							</label>
							{!sep && (
								<input
									aria-label={"Base name " + (i + 1)}
									value={custom[i]}
									onChange={(e) =>
										edit(custom.map((x, j) => (i === j ? e.target.value : x)))
									}
								/>
							)}
							{!safe(next[i]) && <p>Choose a shorter, valid file name.</p>}
						</div>
					),
			)}
			<div className="actions">
				<button
					className="primary"
					disabled={!next.every(safe)}
					onClick={() => apply(next)}
				>
					Apply rename
				</button>
				<button onClick={() => close(false)}>Keep names</button>
				{!manual && (
					<button onClick={() => close(true)}>Don't show again</button>
				)}
			</div>
		</div>
	);
}
