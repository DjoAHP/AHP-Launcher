import ahp from "./ahp.svg";
import logassist from "./logassist.png";
import onstage from "./onstage.png";
import pdftoimage from "./pdftoimage.svg";
import screencapt from "./screencapt.svg";
import setlab from "./setlab.svg";
import tonelab from "./tonelab.svg";
import vaultdev from "./vaultdev.svg";
import type { AppSlug, WebSlug } from "../../types/launcher";

export const AHP_LOGO = ahp;

export const APP_LOGOS: Record<AppSlug, string> = {
  screencapt,
  tonelab,
  vaultdev,
  logassist,
};

export const WEB_LOGOS: Record<WebSlug, string> = {
  onstage,
  pdftoimage,
  setlab,
};
