"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function useConfirmAction() {
  const [message, setMessage] = useState<{ title: string; description: string } | null>(null);
  const resolve = useRef<((value: boolean) => void) | null>(null);
  const finish = useCallback((value: boolean) => {
    resolve.current?.(value);
    resolve.current = null;
    setMessage(null);
  }, []);
  const confirm = useCallback((title: string, description: string) => new Promise<boolean>((done) => {
    resolve.current?.(false);
    resolve.current = done;
    setMessage({ title, description });
  }), []);
  useEffect(() => () => { resolve.current?.(false); }, []);
  const dialog = (
    <AlertDialog open={message !== null} onOpenChange={(open) => { if (!open) finish(false); }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{message?.title}</AlertDialogTitle>
          <AlertDialogDescription>{message?.description}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button variant="destructive" onClick={() => finish(true)}>Delete</Button></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { confirm, dialog };
}
