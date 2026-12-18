import { expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Effect, FileSystem, Path } from "effect";
import { Settings } from "../../src/config";
import { privateCacheFile } from "../../src/core/private-cache";
import { testHome, testSettings } from "../utils/settings";

it("preserves existing contents while restricting cache permissions", () =>
	Effect.runPromise(
		Effect.gen(function* () {
			const home = yield* testHome;
			const fs = yield* FileSystem.FileSystem;
			const path = yield* Path.Path;
			const dir = path.join(home, ".cache", "scute");
			const file = path.join(dir, "scute.sqlite");
			yield* fs.makeDirectory(dir, { recursive: true, mode: 0o755 });
			yield* fs.writeFileString(file, "existing", { mode: 0o644 });

			const result = yield* privateCacheFile("scute.sqlite").pipe(
				Effect.provideService(Settings, testSettings({}, {}, home)),
			);

			expect(result).toBe(file);
			expect((yield* fs.stat(dir)).mode & 0o777).toBe(0o700);
			expect((yield* fs.stat(file)).mode & 0o777).toBe(0o600);
			expect(yield* fs.readFileString(file)).toBe("existing");
		}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
	));
