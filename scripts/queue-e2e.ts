import { createHash, randomBytes } from "crypto";
import { execFileSync, spawn, type ChildProcess } from "child_process";
import { readFileSync } from "fs";
import path from "path";
import { Client } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- compiled Next internal ships as CJS only
const { encodeReply } = require(
  path.join(process.cwd(), "node_modules/next/dist/compiled/react-server-dom-webpack/client.node.js")
) as { encodeReply: (value: unknown, options?: unknown) => Promise<FormData | string> };

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

const ADMIN_URL = requiredEnv("ADMIN_DATABASE_URL");

const repoRoot = process.cwd();
const base = new URL(ADMIN_URL);
const directHost = base.hostname.replace("-pooler", "");
const pooledHost = base.hostname;
const dbName = `qr_e2e_${Date.now().toString(36)}`;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function redact(value: unknown): string {
  let text = value instanceof Error ? value.stack ?? value.message : String(value);
  text = text.split(ADMIN_URL).join("[redacted]");
  return text.replace(/postgres(ql)?:\/\/[^\s"']+/g, "postgres://[redacted]");
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ASSERT FAILED: ${message}`);
}

function urlFor(host: string, database: string): string {
  const url = new URL(base.toString());
  url.hostname = host;
  url.pathname = `/${database}`;
  url.searchParams.delete("channel_binding");
  url.searchParams.set("sslmode", "require");
  return url.toString();
}

async function connect(host: string, database: string): Promise<Client> {
  const client = new Client({
    connectionString: urlFor(host, database),
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

async function chooseHost(): Promise<string> {
  for (const host of [directHost, pooledHost]) {
    let client: Client | null = null;
    try {
      client = await connect(host, "qr");
      await client.query("select 1");
      return host;
    } catch {
      // try the next endpoint
    } finally {
      await client?.end().catch(() => {});
    }
  }
  throw new Error("Could not reach the database over direct or pooled endpoint.");
}

async function createDatabase(host: string): Promise<void> {
  const client = await connect(host, "qr");
  try {
    await client.query(`CREATE DATABASE "${dbName}"`);
  } finally {
    await client.end().catch(() => {});
  }
}

async function dropDatabase(host: string): Promise<void> {
  const client = await connect(host, "qr");
  try {
    await client.query(
      "select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()",
      [dbName]
    );
    await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  } finally {
    await client.end().catch(() => {});
  }
}

function pushSchema(testUrl: string): void {
  const cli = path.join(repoRoot, "node_modules/prisma/build/index.js");
  try {
    execFileSync(process.execPath, [cli, "db", "push"], {
      cwd: repoRoot,
      env: { ...process.env, DATABASE_URL: testUrl },
      stdio: "pipe",
      encoding: "utf8",
    });
  } catch (error) {
    const e = error as { stdout?: string; stderr?: string };
    throw new Error(
      `prisma db push failed\n${redact(e.stdout ?? "")}\n${redact(e.stderr ?? "")}`
    );
  }
}

function phDay(at: Date): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return new Date(Date.UTC(get("year"), get("month") - 1, get("day")));
}

type Seed = {
  token: string;
  departmentId: string;
  departmentName: string;
  visitIds: string[];
  stopIds: string[];
  names: string[];
  qrs: string[];
};

async function seed(prisma: PrismaClient): Promise<Seed> {
  const stamp = Date.now().toString(36);
  const now = new Date();

  const admin = await prisma.user.create({
    data: {
      email: `e2e-admin-${stamp}@example.test`,
      passwordHash: "e2e-not-used",
      name: "E2E Admin",
      role: "ADMIN",
      isActive: true,
      mustChangePassword: false,
      mfaEnabled: false,
    },
  });

  const department = await prisma.department.create({
    data: {
      name: `E2E Queue ${stamp}`,
      building: "Test Building",
      isActive: true,
      officeOpen: true,
      headInOffice: true,
    },
  });

  const visitIds: string[] = [];
  const stopIds: string[] = [];
  const names: string[] = [];
  const qrs: string[] = [];

  for (let i = 0; i < 2; i += 1) {
    const first = "Queue";
    const last = `Test${i + 1}`;
    names.push(`${first} ${last}`);

    const visitor = await prisma.visitor.create({
      data: {
        firstName: first,
        lastName: last,
        email: `e2e-visitor-${stamp}-${i}@example.test`,
        phone: `09${String(i + 1).padStart(9, "0")}`,
        company: "E2E Company",
        affiliation: "VISITOR",
        idType: "OTHER",
        idTypeOther: "E2E ID",
      },
    });

    const qr = `E2E-QR-${stamp}-${i}`;
    qrs.push(qr);
    const visit = await prisma.visit.create({
      data: {
        referenceCode: `E2E-REF-${stamp}-${i}`,
        visitorId: visitor.id,
        departmentId: department.id,
        purpose: "OTHER",
        purposeOther: "E2E queue check",
        status: "PENDING",
        method: "PRE_REGISTERED",
        expectedArrival: now,
        hostName: "E2E Host",
        qrCode: qr,
        validFrom: new Date(now.getTime() - 60_000),
        qrExpiresAt: new Date(now.getTime() + 3_600_000),
        consentVersion: "1",
        consentedAt: now,
      },
    });
    visitIds.push(visit.id);

    const stop = await prisma.visitStop.create({
      data: {
        visitId: visit.id,
        departmentId: department.id,
        building: "Test Building",
        purpose: "OTHER",
        purposeOther: "E2E queue check",
        hostName: "E2E Host",
        hostPreference: "ANY",
      },
    });
    stopIds.push(stop.id);
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await prisma.session.create({
    data: {
      tokenHash,
      userId: admin.id,
      idleExpiresAt: new Date(now.getTime() + 3_600_000),
      absoluteExpiresAt: new Date(now.getTime() + 3_600_000),
      mfaPending: false,
      ip: "127.0.0.1",
      userAgent: "queue-e2e-test",
    },
  });

  return {
    token,
    departmentId: department.id,
    departmentName: department.name,
    visitIds,
    stopIds,
    names,
    qrs,
  };
}

let serverLog = "";
const port = 3200 + Math.floor(Math.random() * 500);
const baseUrl = `http://127.0.0.1:${port}`;

function startServer(testUrl: string): ChildProcess {
  const nextBin = path.join(repoRoot, "node_modules/next/dist/bin/next");
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
    cwd: repoRoot,
    env: {
      ...process.env,
      DATABASE_URL: testUrl,
      SESSION_SECRET: "e2e-test-session-secret-0123456789abcdef",
      NODE_ENV: "production",
      HOSTNAME: "127.0.0.1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout?.on("data", (chunk) => {
    serverLog += chunk.toString();
  });
  child.stderr?.on("data", (chunk) => {
    serverLog += chunk.toString();
  });
  return child;
}

async function waitForServer(child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Next server exited early.\n${redact(serverLog.slice(-4000))}`);
    }
    try {
      const response = await fetch(`${baseUrl}/login`, { redirect: "manual" });
      if (response.status < 500) return;
    } catch {
      // not listening yet
    }
    await sleep(500);
  }
  throw new Error(`Next server did not start.\n${redact(serverLog.slice(-4000))}`);
}

async function stopServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } catch {
      // already gone
    }
  } else {
    child.kill("SIGTERM");
  }
  await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(8000)]);
}

function actionId(name: string): string {
  const manifestPath = path.join(repoRoot, ".next/server/server-reference-manifest.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
    node: Record<string, { exportedName: string; filename: string }>;
  };
  const entry = Object.entries(manifest.node).find(
    ([, value]) => value.exportedName === name
  );
  if (!entry) throw new Error(`Server action not found: ${name}`);
  return entry[0];
}

async function invokeAction(name: string, args: unknown[], deptId: string): Promise<void> {
  const body = await encodeReply(args, { temporaryReferences: new Map() });
  const response = await fetch(`${baseUrl}/admin/dashboard?dept=${deptId}`, {
    method: "POST",
    headers: {
      Accept: "text/x-component",
      "Next-Action": actionId(name),
      Cookie: `vms-session=${token}`,
      Origin: baseUrl,
    },
    body,
    redirect: "manual",
  });
  const text = await response.text();
  if (response.headers.get("x-next-action-not-found") === "1") {
    throw new Error(`Server action ${name} was not recognized.`);
  }
  if (response.status >= 400) {
    throw new Error(`Server action ${name} failed with HTTP ${response.status}: ${text.slice(0, 800)}`);
  }
}

let token = "";

async function getDashboard(deptId: string) {
  const response = await fetch(`${baseUrl}/admin/dashboard?dept=${deptId}`, {
    headers: { Cookie: `vms-session=${token}`, "Cache-Control": "no-cache" },
    redirect: "manual",
  });
  return { status: response.status, text: (await response.text()).replace(/<!--.*?-->/g, "") };
}

async function runChecks(prisma: PrismaClient, seedData: Seed): Promise<void> {
  token = seedData.token;

  let dashboard = await getDashboard(seedData.departmentId);
  assert(dashboard.status === 200, `dashboard should load, got ${dashboard.status}`);
  assert(dashboard.text.includes(seedData.departmentName), "dashboard should show the test office");
  assert(dashboard.text.includes(seedData.names[0]), "first visitor should be expected today");
  assert(dashboard.text.includes(seedData.names[1]), "second visitor should be expected today");
  assert(dashboard.text.includes("Expected today"), "expected section should render");
  assert(dashboard.text.includes("No one waiting"), "queue should start empty");

  for (let i = 0; i < seedData.qrs.length; i += 1) {
    const response = await fetch(`${baseUrl}/api/visits/self-checkin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ qr: seedData.qrs[i] }),
    });
    const payload = (await response.json().catch(() => null)) as { action?: string } | null;
    assert(response.status === 200, `gate check-in ${i + 1} should succeed, got ${response.status}`);
    assert(payload?.action === "CHECKED_IN", `gate check-in ${i + 1} should return CHECKED_IN`);
  }

  const visits = await prisma.visit.findMany({
    where: { id: { in: seedData.visitIds } },
    select: { id: true, status: true },
  });
  assert(visits.every((visit) => visit.status === "CHECKED_IN"), "both visits should be CHECKED_IN at the gate");

  const stops = await prisma.visitStop.findMany({
    where: { visitId: { in: seedData.visitIds } },
    orderBy: { queueNumber: "asc" },
  });
  assert(stops.length === 2, "two stops should exist");
  assert(stops[0].queueNumber === 1, `first stop should get ticket 1, got ${stops[0].queueNumber}`);
  assert(stops[1].queueNumber === 2, `second stop should get ticket 2, got ${stops[1].queueNumber}`);
  assert(stops.every((stop) => stop.queuedAt !== null), "both stops should have queuedAt set");
  assert(stops.every((stop) => stop.queueDay !== null), "both stops should have queueDay set");
  assert(
    stops.every((stop) => stop.queueDay?.getTime() === phDay(new Date()).getTime()),
    "queueDay should be today's Manila date"
  );
  assert(stops.every((stop) => stop.checkedInAt === null), "no stop should be served yet");

  dashboard = await getDashboard(seedData.departmentId);
  assert(dashboard.text.includes("#1") && dashboard.text.includes("#2"), "dashboard should show tickets #1 and #2");
  assert(dashboard.text.includes("Waiting in queue"), "waiting section should render");
  assert(dashboard.text.includes("E2E queue check"), "waiting card should show the purpose");
  assert(dashboard.text.includes("Host: E2E Host"), "waiting card should show the host");
  assert(dashboard.text.includes("E2E Company"), "waiting card should show the company");

  await invokeAction("callNextInQueueAction", [seedData.departmentId], seedData.departmentId);
  let first = await prisma.visitStop.findUniqueOrThrow({ where: { id: seedData.stopIds[0] } });
  let second = await prisma.visitStop.findUniqueOrThrow({ where: { id: seedData.stopIds[1] } });
  assert(first.checkedInAt !== null && first.calledAt !== null, "Call next should serve ticket #1");
  assert(second.checkedInAt === null, "Call next should not serve ticket #2");

  dashboard = await getDashboard(seedData.departmentId);
  assert(dashboard.text.includes("Current transactions"), "current transactions should render");
  assert(dashboard.text.includes("In office"), "served visitor should show as In office");

  await invokeAction("checkOutStopAction", [seedData.stopIds[0]], seedData.departmentId);
  first = await prisma.visitStop.findUniqueOrThrow({ where: { id: seedData.stopIds[0] } });
  assert(first.checkedOutAt !== null, "Complete should close ticket #1");

  await invokeAction("checkInStopAction", [seedData.stopIds[1]], seedData.departmentId);
  second = await prisma.visitStop.findUniqueOrThrow({ where: { id: seedData.stopIds[1] } });
  assert(second.checkedInAt !== null, "Serve should open ticket #2");

  await invokeAction("checkOutStopAction", [seedData.stopIds[1]], seedData.departmentId);
  second = await prisma.visitStop.findUniqueOrThrow({ where: { id: seedData.stopIds[1] } });
  assert(second.checkedOutAt !== null, "Complete should close ticket #2");

  const visitOne = await prisma.visit.findUniqueOrThrow({ where: { id: seedData.visitIds[0] } });
  assert(visitOne.status === "CHECKED_IN", "Completing all office stops must not close the visit");

  dashboard = await getDashboard(seedData.departmentId);
  assert(dashboard.text.includes("No one waiting"), "queue should be empty after serving everyone");
  assert(dashboard.text.includes("No visitors in office"), "office should be empty after completing everyone");
  assert(!dashboard.text.includes(seedData.names[0]), "completed visitor should no longer appear on the office board");
  assert(!dashboard.text.includes(seedData.names[1]), "completed visitor should no longer appear on the office board");

  console.log("  gate check-in issued tickets #1 and #2");
  console.log("  expected -> waiting -> in office -> complete lifecycle passed");
  console.log("  purpose, host, and company rendered on the office board");
  console.log("  completing all stops left the visit CHECKED_IN for gate checkout");
}

async function main(): Promise<void> {
  let child: ChildProcess | null = null;
  let prisma: PrismaClient | null = null;
  let host = "";
  let created = false;

  try {
    host = await chooseHost();
    await createDatabase(host);
    created = true;
    const testUrl = urlFor(host, dbName);

    console.log(`test database: ${dbName} (isolated from production data)`);
    pushSchema(testUrl);
    console.log("schema created");

    prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl }) });
    const seedData = await seed(prisma);
    console.log("test data seeded");

    child = startServer(testUrl);
    await waitForServer(child);
    console.log(`next server ready on ${baseUrl}`);

    await runChecks(prisma, seedData);
    console.log("E2E PASS");
  } catch (error) {
    console.error(redact(error));
    if (serverLog) console.error("server log:\n" + redact(serverLog.slice(-4000)));
    process.exitCode = 1;
  } finally {
    if (child) await stopServer(child);
    if (prisma) await prisma.$disconnect().catch(() => {});
    if (created) {
      try {
        await dropDatabase(host);
        console.log(`test database dropped: ${dbName}`);
      } catch (error) {
        console.error(`could not drop test database ${dbName}: ${redact(error)}`);
      }
    }
  }
}

main().catch((error) => {
  console.error(redact(error));
  process.exitCode = 1;
});
