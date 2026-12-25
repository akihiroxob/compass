import type { ComponentPropsWithRef } from "react";
import { Copy, Menu, RefreshCw, X } from "lucide-react";

const icons = { close: X, menu: Menu, refresh: RefreshCw, copy: Copy } as const;

export type IconButtonProps = Omit<ComponentPropsWithRef<"button">, "className" | "style" | "children" | "aria-label"> & {
  icon: keyof typeof icons;
  /** 読み上げ名（`aria-label`）。見える文字を持たないため必須。 */
  label: string;
  pending?: boolean;
};

/**
 * アイコンだけのボタン（閉じる・メニュー・再読込・コピー）。操作領域は44px四方で、読み上げ名を`label`で必ず持つ。
 * `type`の既定は`button`。外側余白・配置は親layoutが持つため、`className`・`style`は受け取らない。
 */
export const IconButton = ({ icon, label, pending = false, disabled, title, type = "button", ...props }: IconButtonProps) => {
  const Icon = icons[icon];
  return (
    <button {...props} type={type} aria-label={label} title={title ?? label} disabled={disabled || pending} aria-busy={pending || undefined} className="icon-button">
      <Icon size={22} strokeWidth={1.8} aria-hidden="true" focusable="false" />
    </button>
  );
};
