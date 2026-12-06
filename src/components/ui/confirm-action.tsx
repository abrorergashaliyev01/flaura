"use client";

import { useState, type ComponentProps } from "react";
import { Modal } from "@/components/ui/modal";
import { buttonClass, type ButtonVariant } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Icon, type IconName } from "@/components/ui/icon";
import type { ActionState } from "@/lib/action-types";
import { cn } from "@/lib/cn";

/**
 * Destructive action guarded by an accessible confirmation dialog.
 * `action` submits `fields` as hidden inputs (for example the CSRF token and
 * entity id). An action may return an `ActionState` with a trusted
 * `redirectTo`; that destination is opened as a fresh document, which avoids
 * client-side navigations into a stale router tree after a mutation.
 */
export function ConfirmAction({
  action,
  fields,
  title,
  description,
  confirmLabel,
  cancelLabel,
  triggerLabel,
  triggerIcon,
  triggerVariant = "danger",
  triggerClassName,
  confirmVariant = "danger",
  pendingText,
  iconOnly,
}: {
  action: (formData: FormData) => Promise<ActionState | void>;
  fields: Record<string, string>;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  triggerLabel: string;
  triggerIcon?: IconName;
  triggerVariant?: ButtonVariant;
  triggerClassName?: string;
  confirmVariant?: ButtonVariant;
  pendingText?: string;
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const submit = async (formData: FormData) => {
    const state = await action(formData);
    if (state && state.status === "success" && state.redirectTo) {
      window.location.assign(state.redirectTo);
      return;
    }
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          buttonClass(triggerVariant, iconOnly ? "icon" : "md"),
          triggerClassName,
        )}
        aria-label={iconOnly ? triggerLabel : undefined}
        title={iconOnly ? triggerLabel : undefined}
      >
        {triggerIcon ? (
          <Icon name={triggerIcon} className={iconOnly ? "size-[1.05rem]" : "size-4"} />
        ) : null}
        {iconOnly ? <span className="sr-only">{triggerLabel}</span> : triggerLabel}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        description={description}
        size="sm"
        closeLabel={cancelLabel}
        footer={
          <>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={() => setOpen(false)}
            >
              {cancelLabel}
            </button>
            <form action={submit}>
              {Object.entries(fields).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <SubmitButton variant={confirmVariant} pendingText={pendingText}>
                {confirmLabel}
              </SubmitButton>
            </form>
          </>
        }
      >
        <div className="flex items-start gap-3 rounded-xl border border-[#f0d4cf] bg-[#fff7f5] p-3.5 text-sm text-[#8a4037]">
          <Icon name="alert" className="mt-0.5 size-[1.05rem]" />
          <p className="leading-relaxed">{description}</p>
        </div>
      </Modal>
    </>
  );
}

export function ConfirmIconAction(
  props: Omit<ComponentProps<typeof ConfirmAction>, "triggerClassName"> & {
    className?: string;
  },
) {
  return (
    <ConfirmAction
      {...props}
      triggerVariant="ghost"
      triggerClassName={cn("btn-icon", props.className)}
    />
  );
}
