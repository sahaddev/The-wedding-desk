// Starts this project's own MongoDB as a single-node replica set, which transactions
// need. It uses port 27018 and .data/mongo, so any other local MongoDB is untouched.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { MongoClient, MongoServerError } from "mongodb";

const HOST = "127.0.0.1";
const PORT = 27018;
const REPLICA_SET = "rs0";
const dataFolder = fileURLToPath(new URL("../.data/mongo", import.meta.url));

function portIsFree(): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", () => resolve(false));
    server.listen(PORT, HOST, () => server.close(() => resolve(true)));
  });
}

async function startReplicaSet(): Promise<void> {
  const client = new MongoClient(`mongodb://${HOST}:${PORT}/?directConnection=true`, {
    serverSelectionTimeoutMS: 20_000,
  });
  try {
    const admin = client.db("admin");
    try {
      await admin.command({
        replSetInitiate: {
          _id: REPLICA_SET,
          members: [{ _id: 0, host: `${HOST}:${PORT}` }],
        },
      });
    } catch (error) {
      const alreadyDone =
        error instanceof MongoServerError && error.codeName === "AlreadyInitialized";
      if (!alreadyDone) throw error;
    }
    for (let attempt = 0; attempt < 100; attempt++) {
      if ((await admin.command({ hello: 1 })).isWritablePrimary) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error("The replica set didn’t become ready in time.");
  } finally {
    await client.close();
  }
}

if (!(await portIsFree())) {
  console.error(`Port ${PORT} is in use. The database may already be running.`);
  process.exit(1);
}

mkdirSync(dataFolder, { recursive: true });
const mongod = spawn(
  "mongod",
  [
    ...["--replSet", REPLICA_SET],
    ...["--bind_ip", HOST],
    ...["--port", String(PORT)],
    ...["--dbpath", dataFolder],
    ...["--logpath", `${dataFolder}/mongod.log`],
  ],
  { stdio: "inherit" },
);

mongod.on("error", (error) => {
  console.error(`Couldn’t start mongod: ${error.message}`);
  process.exit(1);
});
mongod.on("exit", (code) => {
  if (code) console.error(`MongoDB stopped. See ${dataFolder}/mongod.log`);
  process.exit(code ?? 0);
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => mongod.kill("SIGTERM"));
}

try {
  await startReplicaSet();
  console.log(`Database ready on ${HOST}:${PORT}. Press Ctrl+C to stop it.`);
} catch (error) {
  console.error(error);
  process.exitCode = 1;
  mongod.kill("SIGTERM");
}
