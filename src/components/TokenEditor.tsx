import { useViewConfig } from "../config/view";

interface TokenEditorProps {
	value: string;
	color: string;
	onChange: (value: string) => void;
}

export function TokenEditor({ value, color, onChange }: TokenEditorProps) {
	const { theme } = useViewConfig();

	return (
		<input
			value={value}
			onInput={(newValue) => {
				onChange(newValue);
			}}
			focused
			width={Math.max(value.length + 2, 10)}
			textColor={color}
			cursorColor={theme.cursorColor}
			backgroundColor="transparent"
		/>
	);
}
