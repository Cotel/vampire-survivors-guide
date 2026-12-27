import { expect, test } from "@playwright/test";
import { Array, Effect, Schema } from "effect";

import { Account } from "#contracts";

import {
  clientWith,
  cookieOf,
  newPlayer,
  origin,
  returnFromSteam,
  signIn,
} from "./session.ts";

const garlic = "weapon:garlic";

/** `LIVE_AUTHORIZATION`, and what a busy computer takes to notice. */
const LIVE_LIMIT = 30_000 + 15_000;

test("cerrar otro dispositivo rechaza al momento lo que pide y corta su vista en vivo", async ({
  browser,
  page,
}) => {
  const player = newPlayer();
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0",
  });
  const phone = await context.newPage();
  await signIn(phone, player);
  await phone
    .getByRole("button", { name: "I only have the base game" })
    .click();
  await signIn(page, player);
  await page.getByRole("link", { name: "Profile" }).click();
  const sessions = page.getByRole("region", { name: "Open sessions" });
  await sessions
    .getByRole("button", { name: "Close Firefox on Linux" })
    .click();

  await expect(sessions.getByRole("listitem")).toHaveCount(1);

  const refused = await phone.request.get("/api/session");

  expect(refused.status()).toBe(401);
  // Nobody touches the phone: its live view ends by itself.
  await expect(
    phone.getByRole("link", { name: "Sign in with Steam" })
  ).toBeVisible({ timeout: LIVE_LIMIT });

  await context.close();
});

test("renovar el permiso de la vista en vivo no se nota ni pierde cambios", async ({
  page,
}) => {
  const player = newPlayer();
  await signIn(page, player);
  await page.getByRole("button", { name: "I only have the base game" }).click();
  await page.getByRole("link", { exact: true, name: "Run" }).click();

  await expect(page.getByRole("region", { name: "Next run" })).toBeVisible();

  const sockets: string[] = [];
  page.on("websocket", (socket) => {
    sockets.push(socket.url());
  });
  // Every notice the player could see, even for an instant.
  const notices: string[] = [];
  await page.exposeFunction("keepNotice", (text: string) => {
    notices.push(text);
  });
  await page.addScriptTag({
    content: `new MutationObserver(() => {
      for (const { textContent } of document.querySelectorAll('[role="alert"], output, .notice')) {
        keepNotice(textContent);
      }
    }).observe(document.body, { childList: true, subtree: true });`,
  });

  await expect
    .poll(() => sockets.length, { timeout: LIVE_LIMIT })
    .toBeGreaterThan(0);

  expect(notices).toStrictEqual([]);

  const cookie = await cookieOf(player);
  await clientWith(cookie).pipe(
    Effect.flatMap((client) =>
      client.MarkEntries({
        marks: [{ entryId: garlic, status: "confirmed" }],
        profileId: player,
      })
    ),
    Effect.scoped,
    Effect.runPromise
  );
  await page.getByRole("link", { name: "Progress" }).click();

  await expect(
    page.getByRole("region", { name: "Latest changes" })
  ).toContainText("1 confirmed");
});

test("una respuesta de Steam abre una sola sesión y una cookie copiada muere al salir", async ({
  request,
}) => {
  const player = newPlayer();
  const address = await returnFromSteam(request, player);
  const { cookies } = await request.storageState();
  const cookie = cookies
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  const answers = await Promise.all(
    Array.makeBy(4, async () => {
      const response = await fetch(address, {
        headers: { cookie },
        redirect: "manual",
      });

      return {
        cookie: response.headers
          .getSetCookie()
          .map((line) => line.split(";")[0])
          .join("; "),
        location: response.headers.get("location"),
      };
    })
  );
  const accepted = answers.filter(({ location }) => location === "/");
  const copied = { cookie: accepted[0]?.cookie ?? "" };

  expect(accepted).toHaveLength(1);
  expect(
    answers.filter(({ location }) => location === "/?signIn=Rejected")
  ).toHaveLength(3);

  const before = await fetch(`${origin}/api/session`, { headers: copied });
  const signedOut = await fetch(`${origin}/api/session`, {
    headers: copied,
    method: "DELETE",
  });
  const after = await fetch(`${origin}/api/session`, { headers: copied });

  expect([before.status, signedOut.status, after.status]).toStrictEqual([
    200, 204, 401,
  ]);
});

test("varias altas a la vez del mismo jugador dejan una cuenta y todas las sesiones", async () => {
  const player = newPlayer();
  const cookies = await Promise.all(
    Array.makeBy(4, async () => await cookieOf(player))
  );
  const lists = await Promise.all(
    cookies.map(async (cookie) => {
      const response = await fetch(`${origin}/api/sessions`, {
        headers: { cookie },
      });

      return Schema.decodeUnknownSync(Schema.Array(Account.OpenSession))(
        await response.json()
      );
    })
  );

  expect(lists.map((list) => list.length)).toStrictEqual([4, 4, 4, 4]);
});
