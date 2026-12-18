import { BunRuntime } from "@effect/platform-bun";
import { useKeyboard } from "@opentui/react";
import { testRender } from "@opentui/react/test-utils";
import { Console, Effect, Schema } from "effect";
import { act, useState } from "react";

export function InputProbe() {
	const [mode, setMode] = useState<"normal" | "insert">("normal");
	const [value, setValue] = useState("");

	useKeyboard((key) => {
		if (mode === "normal" && key.sequence === "i") {
			setMode("insert");
			setValue("");
		} else if (
			mode === "insert" &&
			(key.name === "escape" || key.name === "return")
		) {
			key.preventDefault();
			setMode("normal");
		}
	});

	return (
		<box flexDirection="column">
			<text>{`${mode}: [${value}]`}</text>
			{mode === "insert" && <input value={value} onInput={setValue} focused />}
		</box>
	);
}

class SpikeFailure extends Schema.TaggedError<SpikeFailure>()("SpikeFailure", {
	message: Schema.String,
}) {}

const probe = Effect.gen(function* () {
	const { mockInput, renderOnce, captureCharFrame } =
		yield* Effect.acquireRelease(
			Effect.tryPromise(() =>
				testRender(<InputProbe />, { width: 80, height: 24 }),
			),
			({ renderer }) => Effect.sync(() => act(() => renderer.destroy())),
		);

	const expectFrame = Effect.fnUntraced(function* (expected: string) {
		yield* Effect.tryPromise(renderOnce);
		const actual = captureCharFrame();

		if (!actual.includes(expected)) {
			return yield* new SpikeFailure({
				message: `Expected frame to include ${expected}: ${actual.trim()}`,
			});
		}
	});

	yield* expectFrame("normal: []");
	yield* Effect.sync(() => act(() => mockInput.pressKey("i")));
	yield* expectFrame("insert: []");
	yield* Effect.tryPromise(() => act(() => mockInput.typeText("hello")));
	yield* expectFrame("insert: [hello]");
	const context = yield* Effect.context();

	// OpenTUI waits briefly to distinguish Escape from an escape sequence.
	yield* Effect.tryPromise((signal) =>
		act(() => {
			mockInput.pressEscape();

			return Effect.runPromiseWith(context)(Effect.sleep("100 millis"), {
				signal,
			});
		}),
	);
	yield* expectFrame("normal: [hello]");
	yield* Effect.sync(() => act(() => mockInput.pressKey("i")));
	yield* expectFrame("insert: []");
	yield* Effect.tryPromise(() => act(() => mockInput.typeText("world")));
	yield* expectFrame("insert: [world]");
	yield* Effect.sync(() => act(() => mockInput.pressEnter()));
	yield* expectFrame("normal: [world]");
	yield* Console.log("OpenTUI input probe passed");
}).pipe(Effect.scoped, Effect.timeout("10 seconds"));

BunRuntime.runMain(probe);
