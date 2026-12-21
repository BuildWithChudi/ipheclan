"use client";

import { useRef, useState } from "react";
import { useFormState } from "react-dom";
import { Plus, X } from "lucide-react";
import { saveProductAction, uploadPhotoAction, type AdminFormState } from "@/app/admin/actions";
import { AdminField, AdminTextArea, FormMessage, SaveButton } from "./FormBits";
import { btnGhost, input, label } from "./ui";
import Select from "@/components/ui/Select";

export type ProductFormValues = {
  id?: string;
  kind: "ticket" | "merch";
  name: string;
  slug: string;
  description: string;
  price: string;
  stock: number;
  maxPerOrder: number;
  status: "draft" | "active" | "archived";
  eventId: string;
  photos: string[];
  variants: { id?: string; name: string; stock: number }[];
};

type VariantRow = { key: string; id?: string; name: string; stock: string };

const MAX_EDGE = 1600;

/** Phone photos are huge. Shrink in the browser so uploads are quick and cheap. */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
    return blob ? new File([blob], "photo.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // let the server decide
  }
}

export default function ProductForm({
  values,
  events,
  currency,
}: {
  values: ProductFormValues;
  events: { id: string; title: string }[];
  currency: string;
}) {
  const [state, action] = useFormState<AdminFormState, FormData>(saveProductAction, {});
  const f = state.fields ?? {};
  const [kind, setKind] = useState(values.kind);
  const [photos, setPhotos] = useState(values.photos);
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [variants, setVariants] = useState<VariantRow[]>(
    values.variants.map((v, i) => ({ key: v.id ?? `v${i}`, id: v.id, name: v.name, stock: String(v.stock) }))
  );
  const fileRef = useRef<HTMLInputElement>(null);
  const isTicket = kind === "ticket";

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    setPhotoError("");
    for (const file of Array.from(files).slice(0, 6 - photos.length)) {
      const data = new FormData();
      data.set("photo", await shrink(file));
      const res = await uploadPhotoAction(data);
      if (res.url) setPhotos((p) => [...p, res.url!]);
      else setPhotoError(res.error ?? "Upload failed.");
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const setVariant = (key: string, patch: Partial<VariantRow>) =>
    setVariants((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <form action={action} className="flex flex-col gap-5">
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <input type="hidden" name="photos" value={JSON.stringify(photos)} />
      <input
        type="hidden"
        name="variants"
        value={JSON.stringify(variants.map((v) => ({ id: v.id, name: v.name, stock: Number(v.stock || 0) })))}
      />

      {values.id ? (
        <input type="hidden" name="kind" value={kind} />
      ) : (
        <div className="flex flex-col gap-2">
          <span className={label}>What is it</span>
          <div className="grid grid-cols-2 gap-2">
            {(["merch", "ticket"] as const).map((k) => (
              <label
                key={k}
                className={`flex min-h-12 items-center justify-center border font-mono text-xs uppercase tracking-widest ${
                  kind === k ? "border-fg bg-fg text-bg" : "border-line text-fg"
                }`}
              >
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
                {k === "merch" ? "Merch" : "Ticket"}
              </label>
            ))}
          </div>
        </div>
      )}

      <AdminField label="Name" name="name" defaultValue={values.name} required error={f.name} />
      <AdminField
        label="Link"
        name="slug"
        defaultValue={values.slug}
        error={f.slug}
        hint="Leave empty to make one from the name."
        autoCapitalize="none"
      />
      <div className="grid grid-cols-2 gap-5">
        <AdminField
          label={`Price (${currency})`}
          name="price"
          inputMode="decimal"
          defaultValue={values.price}
          error={f.price}
          placeholder="0"
        />
        <AdminField
          label="Most per order"
          name="maxPerOrder"
          inputMode="numeric"
          defaultValue={String(values.maxPerOrder)}
          error={f.maxPerOrder}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="eventId" className={label}>
          {isTicket ? "For which event" : "Where do people get it"}
        </label>
        <Select
          key={isTicket ? "ticket" : "merch"}
          id="eventId"
          name="eventId"
          defaultValue={values.eventId}
          invalid={Boolean(f.eventId)}
          options={[
            { value: "", label: isTicket ? "Choose an event" : "Posted to them (shop item)" },
            ...events.map((e) => ({ value: e.id, label: isTicket ? e.title : `Collected at: ${e.title}` })),
          ]}
        />
        {f.eventId ? <p className="font-sans text-sm text-danger">{f.eventId}</p> : null}
      </div>

      {!isTicket ? (
        <div className="flex flex-col gap-3">
          <span className={label}>Sizes</span>
          {variants.length === 0 ? (
            <p className="font-sans text-sm text-muted">No sizes: one stock number for the whole product.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {variants.map((v) => (
                <li key={v.key} className="grid grid-cols-[1fr_110px_48px] gap-2">
                  <input
                    aria-label="Size name"
                    value={v.name}
                    onChange={(e) => setVariant(v.key, { name: e.target.value })}
                    placeholder="M"
                    className={input}
                  />
                  <input
                    aria-label={`Stock for ${v.name || "this size"}`}
                    value={v.stock}
                    onChange={(e) => setVariant(v.key, { stock: e.target.value.replace(/\D/g, "") })}
                    inputMode="numeric"
                    placeholder="0"
                    className={input}
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${v.name || "size"}`}
                    onClick={() => setVariants((rows) => rows.filter((r) => r.key !== v.key))}
                    className="flex items-center justify-center border border-line text-muted hover:text-fg"
                  >
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {f.variants ? <p className="font-sans text-sm text-danger">{f.variants}</p> : null}
          <div>
            <button
              type="button"
              onClick={() => setVariants((rows) => [...rows, { key: `n${Date.now()}`, name: "", stock: "" }])}
              className={btnGhost}
            >
              <Plus size={14} /> Add a size
            </button>
          </div>
        </div>
      ) : null}

      {isTicket || variants.length === 0 ? (
        <AdminField
          label={isTicket ? "Spots left to sell" : "In stock"}
          name="stock"
          inputMode="numeric"
          defaultValue={String(values.stock)}
          error={f.stock}
          hint={
            isTicket
              ? "How many more can be sold from now. For a new event, that's the capacity. Sold tickets are already taken off."
              : "How many are left to sell right now."
          }
        />
      ) : null}

      <AdminTextArea label="Description" name="description" defaultValue={values.description} />

      {!isTicket ? (
        <div className="flex flex-col gap-3">
          <span className={label}>Photos</span>
          {photos.length > 0 ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((src, i) => (
                <li key={src.slice(-48)} className="relative aspect-[4/5] bg-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    aria-label={`Remove photo ${i + 1}`}
                    onClick={() => setPhotos((p) => p.filter((x) => x !== src))}
                    className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-full bg-bg/80 text-fg transition-colors hover:bg-danger hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => addPhotos(e.target.files)}
            className="sr-only"
            id="photo-input"
          />
          <div>
            <label htmlFor="photo-input" className={`${btnGhost} ${uploading || photos.length >= 6 ? "pointer-events-none opacity-50" : ""}`}>
              <Plus size={14} /> {uploading ? "Uploading" : "Add photos"}
            </label>
          </div>
          <p className="font-sans text-sm text-muted">Up to 6. The first one is the cover.</p>
          {photoError ? <p className="font-sans text-sm text-danger">{photoError}</p> : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2">
        <label htmlFor="status" className={label}>
          Status
        </label>
        <Select
          id="status"
          name="status"
          defaultValue={values.status}
          options={[
            { value: "draft", label: "Draft: hidden, not for sale" },
            { value: "active", label: "Active: on sale" },
            { value: "archived", label: "Archived: hidden, kept for records" },
          ]}
        />
      </div>

      <FormMessage state={state} />
      <div>
        <SaveButton>{values.id ? "Save" : "Create"}</SaveButton>
      </div>
    </form>
  );
}
