import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readImageDataUrl } from "./image-upload.ts";

class MockFileReader {
  result: string | ArrayBuffer | null = null;
  error: DOMException | null = null;
  onload: ((ev: ProgressEvent<FileReader>) => void) | null = null;
  onerror: ((ev: ProgressEvent<FileReader>) => void) | null = null;
  onabort: ((ev: ProgressEvent<FileReader>) => void) | null = null;
  private readonly behavior: (reader: MockFileReader) => void;

  constructor(behavior: (reader: MockFileReader) => void) {
    this.behavior = behavior;
  }

  readAsDataURL(_blob: Blob) {
    queueMicrotask(() => this.behavior(this));
  }
}

describe("readImageDataUrl", () => {
  const blob = new Blob(["fake"], { type: "image/png" });

  it("resolves imageUrl and base64 payload on load", async () => {
    const data = await readImageDataUrl(
      blob,
      () =>
        new MockFileReader((reader) => {
          reader.result = "data:image/png;base64,ZmFrZQ==";
          reader.onload?.({} as ProgressEvent<FileReader>);
        }) as unknown as FileReader,
    );

    assert.deepEqual(data, {
      imageUrl: "data:image/png;base64,ZmFrZQ==",
      base64: "ZmFrZQ==",
    });
  });

  it("rejects on reader error without hanging", async () => {
    await assert.rejects(
      readImageDataUrl(
        blob,
        () =>
          new MockFileReader((reader) => {
            reader.error = new Error("Read failed") as unknown as DOMException;
            reader.onerror?.({} as ProgressEvent<FileReader>);
          }) as unknown as FileReader,
      ),
      /Read failed/,
    );
  });

  it("rejects with AbortError when reading is aborted", async () => {
    await assert.rejects(
      readImageDataUrl(
        blob,
        () =>
          new MockFileReader((reader) => {
            reader.onabort?.({} as ProgressEvent<FileReader>);
          }) as unknown as FileReader,
      ),
      (err: unknown) => err instanceof Error && err.name === "AbortError",
    );
  });

  it("rejects when load fires with invalid result data", async () => {
    await assert.rejects(
      readImageDataUrl(
        blob,
        () =>
          new MockFileReader((reader) => {
            reader.result = "not-a-data-url";
            reader.onload?.({} as ProgressEvent<FileReader>);
          }) as unknown as FileReader,
      ),
      /Invalid image data/,
    );
  });
});
