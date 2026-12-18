import { Effect, FileSystem, Path, Schema } from "effect";
import { Settings } from "../config";

class UnsafeCachePath extends Schema.TaggedError<UnsafeCachePath>()(
	"UnsafeCachePath",
	{},
) {}

export const privateCacheFile = Effect.fn("privateCacheFile")(function* (
	name: string,
) {
	const { home } = yield* Settings;
	const fs = yield* FileSystem.FileSystem;
	const path = yield* Path.Path;
	const dir = path.join(home, ".cache", "scute");
	const uid = yield* Effect.sync(() => process.geteuid?.());

	yield* fs.makeDirectory(dir, { recursive: true, mode: 0o700 });
	const directory = yield* fs.lstat(dir);

	if (
		directory.type !== "Directory" ||
		directory.uid.valueOrUndefined !== uid ||
		(directory.mode & 0o022) !== 0
	) {
		return yield* new UnsafeCachePath();
	}

	if ((directory.mode & 0o777) !== 0o700) {
		yield* fs.chmod(dir, 0o700);
	}

	const file = path.join(dir, name);

	const handle = yield* fs.open(file, {
		flag: "a",
		mode: 0o600,
		noFollow: true,
	});

	const stat = yield* handle.stat;

	if (
		stat.type !== "File" ||
		stat.uid.valueOrUndefined !== uid ||
		stat.nlink.valueOrUndefined !== 1n
	) {
		return yield* new UnsafeCachePath();
	}

	if ((stat.mode & 0o777) !== 0o600) {
		yield* fs.chmod(file, 0o600);
	}

	return file;
}, Effect.scoped);
