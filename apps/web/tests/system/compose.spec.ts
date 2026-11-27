import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { afterAll, beforeAll, expect, test } from "@playwright/test";

const root = resolve(process.cwd(), "../..");
const wordpressPort = process.env.WORDPRESS_PORT ?? "8081";
const compose = (...args: string[]) =>
  execFileSync("docker", ["compose", "--project-name", "ponto-alma-test", ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

beforeAll(() => {
  compose("down", "--remove-orphans", "--volumes");
  compose("up", "--detach", "--wait", "--wait-timeout", "240");
}, 240_000);

afterAll(() => {
  compose("down", "--remove-orphans");
}, 60_000);

test("[OPS-01] disponibiliza Next.js, WordPress e MySQL pela composição local", async () => {
  const running = compose("ps", "--services", "--status", "running")
    .trim()
    .split(/\r?\n/)
    .sort();
  expect(running).toEqual(["db", "web", "wordpress"]);

  const responses = await Promise.all([
    fetch("http://127.0.0.1:3000"),
    fetch(`http://127.0.0.1:${wordpressPort}/wp-json/`),
  ]);
  expect(responses.map((response) => response.status)).toEqual([200, 200]);
}, 120_000);
