import { useId, useRef, useState } from "react";
import { Check, ChevronDown, Plus, Search, UserRound } from "lucide-react";
import type { Contact } from "@/lib/types";
import { Button, Input } from "./ui";

type Props = {
  customers: Contact[];
  customerId: string;
  required: boolean;
  adding: boolean;
  name: string;
  onNew: (name: string) => void;
  onSelect: (id: string) => void;
};

const normalize = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase();

export function CheckoutCustomerPicker({ customers, customerId, required, adding, name, onNew, onSelect }: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const selected = customers.find((contact) => contact.id === customerId);
  const term = normalize(query);
  const digits = /^[+\d()\s.-]+$/.test(term) ? term.replace(/\D/g, "") : "";
  const matches = searchOpen ? customers.filter((contact) =>
    normalize(contact.name).includes(term) ||
    (digits && (contact.phone || "").replace(/\D/g, "").includes(digits))
  ) : [];
  const duplicate = adding && name.trim()
    ? customers.find((contact) => normalize(contact.name) === normalize(name))
    : undefined;

  function select(id: string) {
    onSelect(id);
    setSearchOpen(false);
    setQuery("");
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  function startNew(initialName: string) {
    setSearchOpen(false);
    setQuery("");
    onNew(initialName);
  }

  return (
    <fieldset className="min-w-0 rounded-xl border border-line p-3">
      <legend className="sr-only">Customer {required ? "(required)" : "(optional)"}</legend>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-sm font-semibold">Customer</span>
          <span className="text-xs text-muted">{required ? "Required" : "Optional"}</span>
        </div>
        {adding ? (
          <Button type="button" variant="ghost" className="px-2 text-xs" onClick={() => select(customerId)}>Cancel</Button>
        ) : (
          <Button type="button" variant="secondary" className="gap-1 border-emerald-600/25 px-2.5 text-xs text-accent" onClick={() => startNew("")}>
            <Plus size={15} aria-hidden="true" /> New customer
          </Button>
        )}
      </div>
      {adding ? (
        <div className="mt-2">
          <label htmlFor={panelId + "-name"} className="mb-1 block text-sm font-medium">New customer name</label>
          <Input autoFocus autoComplete="off" id={panelId + "-name"} maxLength={120} placeholder="Enter customer name"
            value={name} onChange={(event) => onNew(event.target.value)} />
          {duplicate ? (
            <button type="button" className="focusable mt-1 min-h-10 text-left text-sm font-semibold text-accent" onClick={() => select(duplicate.id)}>
              Use saved customer · {duplicate.name}
            </button>
          ) : (
            <p className="mt-2 text-xs text-muted">Saved with this sale when you complete payment.</p>
          )}
        </div>
      ) : (
        <>
          <button type="button" ref={trigger} aria-expanded={searchOpen} aria-controls={panelId}
            aria-label={`Choose customer: ${selected?.name || "Walk-in customer"}`}
            onClick={() => { setQuery(""); setSearchOpen(!searchOpen); }}
            className="focusable mt-2 flex min-h-11 w-full items-center gap-2 rounded-lg border border-line px-3 text-left text-sm">
            <UserRound size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{selected?.name || (customerId ? "Choose a customer" : "Walk-in customer")}</span>
            <ChevronDown size={16} aria-hidden="true" className={searchOpen ? "rotate-180 text-muted" : "text-muted"} />
          </button>
          {searchOpen && (
            <div id={panelId} className="mt-2 space-y-1" onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                setSearchOpen(false);
                trigger.current?.focus();
              }
            }}>
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-muted" aria-hidden="true" />
                <Input autoFocus aria-label="Search customers by name or phone" placeholder="Search by name or phone" autoComplete="off"
                  className="pl-9" value={query} onChange={(event) => setQuery(event.target.value)} />
              </div>
              <div className="scrollbar max-h-44 overflow-y-auto overscroll-contain">
                {!term && (
                  <button type="button" className="focusable flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm hover:bg-black/5 dark:hover:bg-white/5" onClick={() => select("")}>
                    Walk-in customer {!customerId && <Check size={15} className="text-accent" aria-hidden="true" />}
                  </button>
                )}
                {matches.map((contact) => (
                  <button type="button" key={contact.id} onClick={() => select(contact.id)}
                    className="focusable flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/5">
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-medium">{contact.name}</span>
                      {contact.phone && <span className="block text-xs text-muted">{contact.phone}</span>}
                    </span>
                    {customerId === contact.id && <Check size={15} className="shrink-0 text-accent" aria-hidden="true" />}
                  </button>
                ))}
              </div>
              {term && !matches.length && (
                <div className="px-2 py-1">
                  <p role="status" className="text-xs text-muted">No matching customers.</p>
                  {!digits && query.trim().length <= 120 && (
                    <button type="button" className="focusable min-h-11 max-w-full break-words text-left text-sm font-semibold text-accent" onClick={() => startNew(query.trim())}>
                      Add “{query.trim()}”
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
