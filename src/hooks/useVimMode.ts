import { useKeyboard as useOpenTuiKeyboard } from "@opentui/react";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useViewConfig } from "../config/view";
import type { TracePayload } from "../core/logger";
import type { ParsedToken } from "../core/shells/common";
import type { KeyboardHandler, KeyboardKey } from "../utils/keyboard";
import { useLeaderMode } from "./useLeaderMode";
import { useNormalMode } from "./useNormalMode";

export type ViewMode = "list" | "annotated";

export type VimMode = "normal" | "insert" | "suggest" | "generate" | "history";

export type { KeyboardHandler, KeyboardKey };

export interface VimModeState {
	mode: VimMode;
	selectedIndex: number;
	viewMode: ViewMode;
	leaderActive: boolean;
	editingTokenIndex: number | null;
	editingValue: string;
	suggestValue: string;
	generateValue: string;
}

export interface VimModeActions {
	enterInsertMode: (tokenIndex: number, initialValue: string) => void;
	exitInsertMode: (save: boolean) => void;
	updateEditingValue: (value: string) => void;
	setSelectedIndex: (index: number) => void;
	setViewMode: (mode: ViewMode) => void;
	loadDescriptions: () => void;
	updateSuggestValue: (value: string) => void;
	updateGenerateValue: (value: string) => void;
	exitHistoryMode: () => void;
}

export interface UseVimModeOptions {
	trace?: (event: string, payload: TracePayload) => void;
	parsedTokens: ParsedToken[];
	loadDescriptions: () => void;
	onTokenEdit?: (tokenIndex: number, newValue: string) => void;
	onTokenDelete?: (options: {
		tokenIndex: number;
		deleteToEnd: boolean;
	}) => void;
	onSubmit?: () => void;
	onExit?: (submitted: boolean) => void;
	onSuggestSubmit?: (prompt: string) => void;
	onGenerateSubmit?: (prompt: string) => void;
	onHistory?: () => void;
	useKeyboard?: (handler: KeyboardHandler) => void;
}

// Hook interface that accepts optional keyboard hook for testing
export function useVimMode({
	parsedTokens,
	loadDescriptions,
	onTokenEdit,
	onTokenDelete,
	onSubmit,
	onExit,
	onSuggestSubmit,
	onGenerateSubmit,
	onHistory,
	useKeyboard = useOpenTuiKeyboard,
	trace,
}: UseVimModeOptions): VimModeState & VimModeActions {
	const config = useViewConfig();
	const [mode, setMode] = useState<VimMode>("normal");
	const modeRef = useRef(mode);
	const [selectedIndex, setSelectedIndex] = useState(0);

	const [viewMode, setViewMode] = useState<ViewMode>(
		config.viewMode === "horizontal" ? "annotated" : "list",
	);

	// Insert state — value owned by <input>, we just track it for save/cancel
	const [editingTokenIndex, setEditingTokenIndex] = useState<number | null>(
		null,
	);

	const [editingValue, setEditingValue] = useState("");

	// Suggest state — value owned by <input>
	const [suggestValue, setSuggestValue] = useState("");

	// Generate state — value owned by <input>
	const [generateValue, setGenerateValue] = useState("");

	const editingTokenIndexRef = useRef(editingTokenIndex);
	const editingValueRef = useRef(editingValue);
	const suggestValueRef = useRef(suggestValue);
	const generateValueRef = useRef(generateValue);
	const onTokenEditRef = useRef(onTokenEdit);
	const onTokenDeleteRef = useRef(onTokenDelete);
	const onSuggestSubmitRef = useRef(onSuggestSubmit);
	const onGenerateSubmitRef = useRef(onGenerateSubmit);

	const [nextSelectedIndex, setNextSelectedIndex] = useState<number | null>(
		null,
	);

	// The terminal keyboard listener must see committed values.
	useLayoutEffect(() => {
		modeRef.current = mode;
		editingTokenIndexRef.current = editingTokenIndex;
		editingValueRef.current = editingValue;
		suggestValueRef.current = suggestValue;
		generateValueRef.current = generateValue;
		onTokenEditRef.current = onTokenEdit;
		onTokenDeleteRef.current = onTokenDelete;
		onSuggestSubmitRef.current = onSuggestSubmit;
		onGenerateSubmitRef.current = onGenerateSubmit;
	}, [
		mode,
		editingTokenIndex,
		editingValue,
		suggestValue,
		generateValue,
		onTokenEdit,
		onTokenDelete,
		onSuggestSubmit,
		onGenerateSubmit,
	]);

	const enterSuggestMode = useCallback(() => {
		trace?.("vim:enterSuggest", {});
		setSuggestValue("");
		setMode("suggest");
	}, [trace]);

	const exitSuggestMode = useCallback(() => {
		const prompt = suggestValueRef.current.trim();

		if (prompt.length > 0) {
			trace?.("vim:suggest:submit", { promptLength: prompt.length });
			onSuggestSubmitRef.current?.(prompt);
		}

		setSuggestValue("");
		setMode("normal");
	}, [trace]);

	const cancelSuggestMode = useCallback(() => {
		setSuggestValue("");
		setMode("normal");
	}, []);

	const enterGenerateMode = useCallback(() => {
		trace?.("vim:enterGenerate", {});
		setGenerateValue("");
		setMode("generate");
	}, [trace]);

	const enterHistoryMode = useCallback(() => {
		trace?.("vim:enterHistory", {});
		onHistory?.();
		setMode("history");
	}, [onHistory, trace]);

	const exitGenerateMode = useCallback(() => {
		const prompt = generateValueRef.current.trim();

		if (prompt.length > 0) {
			trace?.("vim:generate:submit", { promptLength: prompt.length });
			onGenerateSubmitRef.current?.(prompt);
		}

		setGenerateValue("");
		setMode("normal");
	}, [trace]);

	const cancelGenerateMode = useCallback(() => {
		setGenerateValue("");
		setMode("normal");
	}, []);

	const exitHistoryMode = useCallback(() => {
		setMode("normal");
	}, []);

	const { leaderActive, handleLeaderKey, resetLeader } = useLeaderMode({
		viewMode,
		setViewMode,
		loadDescriptions,
		onExit,
		onSuggest: enterSuggestMode,
		onGenerate: enterGenerateMode,
		onHistory: enterHistoryMode,
		trace,
	});

	// Reset state when tokens change
	const parsedTokensKey = useMemo(
		() => JSON.stringify(parsedTokens.map((token) => token.value)),
		[parsedTokens],
	);

	const [previousTokenKey, setPreviousTokenKey] = useState(parsedTokensKey);

	if (previousTokenKey !== parsedTokensKey) {
		setPreviousTokenKey(parsedTokensKey);
		setMode("normal");
		setNextSelectedIndex(null);
		setSelectedIndex(nextSelectedIndex ?? 0);
		setEditingTokenIndex(null);
		setEditingValue("");
		setSuggestValue("");
		setGenerateValue("");
		resetLeader();
	}

	// Shared actions
	const enterInsertMode = useCallback(
		(tokenIndex: number, initialValue: string) => {
			trace?.("vim:enterInsert", {
				tokenIndex,
				initialValueLength: initialValue.length,
			});
			setEditingTokenIndex(tokenIndex);
			setEditingValue(initialValue);
			setMode("insert");
		},
		[trace],
	);

	const saveInsertMode = useCallback(() => {
		const tokenIndex = editingTokenIndexRef.current;
		const value = editingValueRef.current;
		trace?.("vim:exitInsert", {
			save: true,
			editingTokenIndex: tokenIndex,
			valueLength: value.length,
		});

		if (tokenIndex !== null && value.length > 0) {
			onTokenEditRef.current?.(tokenIndex, value);
		}

		setEditingTokenIndex(null);
		setEditingValue("");
		setMode("normal");
	}, [trace]);

	const cancelInsertMode = useCallback(() => {
		trace?.("vim:exitInsert", {
			save: false,
			editingTokenIndex: editingTokenIndexRef.current,
			valueLength: editingValueRef.current.length,
		});
		setEditingTokenIndex(null);
		setEditingValue("");
		setMode("normal");
	}, [trace]);

	// exitInsertMode is the public API that delegates to save/cancel
	const exitInsertMode = useCallback(
		(save: boolean) => {
			if (save) {
				saveInsertMode();
			} else {
				cancelInsertMode();
			}
		},
		[saveInsertMode, cancelInsertMode],
	);

	const updateEditingValue = useCallback(
		(value: string) => {
			trace?.("vim:updateEditingValue", {
				tokenIndex: editingTokenIndex,
				valueLength: value.length,
			});
			setEditingValue(value);
		},
		[editingTokenIndex, trace],
	);

	const updateSuggestValue = useCallback((value: string) => {
		setSuggestValue(value);
	}, []);

	const updateGenerateValue = useCallback((value: string) => {
		setGenerateValue(value);
	}, []);

	// Single useKeyboard handler for insert/suggest/generate mode interception
	// This fires BEFORE the focused <input>, so preventDefault() blocks
	// the <input> from seeing Escape/Enter.
	// Uses refs to avoid stale closure issues — the handler is registered once
	// but always reads the latest state via refs.
	useKeyboard((key: KeyboardKey) => {
		const currentMode = modeRef.current;

		if (currentMode === "insert") {
			if (key.name === "escape") {
				key.preventDefault?.();
				cancelInsertMode();

				return;
			}

			if (key.name === "return" || key.sequence === "\r") {
				key.preventDefault?.();
				saveInsertMode();

				return;
			}
		}

		if (currentMode === "suggest") {
			if (key.name === "escape") {
				key.preventDefault?.();
				cancelSuggestMode();

				return;
			}

			if (key.name === "return" || key.sequence === "\r") {
				key.preventDefault?.();
				exitSuggestMode();

				return;
			}
		}

		if (currentMode === "generate") {
			if (key.name === "escape") {
				key.preventDefault?.();
				cancelGenerateMode();

				return;
			}

			if (key.name === "return" || key.sequence === "\r") {
				key.preventDefault?.();
				exitGenerateMode();

				return;
			}
		}
	});

	const handleTokenDelete = useCallback(
		(options: {
			tokenIndex: number;
			deleteToEnd: boolean;
			nextSelectedIndex: number;
		}) => {
			setNextSelectedIndex(options.nextSelectedIndex);
			onTokenDeleteRef.current?.({
				tokenIndex: options.tokenIndex,
				deleteToEnd: options.deleteToEnd,
			});
		},
		[],
	);

	// Compose normal mode (the only remaining sub-hook)
	useNormalMode({
		modeRef,
		parsedTokens,
		selectedIndex,
		setSelectedIndex,
		viewMode,
		handleLeaderKey,
		enterInsertMode,
		onTokenDelete: handleTokenDelete,
		onSubmit,
		trace,
		useKeyboard,
	});

	return {
		// State
		mode,
		selectedIndex,
		viewMode,
		leaderActive,
		editingTokenIndex,
		editingValue,
		suggestValue,
		generateValue,
		// Actions
		enterInsertMode,
		exitInsertMode,
		updateEditingValue,
		updateSuggestValue,
		updateGenerateValue,
		exitHistoryMode,
		setSelectedIndex,
		setViewMode,
		loadDescriptions,
	};
}
