"use client";
// Password field with show / hide. Hiding is the default; the toggle is a
// 44 px target and announces its state.
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { TextInput, type TextInputProps } from "@/components/ds";

export function PasswordInput(props: Omit<TextInputProps, "type" | "rightSlot">) {
  const [shown, setShown] = useState(false);
  return (
    <TextInput
      {...props}
      type={shown ? "text" : "password"}
      rightSlot={
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="-my-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-control text-icon-secondary hover:bg-background-hover hover:text-icon-primary"
        >
          {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      }
    />
  );
}
