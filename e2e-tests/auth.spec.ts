import { test, expect, type Page } from "@playwright/test";

const SAMPLE_EMAIL = "ava@roombook.test";
const SAMPLE_PASSWORD = "Welcome123!";

async function signInAs(page: Page, email: string, password: string) {
  await page.goto("/signin");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a correct sign-in opens the Availability page [R1.1]", async ({ page }) => {
  await signInAs(page, SAMPLE_EMAIL, SAMPLE_PASSWORD);
  await expect(page).toHaveURL(/\/availability$/);
});

test("a wrong password shows an error and stays on sign-in [R1.2]", async ({ page }) => {
  await signInAs(page, SAMPLE_EMAIL, "not-the-password");
  await expect(page.getByRole("alert")).toHaveText("Email or password is incorrect");
  await expect(page).toHaveURL(/\/signin$/);
});

test("signing out returns to the sign-in page [R1.3]", async ({ page }) => {
  await signInAs(page, SAMPLE_EMAIL, SAMPLE_PASSWORD);
  await expect(page).toHaveURL(/\/availability$/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/signin$/);
});

test("a new account is created and signs the visitor in [R2.1]", async ({ page }) => {
  const email = `new-${Date.now()}@example.com`;
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("New Employee");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("LongEnough1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/availability$/);
});

test("an email already registered is refused [R2.2]", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill("Someone Else");
  await page.getByLabel("Email").fill(SAMPLE_EMAIL);
  await page.getByLabel("Password").fill("LongEnough1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "An account with this email already exists",
  );
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
});

test("blank sign-up fields are refused and marked [R2.3]", async ({ page }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toHaveText("Fill in every field");
  await expect(page.getByLabel("Full name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");
});
