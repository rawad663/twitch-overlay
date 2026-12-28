/**
 * Installs or removes the reader as a hidden Windows task that starts at
 * sign-in. The task itself calls `run`: get the newest main, then read.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const TASK = "TikTok hunt reader";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pidFile = join(root, "tiktok", "data", "reader.pid");
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const sch = (...args) => spawnSync("schtasks", args, { encoding: "utf8" });
const alive = () => fetch("http://127.0.0.1:4663/control").then((r) => r.ok).catch(() => false);

async function halt() {
  sch("/End", "/TN", TASK);
  let pid = 0;
  try {
    pid = Number(readFileSync(pidFile, "utf8"));
  } catch {}
  // Only while the reader answers: an old number may belong to another program by now.
  if (pid > 0 && (await alive())) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
  rmSync(pidFile, { force: true });
}

/** Never blocks the reader: whatever goes wrong here, the code already on disk runs. */
function update() {
  const git = (...args) =>
    spawnSync("git", args, {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
      windowsHide: true,
      env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_SSH_COMMAND: "ssh -o BatchMode=yes -o ConnectTimeout=10" },
    });
  const out = (r) => (r.stdout ?? "").trim();
  const branch = out(git("branch", "--show-current"));
  if (branch !== "main") return console.log(`Not updated: this folder is on ${branch || "no branch"}, not main.`);
  const dirty = git("status", "--porcelain", "--untracked-files=no");
  if (dirty.status !== 0 || out(dirty)) return console.log("Not updated: this folder has uncommitted changes.");
  const before = out(git("rev-parse", "HEAD"));
  const pull = git("pull", "--ff-only", "origin", "main");
  if (pull.status !== 0) return console.log(`Not updated: ${(pull.stderr || String(pull.error ?? "")).trim().split("\n").pop()}`);
  if (git("diff", "--quiet", before, "HEAD", "--", "package-lock.json").status === 1)
    spawnSync("npm ci --no-audit --no-fund", { cwd: root, shell: true, stdio: "inherit", windowsHide: true });
  console.log(`On the newest main: ${out(git("log", "-1", "--format=%h %s"))}`);
}

function run() {
  update();
  const r = spawnSync(process.execPath, ["--import", "tsx", "tiktok/server.mts"], { cwd: root, stdio: "inherit", windowsHide: true });
  process.exitCode = r.status ?? 1;
}

async function start() {
  await halt();
  mkdirSync(join(root, "tiktok", "data"), { recursive: true });
  const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  const args = `--headless cmd /c "cd /d "${root}" && "${process.execPath}" tiktok/control.mjs run > tiktok\\data\\reader.log 2>&1"`;
  const xml = `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
<RegistrationInfo><Description>Reads Rawad's TikTok LIVE for the OBS overlay. Idle until OBS opens it.</Description></RegistrationInfo>
<Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${esc(user)}</UserId></LogonTrigger></Triggers>
<Principals><Principal id="Author"><UserId>${esc(user)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
<Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><StartWhenAvailable>true</StartWhenAvailable><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><RestartOnFailure><Interval>PT1M</Interval><Count>999</Count></RestartOnFailure></Settings>
<Actions Context="Author"><Exec><Command>conhost.exe</Command><Arguments>${esc(args)}</Arguments><WorkingDirectory>${esc(root)}</WorkingDirectory></Exec></Actions>
</Task>`;
  const file = join(tmpdir(), "tiktok-hunt-reader.xml");
  writeFileSync(file, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(xml, "utf16le")]));
  const made = sch("/Create", "/TN", TASK, "/XML", file, "/F");
  rmSync(file, { force: true });
  if (made.status !== 0) throw new Error(made.stdout + made.stderr);
  sch("/Run", "/TN", TASK);
  for (let i = 0; i < 240; i++) {
    if (await alive()) return console.log("The reader is running, hidden, and will start at every sign-in.");
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("The task is installed but the reader did not answer. See tiktok/data/reader.log.");
}

if (process.platform !== "win32") throw new Error("This uses Windows Task Scheduler.");
if (process.argv[2] === "start") await start();
else if (process.argv[2] === "run") run();
else if (process.argv[2] === "stop") {
  await halt();
  sch("/Delete", "/TN", TASK, "/F");
  console.log("The reader is stopped and will not start by itself.");
} else {
  console.error("Use start, stop or run.");
  process.exitCode = 1;
}
