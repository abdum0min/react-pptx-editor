import type { SVGProps } from 'react';

/**
 * Inline icons.
 *
 * The original pulled all of these from `lucide-react`. Keeping them local
 * means the editor has no icon dependency at all, which matters for a future
 * package: consumers should not inherit an icon set (or its bundle cost) just
 * by installing an editor.
 */

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Icon({ size = 16, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconPointer = (p: IconProps) => (
  <Icon {...p}><path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z" /></Icon>
);
export const IconText = (p: IconProps) => (
  <Icon {...p}><path d="M4 6V4h16v2M12 4v16M9 20h6" /></Icon>
);
export const IconSquare = (p: IconProps) => (
  <Icon {...p}><rect x="3" y="3" width="18" height="18" rx="2" /></Icon>
);
export const IconCircle = (p: IconProps) => (
  <Icon {...p}><circle cx="12" cy="12" r="9" /></Icon>
);
export const IconTriangle = (p: IconProps) => (
  <Icon {...p}><path d="M12 3 22 20H2L12 3z" /></Icon>
);
export const IconStar = (p: IconProps) => (
  <Icon {...p}><path d="m12 3 2.7 6.1 6.6.6-5 4.4 1.5 6.5L12 17.3 6.2 20.6l1.5-6.5-5-4.4 6.6-.6L12 3z" /></Icon>
);
export const IconImage = (p: IconProps) => (
  <Icon {...p}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></Icon>
);
export const IconUndo = (p: IconProps) => (
  <Icon {...p}><path d="M3 7v6h6" /><path d="M3.5 13a9 9 0 1 0 2.1-9.4L3 7" /></Icon>
);
export const IconRedo = (p: IconProps) => (
  <Icon {...p}><path d="M21 7v6h-6" /><path d="M20.5 13a9 9 0 1 1-2.1-9.4L21 7" /></Icon>
);
export const IconTrash = (p: IconProps) => (
  <Icon {...p}><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></Icon>
);
export const IconCopy = (p: IconProps) => (
  <Icon {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></Icon>
);
export const IconCut = (p: IconProps) => (
  <Icon {...p}><circle cx="6" cy="6" r="3" /><circle cx="6" cy="18" r="3" /><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12" /></Icon>
);
export const IconPaste = (p: IconProps) => (
  <Icon {...p}><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" /><rect x="8" y="2" width="8" height="4" rx="1" /></Icon>
);
export const IconPlus = (p: IconProps) => (
  <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>
);
export const IconPlay = (p: IconProps) => (
  <Icon {...p}><path d="M6 4l14 8-14 8V4z" fill="currentColor" stroke="none" /></Icon>
);
export const IconDownload = (p: IconProps) => (
  <Icon {...p}><path d="M12 3v12M7 11l5 5 5-5M4 21h16" /></Icon>
);
export const IconUpload = (p: IconProps) => (
  <Icon {...p}><path d="M12 21V9M7 13l5-5 5 5M4 3h16" /></Icon>
);
export const IconSave = (p: IconProps) => (
  <Icon {...p}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><path d="M17 21v-8H7v8M7 3v5h8" /></Icon>
);
export const IconChevronLeft = (p: IconProps) => (
  <Icon {...p}><path d="m15 18-6-6 6-6" /></Icon>
);
export const IconChevronRight = (p: IconProps) => (
  <Icon {...p}><path d="m9 18 6-6-6-6" /></Icon>
);
export const IconX = (p: IconProps) => (
  <Icon {...p}><path d="M18 6 6 18M6 6l12 12" /></Icon>
);
export const IconBold = (p: IconProps) => (
  <Icon {...p}><path d="M6 4h7a4 4 0 0 1 0 8H6zM6 12h8a4 4 0 0 1 0 8H6z" /></Icon>
);
export const IconItalic = (p: IconProps) => (
  <Icon {...p}><path d="M19 4h-9M14 20H5M15 4 9 20" /></Icon>
);
export const IconUnderline = (p: IconProps) => (
  <Icon {...p}><path d="M6 4v6a6 6 0 0 0 12 0V4M4 21h16" /></Icon>
);
export const IconAlignLeft = (p: IconProps) => (
  <Icon {...p}><path d="M3 6h18M3 12h12M3 18h15" /></Icon>
);
export const IconAlignCenter = (p: IconProps) => (
  <Icon {...p}><path d="M3 6h18M6 12h12M5 18h14" /></Icon>
);
export const IconAlignRight = (p: IconProps) => (
  <Icon {...p}><path d="M3 6h18M9 12h12M6 18h15" /></Icon>
);
export const IconAlignJustify = (p: IconProps) => (
  <Icon {...p}><path d="M3 6h18M3 12h18M3 18h18" /></Icon>
);
export const IconBringFront = (p: IconProps) => (
  <Icon {...p}><rect x="3" y="3" width="12" height="12" rx="2" /><path d="M9 21h10a2 2 0 0 0 2-2V9" /></Icon>
);
export const IconSendBack = (p: IconProps) => (
  <Icon {...p}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M15 3H5a2 2 0 0 0-2 2v10" /></Icon>
);
export const IconArrowUp = (p: IconProps) => (
  <Icon {...p}><path d="M12 19V5M5 12l7-7 7 7" /></Icon>
);
export const IconArrowDown = (p: IconProps) => (
  <Icon {...p}><path d="M12 5v14M19 12l-7 7-7-7" /></Icon>
);
export const IconZoomIn = (p: IconProps) => (
  <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M11 8v6M8 11h6" /></Icon>
);
export const IconZoomOut = (p: IconProps) => (
  <Icon {...p}><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M8 11h6" /></Icon>
);
export const IconLock = (p: IconProps) => (
  <Icon {...p}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></Icon>
);
export const IconUnlock = (p: IconProps) => (
  <Icon {...p}><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 7.5-2" /></Icon>
);
export const IconDuplicate = (p: IconProps) => (
  <Icon {...p}><rect x="3" y="3" width="12" height="12" rx="2" /><path d="M9 9h12v12H9z" /></Icon>
);
export const IconAlignH = (p: IconProps) => (
  <Icon {...p}><path d="M12 3v18M8 8h8M6 16h12" /></Icon>
);
export const IconAlignV = (p: IconProps) => (
  <Icon {...p}><path d="M3 12h18M8 8v8M16 6v12" /></Icon>
);
