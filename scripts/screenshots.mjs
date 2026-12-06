import { chromium } from "playwright";

const VIEWPORTS = [
  ["wide", 1920, 975],
  ["default", 1280, 800],
  ["narrow", 760, 600],
];

const browser = await chromium.launch();

// `networkidle` ne se déclenche jamais avec le serveur de dev Vite : son
// websocket HMR maintient une connexion ouverte en permanence. On attend donc
// un sélecteur réel qui prouve que le catalogue est rendu. ScreenCapt n'est
// jamais installé dans ces scénarios : son bouton « Télécharger » est toujours
// présent une fois le catalogue chargé.
async function openReady(page) {
  await page.goto("http://localhost:1420", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Télécharger ScreenCapt" }).waitFor();
}

for (const [name, width, height] of VIEWPORTS) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "ahp-launcher:installed",
      JSON.stringify({ vaultdev: "1.2.0", tonelab: "2.9.0" }),
    );
  });
  await openReady(page);
  await page.screenshot({ path: `/tmp/opencode/ahp-${name}.png` });
  await page.close();
}

const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await openReady(page);
await page.getByRole("button", { name: "Ouvrir les paramètres" }).click();
await page.getByRole("dialog").waitFor();
// Attend la fin du chargement asynchrone du panneau (dossier + version).
await page.getByText("AHP Launcher 0.1.0").waitFor();
await page.screenshot({ path: "/tmp/opencode/ahp-settings.png" });
await page.close();

await browser.close();
console.log("Captures écrites dans /tmp/opencode");
