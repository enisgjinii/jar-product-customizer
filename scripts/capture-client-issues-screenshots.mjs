#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.CAPTURE_BASE_URL || "http://127.0.0.1:3000";
const OUT_DIR = path.join(process.cwd(), "output", "screenshots", "client-issues");

fs.mkdirSync(OUT_DIR, { recursive: true });

function resolveChromeExecutable() {
  const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  return fs.existsSync(macChrome) ? macChrome : null;
}

async function launchBrowser() {
  try {
    return await chromium.launch({ headless: true, channel: "chrome" });
  } catch {
    const executablePath = resolveChromeExecutable();
    if (!executablePath) throw new Error("No Playwright browser or system Chrome found");
    return await chromium.launch({ headless: true, executablePath });
  }
}

async function waitForApp(page) {
  page.setDefaultTimeout(120_000);
  console.log("Opening app:", BASE_URL);
  await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const readySelectors = [
    "text=Select a Product",
    'select',
    '[role="combobox"]',
    "text=Select 3D Model",
    'button:has-text("Models")',
    'button[aria-label="Models"]',
    'text=Back to 3D',
  ];
  for (const selector of readySelectors) {
    try {
      await page.waitForSelector(selector, { timeout: 15_000 });
      console.log("App ready via selector:", selector);
      await page.waitForTimeout(1500);
      if (
        selector === "text=Select a Product" ||
        selector === "select" ||
        selector === '[role="combobox"]'
      ) {
        return "picker";
      }
      return "customizer";
    } catch {}
  }
  const debugPath = path.join(OUT_DIR, "00_debug_landing.png");
  await page.screenshot({ path: debugPath, fullPage: false }).catch(() => {});
  throw new Error(`App UI did not reach expected state. Debug screenshot: ${debugPath}`);
}

async function ensureProductSelected(page) {
  const pickerTitle = page.locator("text=Select a Product").first();
  const hasPickerTitle = await pickerTitle.isVisible().catch(() => false);
  const hasNativeSelect = (await page.locator("select").count()) > 0;
  const hasCombo = (await page.locator('[role="combobox"]').count()) > 0;
  if (!hasPickerTitle && !hasNativeSelect && !hasCombo) {
    return false;
  }

  console.log("Product picker detected, selecting first available product...");

  if (hasNativeSelect) {
    const select = page.locator("select").first();
    const options = await select.evaluate((el) =>
      Array.from(el.options).map((opt) => ({
        value: opt.value,
        text: opt.textContent ?? "",
        disabled: opt.disabled,
      })),
    );
    const visibleOptions = options.filter((o) => !o.disabled && o.value);
    console.log(
      "Picker options:",
      visibleOptions.map((o) => o.text.trim()).slice(0, 30),
    );
    const preferred = visibleOptions.find((o) =>
      /(dram|jar|container|bottle|spiral|pouch|tube|vial|pet)/i.test(o.text),
    );
    const firstReal = preferred ?? options.find(
      (o) => !o.disabled && o.value && !/select/i.test(o.text),
    );
    if (!firstReal) {
      throw new Error("No selectable product option found in native select");
    }
    await select.selectOption(firstReal.value);
    console.log(
      "Selected product:",
      firstReal.text.trim(),
      preferred ? "(preferred packaging match)" : "(fallback first option)",
    );
  } else if (hasCombo) {
    const combo = page.locator('[role="combobox"]').first();
    await combo.click();
    await page.waitForTimeout(600);
    const options = page.locator('[role="option"]');
    const optionCount = await options.count();
    const texts = [];
    let preferredIndex = -1;
    for (let i = 0; i < optionCount; i++) {
      const opt = options.nth(i);
      const text = (await opt.textContent())?.trim() ?? "";
      if (!text || /select/i.test(text)) continue;
      texts.push(text);
      if (
        preferredIndex === -1 &&
        /(dram|jar|container|bottle|spiral|pouch|tube|vial|pet)/i.test(text)
      ) {
        preferredIndex = i;
      }
    }
    console.log("Picker options:", texts.slice(0, 30));
    const targetIndex = preferredIndex >= 0 ? preferredIndex : 0;
    const target = options.nth(targetIndex);
    const chosenText = ((await target.textContent()) ?? "").trim();
    await target.click();
    console.log(
      "Selected product:",
      chosenText,
      preferredIndex >= 0 ? "(preferred packaging match)" : "(fallback first option)",
    );
  }

  const nextBtn = page
    .locator('button:has-text("Next"), button[aria-label="Next"]')
    .first();
  if (await nextBtn.isVisible().catch(() => false)) {
    await nextBtn.click();
    console.log("Clicked Next");
  }

  await page.waitForTimeout(3000);
  return true;
}

async function waitForCustomizerUI(page, mode = "desktop") {
  const selectors =
    mode === "mobile"
      ? ['button[aria-label="Models"]', 'button:has-text("Models")', "text=3D"]
      : [
          "text=Select 3D Model",
          'button:has-text("Edit")',
          'button:has-text("Models")',
          "text=Current Model",
        ];
  for (const selector of selectors) {
    try {
      await page.waitForSelector(selector, { timeout: 45_000 });
      console.log("Customizer UI ready via selector:", selector);
      await page.waitForTimeout(1200);
      return;
    } catch {}
  }
  await page.screenshot({
    path: path.join(OUT_DIR, mode === "mobile" ? "99_mobile_debug.png" : "99_desktop_debug.png"),
    fullPage: false,
  }).catch(() => {});
  throw new Error(`Customizer UI not ready for ${mode}`);
}

async function openDielineEditor(page) {
  const editButton = page.locator('button:has-text("Edit")').first();
  await editButton.waitFor({ state: "visible", timeout: 45_000 });
  await editButton.click();
  const openBtn = page
    .locator('button:has-text("Open Upload & Design")')
    .first();
  await openBtn.waitFor({ state: "visible", timeout: 60_000 });
  await openBtn.click();
  await page.waitForSelector("text=Back to 3D", { timeout: 60_000 });
  await page.waitForTimeout(1200);
  console.log("Opened dieline editor");
}

async function safeClick(page, selector, opts = {}) {
  const locator = page.locator(selector).first();
  await locator.waitFor({ state: "visible", timeout: opts.timeout ?? 30_000 });
  await locator.click({ timeout: opts.timeout ?? 30_000 });
}

async function captureDesktop() {
  console.log("Capturing desktop...");
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  const landingState = await waitForApp(page);
  if (landingState === "picker") {
    await ensureProductSelected(page);
  }
  await waitForCustomizerUI(page, "desktop");

  await page.screenshot({
    path: path.join(OUT_DIR, "01_desktop_models.png"),
    fullPage: false,
  });
  console.log("Saved 01_desktop_models.png");

  // Open Dieline editor
  await openDielineEditor(page);

  // Go to Layers tab and add text so the screenshot reflects current fixes:
  // - header only shows Back to 3D
  // - text defaults to black
  // - guide overlay hidden when text exists
  await safeClick(page, 'button:has-text("Layers")');
  await safeClick(page, 'button:has-text("Add Text")');
  await page.waitForTimeout(1200);

  await page.screenshot({
    path: path.join(OUT_DIR, "02_dieline_editor_text_black.png"),
    fullPage: false,
  });
  console.log("Saved 02_dieline_editor_text_black.png");

  // Close dieline editor for another desktop main-view screenshot
  await safeClick(page, 'button:has-text("Back to 3D")');
  await page.waitForTimeout(1200);
  await page.screenshot({
    path: path.join(OUT_DIR, "03_desktop_main_after_fixes.png"),
    fullPage: false,
  });
  console.log("Saved 03_desktop_main_after_fixes.png");

  await context.close();
  await browser.close();
}

async function captureMobile() {
  console.log("Capturing mobile...");
  const browser = await launchBrowser();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();

  const landingState = await waitForApp(page);
  if (landingState === "picker") {
    await ensureProductSelected(page);
  }
  await waitForCustomizerUI(page, "mobile");

  await page.screenshot({
    path: path.join(OUT_DIR, "04_mobile_main.png"),
    fullPage: false,
  });
  console.log("Saved 04_mobile_main.png");

  // Open models panel from bottom nav
  const modelsBtn = page
    .locator('button[aria-label="Models"], button:has-text("Models")')
    .first();
  await modelsBtn.waitFor({ state: "visible", timeout: 30_000 });
  await modelsBtn.click();
  await page.waitForTimeout(900);
  await page.screenshot({
    path: path.join(OUT_DIR, "05_mobile_models_panel.png"),
    fullPage: false,
  });
  console.log("Saved 05_mobile_models_panel.png");

  // Open edit/upload panel to show mobile responsive panel state
  const uploadBtn = page
    .locator('button[aria-label="Upload"], button:has-text("Upload"), button:has-text("Edit")')
    .first();
  await uploadBtn.waitFor({ state: "visible", timeout: 30_000 });
  await uploadBtn.click();
  await page.waitForTimeout(900);
  await page.screenshot({
    path: path.join(OUT_DIR, "06_mobile_edit_panel.png"),
    fullPage: false,
  });
  console.log("Saved 06_mobile_edit_panel.png");

  await context.close();
  await browser.close();
}

async function main() {
  console.log(`Capturing screenshots from ${BASE_URL}`);
  await captureDesktop();
  await captureMobile();
  console.log(`Screenshots saved to ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
