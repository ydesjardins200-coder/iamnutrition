import type { StaticImageData } from "next/image";
import cooldown from "@/assets/supplements/cooldown.png";
import creatine from "@/assets/supplements/creatine.png";
import electrolytes from "@/assets/supplements/electrolytes.png";
import esto from "@/assets/supplements/esto.png";
import greens from "@/assets/supplements/greens.png";
import preentrainement from "@/assets/supplements/preentrainement.png";
import probio from "@/assets/supplements/probio.png";
import proteine from "@/assets/supplements/proteine.png";
import synermag from "@/assets/supplements/synermag.png";

// Provisional images (mockup crops, very low resolution). Replace the files in src/assets/supplements/
// with the real product photos (same names, transparent PNG, ~1000 px tall) when they are received:
// no code change needed.
export const SUPPLEMENT_PRODUCTS: { name: string; brand: string; image: StaticImageData }[] = [
  { name: "Protéine", brand: "I AM NUTRITION", image: proteine },
  { name: "GREENS", brand: "I AM NUTRITION", image: greens },
  { name: "Électrolytes", brand: "I AM NUTRITION", image: electrolytes },
  { name: "Pré-entraînement", brand: "I AM NUTRITION", image: preentrainement },
  { name: "Créatine", brand: "XPN", image: creatine },
  { name: "Esto Control", brand: "XPN", image: esto },
  { name: "Probio 7", brand: "XPN", image: probio },
  { name: "Cool Down", brand: "XPN", image: cooldown },
  { name: "Synermag", brand: "XPN", image: synermag },
];
