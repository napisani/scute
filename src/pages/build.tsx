import { useTerminalDimensions } from "@opentui/react";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { Footer } from "../components/Footer";
import { HistoryPicker } from "../components/HistoryPicker";
import { SuggestInput } from "../components/SuggestInput";
import { TokenAnnotatedView } from "../components/TokenAnnotatedView";
import { TokenEditor } from "../components/TokenEditor";
import { TokenListView } from "../components/TokenListView";

import { getThemeColorFor } from "../config";
import { fetchShellHistory } from "../core/history";
import { explain, generateCommand, suggest } from "../core/llm";
import { buildParsedCommand, parseTokens } from "../core/shells";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { useColoredTokens } from "../hooks/useColoredTokens";
import { useParsedCommand } from "../hooks/useParsedCommand";
import { useTokenDescriptions } from "../hooks/useTokenDescriptions";
import { useTokenWidth } from "../hooks/useTokenWidth";
import { useVimMode } from "../hooks/useVimMode";
import { calculateTokenPositions } from "../utils/tokenPositions";
import { applyTokenDelete, applyTokenEdit } from "./commandEdit";

type BuildAppProps = {
	command: string;
	onExit?: (nextCommand: string, submitted: boolean) => void;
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

function CommandExplanation({ text, width }: { text: string | null; width: number }) {
	return (
		<box flexDirection="column" width="100%">
			<text fg={getThemeColorFor("hintLabelColor")}>
				{fitLine(text ? "Explanation" : "", width)}
			</text>
			<text fg={getThemeColorFor("tokenDescription")}>
				{fitLine(text ?? "", width)}
			</text>
		</box>
	);
}

export function BuildApp({ command, onExit }: BuildAppProps) {
	const { width: terminalWidth, height: terminalHeight } =
		useTerminalDimensions();
	const { parsedCommand, setParsedCommand } = useParsedCommand({ command });

	const parsedTokens = useMemo(
		() => parseTokens(parsedCommand.tokens),
		[parsedCommand.tokens],
	);

	const {
		descriptions,
		isLoading,
		error,
		loadDescriptions,
		resetDescriptions,
	} = useTokenDescriptions({
		command: parsedCommand,
		tokenCount: parsedTokens.length,
	});
	const [commandExplanation, setCommandExplanation] = useState<string | null>(
		null,
	);
	const [historyEntries, setHistoryEntries] = useState<string[] | null>(null);
	const { run: runExplanation, reset: resetExplainAction, isLoading: isExplaining, error: explainError } =
		useAsyncAction<string>("Explain failed");

	const resetExplanation = useCallback(() => {
		setCommandExplanation(null);
		resetExplainAction();
	}, [resetExplainAction]);

	// Handle token edits by updating the parsed command
	const handleTokenEdit = useCallback(
		(tokenIndex: number, newValue: string) => {
			setParsedCommand((prev) => {
				const { command: nextCommand } = applyTokenEdit(
					prev,
					tokenIndex,
					newValue,
				);
				resetDescriptions();
				resetExplanation();
				return nextCommand;
			});
		},
		[resetDescriptions, resetExplanation, setParsedCommand],
	);

	// Handle token deletion by removing the token at the given index
	const handleTokenDelete = useCallback(
		(options: { tokenIndex: number; deleteToEnd: boolean }) => {
			setParsedCommand((prev) => {
				const nextCommand = applyTokenDelete(
					prev,
					options.tokenIndex,
					options.deleteToEnd,
				);
				resetDescriptions();
				resetExplanation();
				return nextCommand;
			});
		},
		[resetDescriptions, resetExplanation, setParsedCommand],
	);

	const handleExit = useCallback(
		(submitted: boolean) => {
			resetDescriptions();
			resetExplanation();
			onExit?.(parsedCommand.originalCommand, submitted);
		},
		[onExit, parsedCommand, resetDescriptions, resetExplanation],
	);

	const handleExplain = useCallback(() => {
		if (isExplaining) {
			return;
		}
		const currentCommand = parsedCommand.originalCommand.trim();
		if (!currentCommand.length) {
			return;
		}
		loadDescriptions();
		setCommandExplanation("Explaining command...");
		runExplanation(() => explain(currentCommand), {
			onSuccess: setCommandExplanation,
			onError: () => setCommandExplanation(null),
			emptyResultMessage: "Explain returned no result",
		});
	}, [
		isExplaining,
		runExplanation,
		loadDescriptions,
		parsedCommand.originalCommand,
	]);

	const { run: runSuggestion, isLoading: isSuggesting, error: suggestError } =
		useAsyncAction<string>("Suggest failed");

	const handleSuggestSubmit = useCallback(
		(prompt: string) => {
			const currentCommand = parsedCommand.originalCommand;
			const commandWithHint = `${currentCommand} # ${prompt}`;
			runSuggestion(() => suggest(commandWithHint), {
				onSuccess: (result) => {
					resetDescriptions();
					resetExplanation();
					setParsedCommand(buildParsedCommand(result));
				},
				emptyResultMessage: "Suggest returned no result",
			});
		},
		[
			parsedCommand.originalCommand,
			resetDescriptions,
			resetExplanation,
			setParsedCommand,
			runSuggestion,
		],
	);

	const { run: runGeneration, isLoading: isGenerating, error: generateError } =
		useAsyncAction<string>("Generate failed");

	const handleGenerateSubmit = useCallback(
		(prompt: string) => {
			runGeneration(() => generateCommand(prompt), {
				onSuccess: (result) => {
					resetDescriptions();
					resetExplanation();
					setParsedCommand(buildParsedCommand(result));
				},
				emptyResultMessage: "Generate returned no result",
			});
		},
		[resetDescriptions, resetExplanation, setParsedCommand, runGeneration],
	);

	const handleHistoryOpen = useCallback(() => {
		setHistoryEntries(fetchShellHistory());
	}, []);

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
		onSuggestSubmit: handleSuggestSubmit,
		onGenerateSubmit: handleGenerateSubmit,
		onHistory: handleHistoryOpen,
	});

	const tokenWidths = useTokenWidth({ parsedTokens });
	const coloredTokens = useColoredTokens({ parsedTokens, selectedIndex });

	const tokenPositions = useMemo(
		() => calculateTokenPositions(parsedTokens, descriptions),
		[parsedTokens, descriptions],
	);

	const handleHistorySelect = useCallback(
		(command: string) => {
			exitHistoryMode();
			setHistoryEntries(null);
			setParsedCommand(buildParsedCommand(command));
			resetDescriptions();
			resetExplanation();
		},
		[exitHistoryMode, resetDescriptions, resetExplanation, setParsedCommand],
	);

	const handleHistoryCancel = useCallback(() => {
		exitHistoryMode();
		setHistoryEntries(null);
	}, [exitHistoryMode]);

	const displayError = suggestError ?? generateError ?? explainError ?? error;
	const displayLoading = isLoading || isSuggesting || isGenerating || isExplaining;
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
					history={historyEntries ?? []}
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
						color={getThemeColorFor("tokenDescription")}
						onChange={updateEditingValue}
					/>
				) : (
					<>
						<text fg={getThemeColorFor("hintLabelColor")}>No command yet</text>
						<text fg={getThemeColorFor("hintLabelColor")}>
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
				<CommandExplanation text={commandExplanation} width={explanationWidth} />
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
				<SuggestInput value={generateValue} onChange={updateGenerateValue} title="Generate" />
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
