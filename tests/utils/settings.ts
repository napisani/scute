import { BunServices } from "@effect/platform-bun";
import { Effect, FileSystem, Layer, Schema } from "effect";
import { FetchHttpClient } from "effect/http";
import { Reactivity } from "effect/reactivity";
import { resolveSettings, Settings } from "../../src/config";
import { ConfigSchema } from "../../src/config/schema";
import { Environment } from "../../src/core/environment";
import { Manuals } from "../../src/core/llm-context";

export function testSettings(
	input: typeof ConfigSchema.Encoded = {},
	env: typeof Environment.Encoded = {},
	home = "/unused",
) {
	return resolveSettings(
		Schema.decodeUnknownSync(ConfigSchema)(input),
		Schema.decodeUnknownSync(Environment)(env),
		home,
	);
}

export function testLayer(settings: Settings["Service"]) {
	return Layer.mergeAll(
		Layer.succeed(Settings, settings),
		Manuals.layer,
		Reactivity.layer,
		FetchHttpClient.layer,
	).pipe(Layer.provideMerge(BunServices.layer));
}

export const testHome = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem;

	return yield* fs.makeTempDirectoryScoped({ prefix: "scute-test-" });
});
