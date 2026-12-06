import { AHP_LOGO } from "../assets/logos";
import { windowControls } from "../services/launcher";
import { CloseIcon } from "./icons/CloseIcon";
import { GearIcon } from "./icons/GearIcon";
import { MaximizeIcon } from "./icons/MaximizeIcon";
import { MinimizeIcon } from "./icons/MinimizeIcon";
import { Tooltip } from "./Tooltip";
import { WindowButton } from "./WindowButton";

interface TitleBarProps {
  onOpenSettings: () => void;
}

export function TitleBar({ onOpenSettings }: TitleBarProps) {
  return (
    <header
      className="flex h-[38px] shrink-0 items-center border-b border-soft/60"
      data-tauri-drag-region
    >
      <div className="flex items-center gap-[14px] pl-[6px]">
        <img
          alt=""
          className="size-[22px] select-none"
          data-tauri-drag-region
          draggable={false}
          src={AHP_LOGO}
        />
        <div className="flex items-baseline gap-[6px]">
          <span
            className="font-logo text-[22px] font-bold leading-none tracking-[0.02em] text-strong select-none"
            data-tauri-drag-region
          >
            AHP
          </span>
          <span
            className="text-[13px] font-light leading-none text-soft select-none"
            data-tauri-drag-region
          >
            Launcher
          </span>
        </div>
      </div>

      <div className="ml-auto flex h-full items-center pr-3">
        <button
          aria-label="Ouvrir les paramètres"
          className="group relative grid h-full w-[44px] place-items-center border-l border-r border-soft/60 transition-[filter] hover:brightness-[1.15] focus-visible:outline-offset-[-2px]"
          onClick={onOpenSettings}
          type="button"
        >
          <GearIcon className="size-5 text-strong" />
          <Tooltip label="Paramètres" side="bottom" />
        </button>

        <div className="flex h-full items-center">
          <WindowButton label="Réduire" onClick={() => void windowControls.minimize()}>
            <MinimizeIcon />
          </WindowButton>
          <WindowButton label="Agrandir" onClick={() => void windowControls.toggleMaximize()}>
            <MaximizeIcon />
          </WindowButton>
          <WindowButton label="Fermer" onClick={() => void windowControls.close()}>
            <CloseIcon />
          </WindowButton>
        </div>
      </div>
    </header>
  );
}
