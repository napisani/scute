import { RegistryContext } from "@effect/atom-react";
import { CliRenderEvents, createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { Effect, Layer, Schema } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { Settings } from "../config";
import { ViewConfigContext } from "../config/view";
import { emitOutput } from "../core/output";
import { BuildApp } from "../pages/build";
import { type EditorServices, editorAtoms } from "../pages/build-actions";

export function resolveBuildCommand(
	inputParts: readonly string[],
	options: { hasReadlineLine: boolean; readlineLine: string | null },
): string {
	const positional = inputParts.join(" ").trim();

	return (
		positional || (options.hasReadlineLine ? (options.readlineLine ?? "") : "")
	);
}

export class RendererError extends Schema.TaggedError<RendererError>()(
	"RendererError",
	{ message: Schema.String },
) {}

const renderBuild = Effect.fn("renderBuild")(function* (command: string) {
	const context = yield* Effect.context<EditorServices>();
	const settings = yield* Settings;
	const actions = editorAtoms(command, Layer.succeedContext(context));

	const registry = yield* Effect.acquireRelease(
		Effect.sync(() => AtomRegistry.make()),
		(instance) => Effect.sync(() => instance.dispose()),
	);

	const renderer = yield* Effect.acquireRelease(
		Effect.tryPromise({
			try: () => createCliRenderer(),
			catch: () =>
				new RendererError({
					message: "Could not start Scute's terminal renderer",
				}),
		}),
		(instance) => Effect.sync(() => instance.destroy()),
	);

	return yield* Effect.callback<string | null>((resume) => {
		const onDestroy = () => resume(Effect.succeed(null));
		renderer.once(CliRenderEvents.DESTROY, onDestroy);

		createRoot(renderer).render(
			<RegistryContext.Provider value={registry}>
				<ViewConfigContext.Provider value={settings.config}>
					<BuildApp
						actions={actions}
						onExit={(next, submitted) =>
							resume(Effect.succeed(submitted ? next : null))
						}
					/>
				</ViewConfigContext.Provider>
			</RegistryContext.Provider>,
		);

		return Effect.sync(() => {
			renderer.off(CliRenderEvents.DESTROY, onDestroy);
		});
	});
}, Effect.scoped);

export const build = Effect.fn("build")(function* (
	inputParts: readonly string[],
) {
	const settings = yield* Settings;

	if (!settings.shell) {
		return yield* new RendererError({ message: "Unsupported shell" });
	}

	const line = settings.environment.READLINE_LINE ?? null;

	const command = resolveBuildCommand(inputParts, {
		hasReadlineLine: Boolean(line),
		readlineLine: line,
	});

	const submitted = yield* renderBuild(command);

	if (submitted !== null) {
		yield* emitOutput(submitted);
	}
});
