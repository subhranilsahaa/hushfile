import {
	useEffect,
	useRef,
	type ButtonHTMLAttributes,
	type ReactNode,
} from "react";
import { X, LoaderCircle, Info } from "lucide-react";
type Props = { children: ReactNode; className?: string; loading?: boolean };
type Action = ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: "primary" | "secondary" | "ghost";
	loading?: boolean;
};
export function Button({
	variant = "ghost",
	loading,
	children,
	className = "",
	disabled,
	...rest
}: Action) {
	return (
		<button
			type="button"
			{...rest}
			className={variant + " " + className}
			disabled={disabled || loading}
			aria-busy={loading}
		>
			{loading && <LoaderCircle size={18} />}
			{children}
		</button>
	);
}
export function IconButton({ label, ...rest }: Action & { label: string }) {
	return (
		<Button
			{...rest}
			className={"icon " + (rest.className ?? "")}
			aria-label={label}
			title={label}
		/>
	);
}
export function Card({ children, loading, className = "" }: Props) {
	return (
		<div className={"card " + className} aria-busy={loading}>
			{children}
		</div>
	);
}
export function Badge({ children, loading, className = "" }: Props) {
	return (
		<span className={"badge " + className} aria-busy={loading}>
			{children}
		</span>
	);
}
export function Toast({ children, close }: Props & { close: () => void }) {
	return (
		<div role="alert" className="toast">
			<Info size={20} />
			{children}
			<IconButton label="Dismiss" onClick={close}>
				<X />
			</IconButton>
		</div>
	);
}
export function Dialog({
	children,
	close,
	title,
	className = "",
}: Props & { close: () => void; title: string }) {
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const el = ref.current;
		const previous = document.activeElement;
		el?.showModal();
		return () => {
			el?.close();
			if (previous instanceof HTMLElement)
				previous.focus({ preventScroll: true });
		};
	}, []);
	return (
		<dialog
			ref={ref}
			className={className}
			aria-label={title}
			onCancel={(e) => {
				e.preventDefault();
				close();
			}}
			onClick={(e) => {
				if (e.target === ref.current) close();
			}}
		>
			<div className="dialog-body">
				<div className="line modal-head">
					<h2>{title}</h2>
					<IconButton label="Close" onClick={close}>
						<X size={20} />
					</IconButton>
				</div>
				{children}
			</div>
		</dialog>
	);
}
