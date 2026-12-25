"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

export type ProductStatusOption<Value extends string> = {
  value: Value;
  label: string;
  description: string;
};

type ProductStatusPickerProps<Value extends string> = {
  value: Value;
  options: readonly ProductStatusOption<Value>[];
  disabled?: boolean;
  onChange: (value: Value) => void;
};

export default function ProductStatusPicker<Value extends string>({
  value,
  options,
  disabled = false,
  onChange,
}: ProductStatusPickerProps<Value>) {
  const [open, setOpen] = useState(false);
  const pickerId = useId();
  const pickerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOption = options[selectedIndex] ?? options[0];

  useEffect(() => {
    if (!open) return;

    optionRefs.current[selectedIndex]?.focus();

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open, selectedIndex]);

  if (!selectedOption) return null;

  function chooseStatus(nextValue: Value) {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleOptionKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const nextIndex = (index + direction + options.length) % options.length;
      optionRefs.current[nextIndex]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const nextIndex = event.key === "Home" ? 0 : options.length - 1;
      optionRefs.current[nextIndex]?.focus();
    }
  }

  return (
    <div className="relative block w-full" ref={pickerRef}>
      <button
        ref={triggerRef}
        type="button"
        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-muted px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
        aria-label={`Product status: ${selectedOption.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={pickerId}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span
          className={`h-2.5 w-2.5 rounded-full ${value === "ACTIVE" ? "bg-green-600" : "bg-neutral-400"}`}
          aria-hidden="true"
        />
        <span>{selectedOption.label}</span>
        <ChevronDownIcon
          size={16}
          className={`transition-transform ${open && "rotate-180"}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={pickerId}
          role="listbox"
          aria-label="Product status"
          className="absolute left-0 top-full z-30 mt-2 w-full overflow-hidden rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl"
        >
          {options.map((option, index) => {
            const selected = option.value === value;

            return (
              <button
                key={option.value}
                ref={(element) => {
                  optionRefs.current[index] = element;
                }}
                type="button"
                role="option"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                className={`flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring ${selected ? "bg-accent text-accent-foreground" : "text-popover-foreground hover:bg-muted"}`}
                onClick={() => chooseStatus(option.value)}
                onKeyDown={(event) => handleOptionKeyDown(event, index)}
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center" aria-hidden="true">
                  {selected ? <CheckIcon size={18} strokeWidth={2.4} /> : null}
                </span>
                <span className="grid min-w-0 gap-1">
                  <span className="text-sm font-medium leading-5">{option.label}</span>
                  <span className="text-sm leading-5 text-muted-foreground">{option.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
