import { useViewConfig } from "../config/view";
import { footerKeyHints, navigationHelp } from "./footer-key-hints";
import type { ViewMode, VimMode } from "../hooks/useVimMode";
import { KeyHintBar } from "./KeyHintBar";
import { Spinner } from "./Spinner";

interface FooterProps {
	mode: VimMode;
	viewMode: ViewMode;
	leaderActive: boolean;
	isLoading?: boolean;
	error?: string | null;
}

function getModeColor(
	mode: VimMode,
	theme: ReturnType<typeof useViewConfig>["theme"],
) {
	return mode === "insert" || mode === "suggest" || mode === "generate"
		? theme.modeInsertColor
		: theme.modeNormalColor;
}

function getModeText(mode: VimMode): string {
	if (mode === "insert" || mode === "suggest" || mode === "generate") {
		return "-- INSERT --";
	}

	if (mode === "history") {
		return "-- HISTORY --";
	}

	return "-- NORMAL --";
}

export function Footer({
	mode,
	viewMode,
	leaderActive,
	isLoading = false,
	error = null,
}: FooterProps) {
	const config = useViewConfig();
	const { theme } = config;

	const modeColor = getModeColor(mode, theme);

	const keyHints = footerKeyHints(config, mode, viewMode, leaderActive);
	const viewModeHelp = navigationHelp(config, mode, viewMode);

	return (
		<box height={1} flexDirection="row" gap={2}>
			<text fg={modeColor}>{getModeText(mode)}</text>
			{error ? <text fg={theme.errorColor}>{error}</text> : (
				<>
					<KeyHintBar hints={keyHints} />
					{viewModeHelp
						? <text fg={theme.hintLabelColor}>{viewModeHelp}</text>
						: null}
					<Spinner isActive={isLoading} />
				</>
			)}
		</box>
	);
}
