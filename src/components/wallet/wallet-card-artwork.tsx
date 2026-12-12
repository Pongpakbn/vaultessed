import { CatIllustration, CatYarnIllustration, SavingsIllustration, SpotLeafIllustration, SpotNotesIllustration, SpotOrbitIllustration, SpotSparkIllustration } from "@pongpakbn/illustrations";
import type { CardArtwork } from "@/lib/wallet-card-design";

const ARTWORK = {
  leaf: SpotLeafIllustration,
  notes: SpotNotesIllustration,
  orbit: SpotOrbitIllustration,
  spark: SpotSparkIllustration,
  savings: SavingsIllustration,
  cat: CatIllustration,
  yarn: CatYarnIllustration,
};

/** The same illustration registry serves the card faces and the picker previews. */
export function WalletCardArtwork({ artwork }: { artwork: CardArtwork }) {
  if (artwork === "none") return null;
  const Illustration = ARTWORK[artwork];
  return <Illustration style={{ color: "inherit" }} />;
}
