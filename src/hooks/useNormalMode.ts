import { useAtom } from "@effect/atom-react";
import { AsyncResult, Atom } from "effect/reactivity";
import type { MutableRefObject } from "react";
import { getNormalKeys, useViewConfig } from "../config/view";
import type { TracePayload } from "../core/logger";
import type { ParsedToken } from "../core/shells/common";
import { awaitingSecondG } from "../pages/build-actions";
import {
	hasModifierKey,
	type KeyboardHandler,
	type KeyboardKey,
	normalizeKeyId,
} from "../utils/keyboard";
import type { ViewMode, VimMode } from "./useVimMode";

export interface UseNormalModeOptions {
	trace?: (event: string, payload: TracePayload) => void;
	modeRef: MutableRefObject<VimMode>;
	parsedTokens: ParsedToken[];
	selectedIndex: number;
	setSelectedIndex: (index: number) => void;
	viewMode: ViewMode;
	handleLeaderKey: (key: KeyboardKey) => boolean;
	enterInsertMode: (tokenIndex: number, initialValue: string) => void;
	onTokenDelete: (options: {
		tokenIndex: number;
		deleteToEnd: boolean;
		nextSelectedIndex: number;
	}) => void;
	onSubmit?: () => void;
	useKeyboard: (handler: KeyboardHandler) => void;
}

type NormalKeyBindings = {
	upKeys: readonly string[];
	downKeys: readonly string[];
	leftKeys: readonly string[];
	rightKeys: readonly string[];
	wordForwardKeys: readonly string[];
	wordBackwardKeys: readonly string[];
	lineStartKeys: readonly string[];
	lineEndKeys: readonly string[];
	lastTokenKeys: readonly string[];
	appendLineKeys: readonly string[];
	insertKeys: readonly string[];
	appendKeys: readonly string[];
	changeKeys: readonly string[];
	deleteKeys: readonly string[];
	deleteLineKeys: readonly string[];
	saveKeys: readonly string[];
};

type SelectionMover = (nextIndex: number) => void;

interface KeyHandlerContext {
	trace?: (event: string, payload: TracePayload) => void;
	key: KeyboardKey;
	keyId: string;
	parsedTokens: ParsedToken[];
	selectedIndex: number;
	viewMode: ViewMode;
	keys: NormalKeyBindings;
	moveSelection: SelectionMover;
	setSelectedIndex: (index: number) => void;
	setGPressed: (pressed: boolean) => void;
	gPressed: boolean;
	enterInsertMode: (tokenIndex: number, initialValue: string) => void;
	onTokenDelete: UseNormalModeOptions["onTokenDelete"];
	onSubmit?: () => void;
}

function handleEditingCommand(context: KeyHandlerContext): boolean {
	const { key, keyId, parsedTokens, selectedIndex, viewMode, keys } = context;

	const trace = (event: string, payload: TracePayload) =>
		context.trace?.(event, payload);

	if (keys.saveKeys.includes(keyId)) {
		trace("vim:submit", { key: key.name, selectedIndex });
		context.onSubmit?.();

		return true;
	}

	if (viewMode === "annotated" && keys.appendLineKeys.includes(keyId)) {
		const lastIndex = parsedTokens.length - 1;

		if (lastIndex < 0) {
			return true;
		}

		trace("vim:appendLine", { targetIndex: lastIndex });
		context.setSelectedIndex(lastIndex);
		const tokenValue = parsedTokens[lastIndex]?.value ?? "";
		context.enterInsertMode(lastIndex, tokenValue);

		return true;
	}

	if (keys.insertKeys.includes(keyId)) {
		trace("vim:commandInsert", { targetIndex: selectedIndex });
		const tokenValue = parsedTokens[selectedIndex]?.value ?? "";
		context.enterInsertMode(selectedIndex, tokenValue);

		return true;
	}

	if (keys.appendKeys.includes(keyId)) {
		trace("vim:commandAppend", { targetIndex: selectedIndex });
		const tokenValue = parsedTokens[selectedIndex]?.value ?? "";
		context.enterInsertMode(selectedIndex, tokenValue);

		return true;
	}

	if (keys.changeKeys.includes(keyId)) {
		trace("vim:commandChange", { targetIndex: selectedIndex });
		context.enterInsertMode(selectedIndex, "");

		return true;
	}

	if (keys.deleteKeys.includes(keyId) || keys.deleteLineKeys.includes(keyId)) {
		const deleteToEnd = keys.deleteLineKeys.includes(keyId);
		trace(`vim:commandDelete${deleteToEnd ? "Line" : ""}`, {
			targetIndex: selectedIndex,
		});
		const nextSelectedIndex = Math.max(0, selectedIndex - 1);
		context.setSelectedIndex(nextSelectedIndex);
		context.onTokenDelete({
			tokenIndex: selectedIndex,
			deleteToEnd,
			nextSelectedIndex,
		});

		return true;
	}

	return false;
}

function handleAnnotatedNavigation(context: KeyHandlerContext): boolean {
	const { keyId, parsedTokens, moveSelection, selectedIndex, keys } = context;

	const navigation = [
		[keys.leftKeys, selectedIndex - 1],
		[keys.rightKeys, selectedIndex + 1],
		[keys.wordBackwardKeys, selectedIndex - 1],
		[keys.wordForwardKeys, selectedIndex + 1],
	] as const;

	for (const [binding, nextIndex] of navigation) {
		if (binding.includes(keyId)) {
			moveSelection(nextIndex);

			return true;
		}
	}

	if (keys.lineStartKeys.includes(keyId)) {
		moveSelection(0);

		return true;
	}

	if (keys.lineEndKeys.includes(keyId) || keys.lastTokenKeys.includes(keyId)) {
		if (parsedTokens.length === 0) {
			return true;
		}

		moveSelection(parsedTokens.length - 1);

		return true;
	}

	return false;
}

function handleListNavigation(context: KeyHandlerContext): boolean {
	const { keyId, parsedTokens, moveSelection, selectedIndex, keys } = context;

	if (keys.upKeys.includes(keyId) || keyId === "k") {
		moveSelection(selectedIndex - 1);

		return true;
	}

	if (keys.downKeys.includes(keyId) || keyId === "j") {
		moveSelection(selectedIndex + 1);

		return true;
	}

	if (keyId === "g") {
		if (context.gPressed) {
			context.trace?.("vim:gotoFirst", { via: "gg" });
			context.setSelectedIndex(0);
			context.setGPressed(false);
		} else {
			context.setGPressed(true);
		}

		return true;
	}

	if (keys.lastTokenKeys.includes(keyId)) {
		if (parsedTokens.length === 0) {
			return true;
		}

		moveSelection(parsedTokens.length - 1);

		return true;
	}

	return false;
}

export function useNormalMode({
	modeRef,
	parsedTokens,
	selectedIndex,
	setSelectedIndex,
	viewMode,
	handleLeaderKey,
	enterInsertMode,
	onTokenDelete,
	onSubmit,
	useKeyboard,
	trace,
}: UseNormalModeOptions): void {
	const config = useViewConfig();

	const keyBindings: NormalKeyBindings = {
		upKeys: getNormalKeys(config, "up"),
		downKeys: getNormalKeys(config, "down"),
		leftKeys: getNormalKeys(config, "left"),
		rightKeys: getNormalKeys(config, "right"),
		wordForwardKeys: getNormalKeys(config, "wordForward"),
		wordBackwardKeys: getNormalKeys(config, "wordBackward"),
		lineStartKeys: getNormalKeys(config, "lineStart"),
		lineEndKeys: getNormalKeys(config, "lineEnd"),
		lastTokenKeys: getNormalKeys(config, "lastToken"),
		appendLineKeys: getNormalKeys(config, "appendLine"),
		insertKeys: getNormalKeys(config, "insert"),
		appendKeys: getNormalKeys(config, "append"),
		changeKeys: getNormalKeys(config, "change"),
		deleteKeys: getNormalKeys(config, "delete"),
		deleteLineKeys: getNormalKeys(config, "deleteLine"),
		saveKeys: getNormalKeys(config, "save"),
	};

	const [secondG, setSecondG] = useAtom(awaitingSecondG);

	useKeyboard((key: KeyboardKey) => {
		if (modeRef.current !== "normal") {
			return;
		}

		const keyId = normalizeKeyId(key);

		if (handleLeaderKey(key) || hasModifierKey(key)) {
			return;
		}

		const currentSelectedIndex = selectedIndex;

		const moveSelection: SelectionMover = (nextIndex) => {
			if (parsedTokens.length === 0) {
				return;
			}

			const boundedIndex = Math.max(
				0,
				Math.min(parsedTokens.length - 1, nextIndex),
			);

			if (boundedIndex === currentSelectedIndex) {
				return;
			}

			setSelectedIndex(boundedIndex);
		};

		const context: KeyHandlerContext = {
			key,
			keyId,
			parsedTokens,
			selectedIndex: currentSelectedIndex,
			viewMode,
			keys: keyBindings,
			moveSelection,
			setSelectedIndex,
			setGPressed: (pressed) => setSecondG(pressed ? undefined : Atom.Reset),
			gPressed: AsyncResult.isWaiting(secondG),
			trace,
			enterInsertMode,
			onTokenDelete,
			onSubmit,
		};

		if (handleEditingCommand(context)) {
			return;
		}

		if (viewMode === "annotated") {
			handleAnnotatedNavigation(context);
		} else {
			handleListNavigation(context);
		}
	});
}
