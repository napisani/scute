import {
	RegistryContext,
	useAtom,
	useAtomSet,
	useAtomValue,
} from "@effect/atom-react";
import { useTerminalDimensions } from "@opentui/react";
import { AsyncResult, Atom } from "effect/reactivity";
import { type ReactNode, useCallback, useContext, useMemo } from "react";
import { Footer } from "../components/Footer";
import { HistoryPicker } from "../components/HistoryPicker";
import { SuggestInput } from "../components/SuggestInput";
import { TokenAnnotatedView } from "../components/TokenAnnotatedView";
import { TokenEditor } from "../components/TokenEditor";
import { TokenListView } from "../components/TokenListView";
import { useViewConfig } from "../config/view";
import type { TracePayload } from "../core/logger";
import { buildParsedCommand, parseTokens } from "../core/shells";
import { useColoredTokens } from "../hooks/useColoredTokens";
import { useTokenWidth } from "../hooks/useTokenWidth";
import { useVimMode } from "../hooks/useVimMode";
import { calculateTokenPositions } from "../utils/tokenPositions";
import { actionError, type BuildActions } from "./build-actions";
import { applyTokenDelete, applyTokenEdit } from "./commandEdit";

type BuildAppProps = {
	actions: BuildActions;
	onExit: (nextCommand: string, submitted: boolean) => void;
};

function fitLine(text: string, width: number): string {
	if (width <= 0) {
		return "";
	}

	if (text.length >= width) {
		return text.slice(0, width);
	}

	return text.padEnd(width, " ");
}

function CommandExplanation({
	text,
	width,
}: {
	text: string | null;
	width: number;
}) {
	const { theme } = useViewConfig();

	return (
		<box flexDirection="column" width="100%">
			<text fg={theme.hintLabelColor}>
				{fitLine(text ? "Explanation" : "", width)}
			</text>
			<text fg={theme.tokenDescription}>{fitLine(text ?? "", width)}</text>
		</box>
	);
}

const emptyDescriptions: string[] = [];

function descriptionsFor(result: Atom.Type<BuildActions["descriptions"]>) {
	return (
		AsyncResult.getOrElse(result, () => null)?.descriptions ?? emptyDescriptions
	);
}

function descriptionError(result: Atom.Type<BuildActions["descriptions"]>) {
	const failure = actionError(result, "Failed to load descriptions");
	const payload = AsyncResult.getOrElse(result, () => null);

	return (
		failure ??
		(!result.waiting && payload?.providerError
			? `Descriptions: ${payload.providerError}`
			: null)
	);
}

export function BuildApp({ actions, onExit }: BuildAppProps) {
	const { width: terminalWidth, height: terminalHeight } =
		useTerminalDimensions();

	const { theme } = useViewConfig();
	const registry = useContext(RegistryContext);
	const parsedCommand = useAtomValue(actions.command);
	const replaceCommand = useAtomSet(actions.replaceCommand);
	const [descriptionResult, loadDescriptions] = useAtom(actions.descriptions);
	const [explanation, runExplanation] = useAtom(actions.explanation);
	const [proposal, propose] = useAtom(actions.proposal);
	const [history, loadHistory] = useAtom(actions.history);
	const runTrace = useAtomSet(actions.trace);

	const parsedTokens = useMemo(
		() => parseTokens(parsedCommand.tokens),
		[parsedCommand.tokens],
	);

	const descriptions = descriptionsFor(descriptionResult);

	const commandExplanation = explanation.waiting
		? "Explaining command..."
		: AsyncResult.getOrElse(explanation, () => null);

	const trace = useCallback(
		(event: string, payload: TracePayload) => {
			runTrace({ event, payload });
		},
		[runTrace],
	);

	const handleTokenEdit = useCallback(
		(tokenIndex: number, newValue: string) => {
			const current = registry.get(actions.command);
			replaceCommand(applyTokenEdit(current, tokenIndex, newValue).command);
		},
		[actions, registry, replaceCommand],
	);

	const handleTokenDelete = useCallback(
		({
			tokenIndex,
			deleteToEnd,
		}: {
			tokenIndex: number;
			deleteToEnd: boolean;
		}) => {
			const current = registry.get(actions.command);
			replaceCommand(applyTokenDelete(current, tokenIndex, deleteToEnd));
		},
		[actions, registry, replaceCommand],
	);

	const handleExit = useCallback(
		(submitted: boolean) => {
			onExit(registry.get(actions.command).originalCommand, submitted);
		},
		[actions, onExit, registry],
	);

	const handleExplain = useCallback(() => {
		const current = registry.get(actions.command);
		const line = current.originalCommand.trim();

		if (!line || registry.get(actions.explanation).waiting) {
			return;
		}

		const state = registry.get(actions.descriptions);

		const last = AsyncResult.getOrElse(state, () => null);

		if (!state.waiting && (!last || last.retryable)) {
			loadDescriptions(current);
		}

		runExplanation(line);
	}, [actions, loadDescriptions, registry, runExplanation]);

	const {
		mode,
		selectedIndex,
		viewMode,
		leaderActive,
		editingTokenIndex,
		editingValue,
		suggestValue,
		generateValue,
		updateEditingValue,
		updateSuggestValue,
		updateGenerateValue,
		exitHistoryMode,
	} = useVimMode({
		parsedTokens,
		loadDescriptions: handleExplain,
		onTokenEdit: handleTokenEdit,
		onTokenDelete: handleTokenDelete,
		onExit: handleExit,
		onSubmit: () => handleExit(true),
		onSuggestSubmit: (prompt) => propose({ kind: "suggest", prompt }),
		onGenerateSubmit: (prompt) => propose({ kind: "generate", prompt }),
		onHistory: () => loadHistory(undefined),
		trace,
	});

	const tokenWidths = useTokenWidth({ parsedTokens });
	const coloredTokens = useColoredTokens({ parsedTokens, selectedIndex });

	const tokenPositions = useMemo(
		() => calculateTokenPositions(parsedTokens, descriptions),
		[parsedTokens, descriptions],
	);

	const handleHistoryCancel = useCallback(() => {
		exitHistoryMode();
		loadHistory(Atom.Reset);
	}, [exitHistoryMode, loadHistory]);

	const handleHistorySelect = useCallback(
		(line: string) => {
			handleHistoryCancel();
			replaceCommand(buildParsedCommand(line));
		},
		[handleHistoryCancel, replaceCommand],
	);

	const displayError =
		actionError(proposal, "Command request failed") ??
		actionError(explanation, "Explain failed") ??
		descriptionError(descriptionResult);

	const displayLoading =
		descriptionResult.waiting ||
		proposal.waiting ||
		explanation.waiting ||
		history.waiting;

	const safeTerminalWidth = terminalWidth > 0 ? terminalWidth : 80;
	const safeTerminalHeight = terminalHeight > 0 ? terminalHeight : 24;
	const explanationWidth = Math.max(1, safeTerminalWidth - 4);
	const isHistoryMode = mode === "history";
	const explanationHeight = isHistoryMode ? 0 : 2;
	const inputHeight = mode === "suggest" || mode === "generate" ? 3 : 0;
	const footerHeight = 1;
	const chromeHeight = 4;
	const availableHeight = Math.max(1, safeTerminalHeight - chromeHeight);

	const viewHeight = Math.max(
		1,
		availableHeight - inputHeight - footerHeight - explanationHeight,
	);

	const mainHeight = Math.max(1, viewHeight + explanationHeight);
	let content: ReactNode;

	if (mode === "history") {
		content = (
			<box key="history" width="100%" height={mainHeight}>
				<HistoryPicker
					history={AsyncResult.getOrElse(history, () => [])}
					isLoading={history.waiting}
					onSelect={handleHistorySelect}
					onCancel={handleHistoryCancel}
				/>
			</box>
		);
	} else if (parsedTokens.length === 0) {
		content = (
			<box
				key="empty"
				width="100%"
				height={mainHeight}
				flexDirection="column"
				justifyContent="center"
				alignItems="center"
			>
				{mode === "insert" && editingTokenIndex !== null ? (
					<TokenEditor
						value={editingValue}
						color={theme.tokenDescription}
						onChange={updateEditingValue}
					/>
				) : (
					<>
						<text fg={theme.hintLabelColor}>No command yet</text>
						<text fg={theme.hintLabelColor}>
							Press i to type, space for actions
						</text>
					</>
				)}
			</box>
		);
	} else {
		content = (
			<box key="tokens" width="100%" height={mainHeight} flexDirection="column">
				<box
					height={viewHeight}
					width="100%"
					justifyContent="center"
					alignItems="center"
				>
					{viewMode === "annotated" ? (
						<TokenAnnotatedView
							tokenPositions={tokenPositions}
							selectedIndex={selectedIndex}
							editingTokenIndex={editingTokenIndex}
							editingValue={editingValue}
							onTokenChange={updateEditingValue}
						/>
					) : (
						<TokenListView
							coloredTokens={coloredTokens}
							descriptions={descriptions}
							tokenWidths={tokenWidths}
							selectedIndex={selectedIndex}
							editingTokenIndex={editingTokenIndex}
							editingValue={editingValue}
							onTokenChange={updateEditingValue}
						/>
					)}
				</box>
				<CommandExplanation
					text={commandExplanation}
					width={explanationWidth}
				/>
			</box>
		);
	}

	return (
		<box
			border
			borderStyle="rounded"
			flexDirection="column"
			height="100%"
			width="100%"
			padding={1}
		>
			{mode === "suggest" && (
				<SuggestInput value={suggestValue} onChange={updateSuggestValue} />
			)}
			{mode === "generate" && (
				<SuggestInput
					value={generateValue}
					onChange={updateGenerateValue}
					title="Generate"
				/>
			)}
			{content}
			<Footer
				mode={mode}
				viewMode={viewMode}
				leaderActive={leaderActive}
				isLoading={displayLoading}
				error={displayError}
			/>
		</box>
	);
}
