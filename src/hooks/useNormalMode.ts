import { useAtom } from "@effect/atom-react";
import { AsyncResult, Atom } from "effect/reactivity";
import type { MutableRefObject } from "react";
import type { NormalAction } from "../config/key-bindings";
import { useViewConfig } from "../config/view";
import type { TracePayload } from "../core/logger";
import type { ParsedToken } from "../core/shells/common";
import { awaitingSecondG } from "../pages/build-actions";
import {
	hasModifierKey,
	type KeyboardHandler,
	type KeyboardKey,
	normalizeKeyId,
} from "../utils/keyboard";
import { normalDecision } from "./key-dispatch";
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

function nextSelection(
	action: NormalAction | undefined,
	index: number,
	count: number,
): number | undefined {
	switch (action) {
		case "left":
		case "up":
		case "wordBackward":
			return index - 1;
		case "right":
		case "down":
		case "wordForward":
			return index + 1;
		case "lineStart":
			return 0;
		case "lineEnd":
		case "lastToken":
			return count - 1;
		default:
			return undefined;
	}
}

type EditContext = Pick<
	UseNormalModeOptions,
	| "parsedTokens"
	| "selectedIndex"
	| "trace"
	| "setSelectedIndex"
	| "enterInsertMode"
	| "onTokenDelete"
>;

function runEdit(action: NormalAction | "leader" | undefined, {
	parsedTokens,
	selectedIndex,
	trace,
	setSelectedIndex,
	enterInsertMode,
	onTokenDelete,
}: EditContext): void {
	switch (action) {
		case "appendLine": {
			const last = parsedTokens.length - 1;

			if (last >= 0) {
				trace?.("vim:appendLine", { targetIndex: last });
				setSelectedIndex(last);
				enterInsertMode(last, parsedTokens[last]?.value ?? "");
			}

			return;
		}

		case "insert":
		case "append":
		case "change": {
			const event = {
				insert: "vim:commandInsert",
				append: "vim:commandAppend",
				change: "vim:commandChange",
			}[action];

			trace?.(event, { targetIndex: selectedIndex });
			enterInsertMode(
				selectedIndex,
				action === "change" ? "" : parsedTokens[selectedIndex]?.value ?? "",
			);

			return;
		}

		case "delete":
		case "deleteLine": {
			const deleteToEnd = action === "deleteLine";
			const nextSelectedIndex = Math.max(0, selectedIndex - 1);

			trace?.(`vim:commandDelete${deleteToEnd ? "Line" : ""}`, {
				targetIndex: selectedIndex,
			});
			setSelectedIndex(nextSelectedIndex);
			onTokenDelete({
				tokenIndex: selectedIndex,
				deleteToEnd,
				nextSelectedIndex,
			});

			return;
		}
	}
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
	const [secondG, setSecondG] = useAtom(awaitingSecondG);

	useKeyboard((key: KeyboardKey) => {
		if (modeRef.current !== "normal") {
			return;
		}

		const keyId = normalizeKeyId(key);
		const gPressed = AsyncResult.isWaiting(secondG);

		const action = handleLeaderKey(key) || hasModifierKey(key)
			? undefined
			: normalDecision(config, viewMode, keyId);

		if (gPressed && action !== "firstToken") {
			setSecondG(Atom.Reset);
		}

		const target = action === "leader"
			? undefined
			: nextSelection(action, selectedIndex, parsedTokens.length);

		if (target !== undefined && parsedTokens.length) {
			const bounded = Math.max(0, Math.min(parsedTokens.length - 1, target));

			if (bounded !== selectedIndex) {
				setSelectedIndex(bounded);
			}

			return;
		}

		switch (action) {
			case "firstToken":
				if (gPressed) {
					trace?.("vim:gotoFirst", { via: "gg" });
					setSelectedIndex(0);
					setSecondG(Atom.Reset);
				} else {
					setSecondG(undefined);
				}

				break;
			case "save":
				trace?.("vim:submit", { key: key.name, selectedIndex });
				onSubmit?.();
				break;
			default:
				runEdit(action, {
					parsedTokens,
					selectedIndex,
					trace,
					setSelectedIndex,
					enterInsertMode,
					onTokenDelete,
				});
		}
	});
}
