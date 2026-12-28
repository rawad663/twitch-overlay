/** Installs or removes the reader as a hidden Windows task that starts at sign-in. */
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

async function start() {
  await halt();
  mkdirSync(join(root, "tiktok", "data"), { recursive: true });
  const user = `${process.env.USERDOMAIN}\\${process.env.USERNAME}`;
  const args = `--headless cmd /c "cd /d "${root}" && "${process.execPath}" --import tsx tiktok/server.mts > tiktok\\data\\reader.log 2>&1"`;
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
  for (let i = 0; i < 40; i++) {
    if (await alive()) return console.log("The reader is running, hidden, and will start at every sign-in.");
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("The task is installed but the reader did not answer. See tiktok/data/reader.log.");
}

if (process.platform !== "win32") throw new Error("This uses Windows Task Scheduler.");
if (process.argv[2] === "start") await start();
else if (process.argv[2] === "stop") {
  await halt();
  sch("/Delete", "/TN", TASK, "/F");
  console.log("The reader is stopped and will not start by itself.");
} else {
  console.error("Use start or stop.");
  process.exitCode = 1;
}
