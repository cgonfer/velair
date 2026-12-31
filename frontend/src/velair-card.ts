import { VELAIR_FRONTEND_BUILD, VELAIR_RELEASE_VERSION } from "./velair/build-info";
import { VelairEverydayClimate } from "./velair/components/everyday-climate-element";
import { VelairEverydayMotion } from "./velair/components/everyday-climate-motion-element";
import { VelairCard } from "./velair/components/velair-card-element";
import "./velair/components/preset-library-element";
import "./velair/components/planned-return-element";
import { registerVelairFrontend } from "./velair/registration";
import { VelairCardEditor } from "./velair/views/card-editor";
import { VelairPanel } from "./velair/views/panel";

export { VelairCard } from "./velair/components/velair-card-element";

class VelairPanelCard extends VelairCard {}

registerVelairFrontend({
  build: VELAIR_FRONTEND_BUILD,
  customCard: {
    type: "velair-card",
    name: "Velair",
    description: "Climate automation that adapts to your life.",
  },
  elements: {
    "velair-card": VelairCard,
    "velair-card-editor": VelairCardEditor,
    "velair-everyday-climate": VelairEverydayClimate,
    "velair-everyday-motion": VelairEverydayMotion,
    "velair-panel-card": VelairPanelCard,
    "velair-sidebar-panel": VelairPanel,
  },
  version: VELAIR_RELEASE_VERSION,
});

declare global {
  interface HTMLElementTagNameMap {
    "velair-card": VelairCard;
    "velair-card-editor": VelairCardEditor;
    "velair-everyday-climate": VelairEverydayClimate;
    "velair-everyday-motion": VelairEverydayMotion;
    "velair-panel-card": VelairPanelCard;
    "velair-sidebar-panel": VelairPanel;
  }
}
