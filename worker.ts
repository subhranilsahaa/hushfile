import { wordMime, isWord, removeWordStore } from "./documentCredentials";
import { withoutStore } from "./credentials";
import { handle, raw } from "./engine";
import { createC2pa, Reader, Context } from "@contentauth/c2pa-web";
import wasmSrc from "@contentauth/c2pa-web/resources/c2pa.wasm?url";
self.onmessage = async ({
	data: { file, clean, removeCredential, removeMarks = true, patterns = false },
}) => {
	const b = new Uint8Array(await file.arrayBuffer()),
		s = raw(b);
	if (
		!/\.(docx?|pdf|jpe?g|png|webp|pptx|xlsx|od[pts]|epub|svg)$/i.test(file.name)
	) {
		self.postMessage({
			status: "Unsupported",
			notes: [
				[
					"Skipped",
					"Use a supported extension. Audio and video are excluded.",
					"Not inspected",
				],
			],
		});
		return;
	}
	let word = false;
	if (s.startsWith("PK")) {
		try {
			word = isWord(b);
		} catch {
			self.postMessage({
				status: "Unchanged",
				notes: [["Skipped", "Unsafe or corrupt ZIP package.", "Failed"]],
			});
			return;
		}
	}
	const mime = word
		? wordMime
		: s.startsWith("%PDF-")
			? "application/pdf"
			: b[0] === 255
				? "image/jpeg"
				: b[0] === 137
					? "image/png"
					: s.startsWith("RIFF")
						? "image/webp"
						: /<svg\b/i.test(s.slice(0, 1000))
							? "image/svg+xml"
							: "";
	const supportsPatterns =
		word || mime === "application/pdf" || mime === "image/png";
	if (mime) {
		try {
			const sdk = await createC2pa({
				wasmSrc: new URL(wasmSrc, self.location.href).href,
			});
			try {
				const context = new Context({
					verify: {
						ocspFetch: false,
						remoteManifestFetch: false,
						verifyTrust: false,
						verifyAfterReading: true,
					},
				});
				const read = (blob: Blob) => Reader.fromBlob(sdk, mime, blob, context);
				const reader = await read(file);
				if (reader) {
					const data = await reader.json();
					const manifest = await reader.activeManifest();
					await reader.free();
					const errors =
						data.validation_results?.activeManifest?.failure ??
						data.validation_results?.active_manifest?.failure ??
						data.validation_status ??
						[];
					const invalid = errors.some(
						(item: { code: string }) =>
							item.code !== "signingCredential.untrusted",
					);
					const record = manifest as unknown as {
						claim_generator_info?: { name?: string }[];
						signature_info?: { common_name?: string; issuer?: string };
						assertions?: { data?: { actions?: { action?: string }[] } }[];
						title?: string;
					};
					const actions =
						record.assertions?.flatMap(
							(a) =>
								a.data?.actions?.map((item) =>
									item.action?.replace(/^c2pa\./, ""),
								) ?? [],
						) ?? [];
					const summary = [
						record.title && "Title · " + record.title,
						record.claim_generator_info?.[0]?.name &&
							"Tool · " + record.claim_generator_info[0].name,
						record.signature_info?.common_name &&
							"Signer · " + record.signature_info.common_name,
						record.signature_info?.issuer &&
							"Issuer · " + record.signature_info.issuer,
						actions.length && "Actions · " + actions.join(", "),
					]
						.filter(Boolean)
						.join("\n");
					const notes = [
						[
							"Content Credentials",
							summary || "An embedded manifest was found.",
							"Retained",
						],
						[
							"Integrity results",
							invalid
								? errors.map((e: { code: string }) => e.code).join(", ")
								: "The local reader reported no signature or content mismatch.",
							invalid ? "Invalid or inconclusive" : "Checked",
						],
						["Signer trust", "Trust not established offline.", "Unverified"],
					];
					try {
						if (invalid)
							throw Error("Credential validation failed. Keep the original.");
						const pdf = mime === "application/pdf";
						const candidate = word
							? removeWordStore(b)
							: pdf
								? b
								: withoutStore(b, mime);
						const confirmed = clean && removeCredential === true;
						const result = await handle(
							candidate,
							confirmed,
							pdf,
							removeMarks,
							patterns,
						);
						if (!confirmed) {
							self.postMessage({
								status: "Unchanged",
								supportsPatterns,
								removable: result.status === "Ready",
								notes: [...notes, ...result.notes],
							});
							return;
						}
						if (!result.out)
							throw Error("Metadata cleaning failed. No copy exported.");
						const check = await read(
							new Blob([new Uint8Array(result.out)], { type: mime }),
						);
						if (check) {
							await check.free();
							throw Error("Embedded credentials remain. No copy exported.");
						}
						notes[0][2] = "Removed";
						self.postMessage({
							...result,
							notes: [
								...notes,
								[
									"Export verification",
									"Reopened copy has no embedded manifest store.",
									"Verified",
								],
								...result.notes,
							],
							removable: false,
							removeCredential: false,
						});
					} catch (error) {
						self.postMessage({
							status: "Unchanged",
							removable: false,
							removeCredential: false,
							notes: [
								...notes,
								[
									"Removal unavailable",
									error instanceof Error
										? error.message
										: "Could not verify export.",
									"Skipped",
								],
							],
						});
					}
					return;
				}
			} finally {
				sdk.dispose();
			}
		} catch {
			self.postMessage({
				status: "Unchanged",
				removable: false,
				removeCredential: false,
				notes: [
					[
						"Content Credentials",
						"Could not verify locally. Check file integrity.",
						"Unverifiable",
					],
				],
			});
			return;
		}
	}
	if (removeCredential) {
		self.postMessage({
			status: "Unchanged",
			removable: false,
			removeCredential: false,
			notes: [
				["Skipped", "Original manifest could not be confirmed.", "Failed"],
			],
		});
		return;
	}
	self.postMessage({
		...(await handle(b, clean, false, removeMarks, patterns)),
		supportsPatterns,
	});
};
