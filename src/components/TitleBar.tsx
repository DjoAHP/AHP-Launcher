import { AHP_LOGO } from "../assets/logos";
import { windowControls } from "../services/launcher";
import { CloseIcon } from "./icons/CloseIcon";
import { GearIcon } from "./icons/GearIcon";
import { MaximizeIcon } from "./icons/MaximizeIcon";
import { MinimizeIcon } from "./icons/MinimizeIcon";
import { WindowButton } from "./WindowButton";

interface TitleBarProps {
  onOpenSettings: () => void;
}

export function TitleBar({ onOpenSettings }: TitleBarProps) {
  return (
    <header
      className="flex h-[48px] shrink-0 items-center border-b border-soft"
      data-tauri-drag-region
    >
      <div className="flex items-center gap-[18px] pl-[8px]">
        <img
          alt=""
          className="size-[28px] select-none"
          data-tauri-drag-region
          draggable={false}
          src={AHP_LOGO}
        />
        <span
          className="font-logo text-[28px] font-bold leading-none tracking-[0.02em] text-strong select-none"
          data-tauri-drag-region
        >
          AHP
        </span>
      </div>

      <div className="ml-auto flex h-full items-center pr-3">
        <button
          aria-label="Ouvrir les paramètres"
          className="grid h-full w-[56px] place-items-center border-l border-r border-soft transition-[filter] hover:brightness-[1.15] focus-visible:outline-offset-[-2px]"
          onClick={onOpenSettings}
          type="button"
        >
          <GearIcon className="size-6 text-strong" />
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
