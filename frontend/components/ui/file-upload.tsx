"use client";

import { useDropzone } from "react-dropzone";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Adapted from Aceternity FileUpload for the workspace's inline upload flow.
export function FileUpload({ onChange, onRejected, disabled, className, children }: {
  onChange: (files: File[]) => void;
  onRejected?: () => void;
  disabled?: boolean;
  className?: string;
  children: (state: { open: () => void; isDragActive: boolean }) => ReactNode;
}) {
  const { getRootProps, getInputProps, open, isDragActive } = useDropzone({
    multiple: false, noClick: true, noKeyboard: true, disabled,
    onDrop: onChange, onDropRejected: onRejected,
  });
  return (
    <div {...getRootProps()} className={cn(className, isDragActive && "product-upload--dragging")}>
      <input {...getInputProps()} />
      {children({ open, isDragActive })}
    </div>
  );
}
