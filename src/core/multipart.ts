/** A file to send as one multipart part. */
export interface FileInput {
  data: Blob | ArrayBuffer | ArrayBufferView;
  fileName: string;
  /** Defaults to the blob's type, or `application/octet-stream`. */
  type?: string;
}

/** An image prepared for upload (reference `PreparedImage`). */
export interface PreparedImage {
  blob: Blob;
  fileName: string;
  width: number;
  height: number;
  aspectRatio: number;
}

export type FormFieldValue =
  | string
  | number
  | boolean
  | Blob
  | FileInput
  | null
  | undefined;

export type FormFields = Record<
  string,
  FormFieldValue | readonly FormFieldValue[]
>;

function isFileInput(value: FormFieldValue): value is FileInput {
  return (
    typeof value === "object" &&
    value !== null &&
    !(value instanceof Blob) &&
    "data" in value &&
    "fileName" in value
  );
}

/** Append one file part, converting raw bytes to a Blob when needed. */
export function appendFile(
  form: FormData,
  field: string,
  file: FileInput,
): void {
  const blob =
    file.data instanceof Blob
      ? file.data
      : new Blob([file.data as BlobPart], {
          type: file.type ?? "application/octet-stream",
        });
  form.append(field, blob, file.fileName);
}

function appendValue(
  form: FormData,
  field: string,
  value: FormFieldValue,
): void {
  if (value === undefined || value === null) return;
  if (value instanceof Blob) {
    form.append(field, value);
    return;
  }
  if (isFileInput(value)) {
    appendFile(form, field, value);
    return;
  }
  form.append(field, String(value));
}

/** Build a `FormData` from plain fields, files and repeated fields. */
export function toFormData(fields: FormFields): FormData {
  const form = new FormData();
  for (const [field, value] of Object.entries(fields)) {
    if (Array.isArray(value)) {
      for (const item of value) appendValue(form, field, item);
    } else {
      appendValue(form, field, value as FormFieldValue);
    }
  }
  return form;
}
