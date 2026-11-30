// Web-App-Manifest (/manifest.webmanifest): Name, Farben und Symbole, wenn Wich Intern
// als App installiert wird (Chrome/Edge "App installieren", Android "Zum Startbildschirm").
// Ohne diese Datei nimmt der Browser ein Standardsymbol (das schwarze "N" von Next.js).
// Die Testversion bekommt ein eigenes Symbol mit gelbem "TEST"-Streifen und eigenen Namen,
// damit man die beiden installierten Apps nie verwechselt.
import type { MetadataRoute } from "next";
import { isTestStage } from "@/lib/stage";

export default function manifest(): MetadataRoute.Manifest {
  const test = isTestStage();
  const v = test ? "-test" : "";
  return {
    id: "/",
    name: test ? "Wich Intern TEST" : "Wich Intern",
    short_name: test ? "Wich TEST" : "Wich Intern",
    description: "Dokumentation, Onboarding und Wissen an einem Ort.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#028ccc",
    lang: "de",
    icons: [
      { src: `/icons/icon${v}-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `/icons/icon${v}-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      { src: `/icons/maskable${v}-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
