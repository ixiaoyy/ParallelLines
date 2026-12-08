import type { ComponentPropsWithoutRef, ReactNode } from "react";

type Props = Pick<ComponentPropsWithoutRef<"input">, "accept" | "multiple" | "disabled" | "onChange"> & {
  children: ReactNode;
  className?: string;
  title?: string;
};

/** 用真实文件控件覆盖可见入口；只读取用户选中的文件，不借用相机手势权限。 */
export default function PhotoPicker({ children, className = "", title, ...inputProps }: Props) {
  return <label className={`tree-photo-picker ${className}`} title={title} data-disabled={inputProps.disabled || undefined}>
    {children}
    <input type="file" {...inputProps} />
  </label>;
}
