import {
	getLeaderKey,
	getLeaderKeys,
	getNormalKeys,
	useViewConfig,
} from "../config/view";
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

type KeyHint = { key: string; label: string };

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

function getViewModeHelp(mode: VimMode, viewMode: ViewMode): string {
	if (mode === "history") {
		return "";
	}

	if (viewMode === "annotated") {
		return "h/l: move, w/b: word, 0/$: line";
	}

	return "j/k: move, gg/G: jump";
}

interface KeyHintOptions {
	mode: VimMode;
	leaderActive: boolean;
	leaderKey: string;
	toggleViewKey: string;
	explainKey: string;
	quitKey: string;
	submitKey: string;
	insertKey: string;
	appendKey: string;
	changeKey: string;
	suggestKey: string;
	generateKey: string;
	historyKey: string;
	exitInsertKey: string;
	saveKey: string;
}

function getKeyHints({
	mode,
	leaderActive,
	leaderKey,
	toggleViewKey,
	explainKey,
	quitKey,
	submitKey,
	insertKey,
	appendKey,
	changeKey,
	suggestKey,
	generateKey,
	historyKey,
	exitInsertKey,
	saveKey,
}: KeyHintOptions): KeyHint[] {
	if (mode === "suggest" || mode === "generate") {
		return [
			{ key: "enter", label: "submit" },
			{ key: "esc", label: "cancel" },
		];
	}

	if (mode === "history") {
		return [
			{ key: "up/k", label: "older" },
			{ key: "down/j", label: "newer" },
			{ key: "enter", label: "select" },
			{ key: "esc", label: "cancel" },
		];
	}

	if (mode === "insert") {
		return [
			{ key: exitInsertKey, label: "cancel" },
			{ key: saveKey, label: "save" },
		];
	}

	if (leaderActive) {
		return [
			{ key: toggleViewKey, label: "change view" },
			{ key: explainKey, label: "explain tokens" },
			{ key: suggestKey, label: "suggest" },
			{ key: generateKey, label: "generate" },
			{ key: historyKey, label: "history" },
			{ key: submitKey, label: "submit" },
			{ key: quitKey, label: "quit" },
		];
	}

	return [
		{ key: leaderKey, label: "leader" },
		{ key: insertKey, label: "insert" },
		{ key: appendKey, label: "append" },
		{ key: changeKey, label: "change" },
	];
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

	const leaderKey = getLeaderKey(config)[0] ?? "space";
	const toggleViewKey = getLeaderKeys(config, "toggleView")[0] ?? "m";
	const explainKey = getLeaderKeys(config, "explain")[0] ?? "e";
	const quitKey = getLeaderKeys(config, "quit")[0] ?? "q";
	const submitKey = getLeaderKeys(config, "submit")[0] ?? "return";
	const insertKey = getNormalKeys(config, "insert")[0] ?? "i";
	const appendKey = getNormalKeys(config, "append")[0] ?? "a";
	const changeKey = getNormalKeys(config, "change")[0] ?? "c";
	const suggestKey = getLeaderKeys(config, "suggest")[0] ?? "s";
	const generateKey = getLeaderKeys(config, "generate")[0] ?? "g";
	const historyKey = getLeaderKeys(config, "history")[0] ?? "r";
	const exitInsertKey = getNormalKeys(config, "exitInsert")[0] ?? "escape";
	const saveKey = getNormalKeys(config, "save")[0] ?? "return";
	const viewModeHelp = getViewModeHelp(mode, viewMode);

	const keyHints = getKeyHints({
		mode,
		leaderActive,
		leaderKey,
		toggleViewKey,
		explainKey,
		quitKey,
		submitKey,
		insertKey,
		appendKey,
		changeKey,
		suggestKey,
		generateKey,
		historyKey,
		exitInsertKey,
		saveKey,
	});

	return (
		<box height={1} flexDirection="row" gap={2}>
			<text fg={modeColor}>{getModeText(mode)}</text>
			{error ? (
				<text fg={theme.errorColor}>{error}</text>
			) : (
				<>
					<KeyHintBar hints={keyHints} />
					{viewModeHelp ? (
						<text fg={theme.hintLabelColor}>{viewModeHelp}</text>
					) : null}
					<Spinner isActive={isLoading} />
				</>
			)}
		</box>
	);
}
