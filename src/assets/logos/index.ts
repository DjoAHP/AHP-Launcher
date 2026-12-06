import ahp from "./ahp.svg";
import logassist from "./logassist.png";
import screencapt from "./screencapt.svg";
import tonelab from "./tonelab.svg";
import vaultdev from "./vaultdev.svg";
import type { AppSlug } from "../../types/launcher";

export const AHP_LOGO = ahp;

export const APP_LOGOS: Record<AppSlug, string> = {
  screencapt,
  tonelab,
  vaultdev,
  logassist,
};
