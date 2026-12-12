"use client";

import { useState } from "react";

type SharedContact = {
  type: "email" | "phone";
  value: string;
};

export default function SharedContactDisclosure({
  conversationId,
}: {
  conversationId: string;
}) {
  const [contacts, setContacts] = useState<SharedContact[] | null>(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function reveal() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(
        `/api/account/contact-sharing/${encodeURIComponent(conversationId)}`,
        {
          credentials: "same-origin",
          cache: "no-store",
        },
      );
      if (response.status === 401 || response.status === 403) {
        setContacts(null);
        setMessage("Contact access is no longer available.");
        return;
      }
      if (!response.ok) {
        setContacts(null);
        setMessage("Shared contact details could not be loaded.");
        return;
      }

      const payload: unknown = await response.json();
      const data =
        payload && typeof payload === "object" && !Array.isArray(payload)
          ? (payload as Record<string, unknown>)
          : null;
      if (!data || data.ok !== true || !Array.isArray(data.contacts)) {
        setContacts(null);
        setMessage("Shared contact details could not be loaded.");
        return;
      }

      const parsed: SharedContact[] = data.contacts.flatMap<SharedContact>(
        (contact) => {
        if (!contact || typeof contact !== "object" || Array.isArray(contact)) {
          return [];
        }
        const row = contact as Record<string, unknown>;
        if (
          (row.type !== "email" && row.type !== "phone") ||
          typeof row.value !== "string" ||
          row.value.length === 0 ||
          row.value.length > 320
        ) {
          return [];
        }
          return [{ type: row.type, value: row.value }];
        },
      );

      setContacts(parsed);
      setMessage(
        parsed.length
          ? ""
          : "No contact fields are currently authorized for sharing.",
      );
    } catch {
      setContacts(null);
      setMessage("Shared contact details could not be loaded.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {contacts ? (
        <div className="space-y-2 rounded-lg bg-[#f8f6f1] p-3">
          {contacts.map((contact) => (
            <p className="break-all text-sm" key={`${contact.type}:${contact.value}`}>
              <span className="font-semibold capitalize">{contact.type}: </span>
              <span>{contact.value}</span>
            </p>
          ))}
          <button
            className="min-h-9 rounded-lg border border-slate-300 px-3 py-1 text-xs font-semibold"
            onClick={() => setContacts(null)}
            type="button"
          >
            Hide contact details
          </button>
        </div>
      ) : (
        <button
          className="min-h-10 rounded-lg border border-[#18314f] px-4 py-2 text-sm font-semibold text-[#18314f] disabled:opacity-60"
          disabled={pending}
          onClick={() => void reveal()}
          type="button"
        >
          {pending ? "Checking consent..." : "View shared contact details"}
        </button>
      )}
      {message && (
        <p className="text-sm text-slate-600" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
