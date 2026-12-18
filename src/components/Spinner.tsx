import { useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { useViewConfig } from "../config/view";
import { spinnerFrame } from "../pages/build-actions";

const spinner = "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
const dots = ["   ", ".  ", ".. ", "..."];

export function Spinner({ isActive }: { isActive: boolean }) {
	return isActive ? <ActiveSpinner /> : null;
}

function ActiveSpinner() {
	const index = AsyncResult.getOrElse(useAtomValue(spinnerFrame), () => 0);
	const { theme } = useViewConfig();

	return (
		<box flexDirection="row" justifyContent="flex-end" width="100%">
			<text fg={theme.markerColor}>
				Loading please wait {dots[index % dots.length]}
			</text>
			<text fg={theme.markerColor}>{spinner[index % spinner.length]}</text>
		</box>
	);
}
