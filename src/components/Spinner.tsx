import { useEffect, useState } from "react";
import { getThemeColorFor } from "../config";

type SpinnerProps = {
	isActive: boolean;
};

function getSpinnerFrame(index: number): string {
	const frames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
	return frames[index % frames.length]!;
}
function getDotFrame(index: number): string {
	const frames = ["   ", ".  ", ".. ", "..."];
	return frames[index % frames.length]!;
}

export function Spinner({ isActive }: SpinnerProps) {
	return isActive ? <ActiveSpinner /> : null;
}

function ActiveSpinner() {
	const [spinnerIndex, setSpinnerIndex] = useState(0);
	const markerColor = getThemeColorFor("markerColor");

	useEffect(() => {
		const timer = setInterval(() => {
			setSpinnerIndex((index) => index + 1);
		}, 120);
		return () => clearInterval(timer);
	}, []);

	return (
		<box
			style={{
				flexDirection: "row",
				justifyContent: "flex-end",
				width: "100%",
			}}
		>
			<text fg={markerColor}>
				Loading please wait {getDotFrame(spinnerIndex)}
			</text>
			<text fg={markerColor}>{getSpinnerFrame(spinnerIndex)}</text>
		</box>
	);
}
