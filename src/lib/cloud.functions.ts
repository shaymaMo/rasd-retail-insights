import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import * as cloud from "./cloud.server";

const key = z.string().regex(/^[0-9a-f]{64}$/);
const id = z.string().uuid();
const usedAs = z.enum(["sales", "inventory", "workbook"]);
const kind = z.enum(["sales", "inventory"]);
const text = z.string().max(2000).nullable();
const num = z.number().refine(Number.isFinite);
const numOrNull = num.nullable();
const mappingArr = z.array(z.string().max(60).nullable()).max(500).nullable();

const state = z.object({
  mode: z.enum(["separate", "workbook"]),
  kinds: z.record(z.string().max(200), z.enum(["sales", "inventory", "ignore"])),
  mappings: z.object({ sales: mappingArr, inventory: mappingArr }),
  mappingConfirmed: z.boolean(),
  rechecked: z.array(kind).max(2),
});

const product = z.tuple([z.string().min(1).max(2000), text, text, z.string().max(2000)]);
const saleRow = z.tuple([
  z.number().int(), z.string().min(1).max(2000), text, text, num, num, numOrNull, num,
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/), text,
]);
const invRow = z.tuple([z.number().int(), z.string().min(1).max(2000), text, text, num, numOrNull, numOrNull]);

export const cloudBeginImport = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ key, mode: z.enum(["separate", "workbook"]), from: id.nullable(), keep: z.array(usedAs).max(3) }).parse(d),
  )
  .handler(async ({ data }) => cloud.beginImport(data));

export const cloudRegisterFile = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        key,
        importId: id,
        usedAs,
        fileName: z.string().min(1).max(300),
        fileType: z.enum(["CSV", "Excel"]),
        size: z.number().int().min(0).max(52_428_800),
      })
      .parse(d),
  )
  .handler(async ({ data }) => cloud.registerFile(data));

export const cloudConfirmFile = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ key, fileId: id }).parse(d))
  .handler(async ({ data }) => cloud.confirmFile(data));

export const cloudSaveState = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ key, importId: id, state }).parse(d))
  .handler(async ({ data }) => cloud.saveState(data));

export const cloudBeginApproval = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        key,
        importId: id,
        caps: z.record(z.string().max(40), z.boolean()),
        status: z.record(kind, z.object({ ok: z.boolean(), rows: z.number(), detail: z.string().max(2000) })),
        salesRows: z.number().int().min(0),
        inventoryRows: z.number().int().min(0),
        issues: z
          .array(
            z.object({
              level: z.enum(["error", "warning", "note"]),
              dataset: kind.nullable(),
              code: z.string().max(200).nullable(),
              title: z.string().max(2000),
              location: text,
              impact: text,
              fix: text,
            }),
          )
          .max(500),
        products: z.array(product).max(200_000),
      })
      .parse(d),
  )
  .handler(async ({ data }) => cloud.beginApproval(data));

export const cloudSaveRows = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .discriminatedUnion("kind", [
        z.object({ key, importId: id, offset: z.number().int().min(0), kind: z.literal("sales"), rows: z.array(saleRow).max(5000) }),
        z.object({ key, importId: id, offset: z.number().int().min(0), kind: z.literal("inventory"), rows: z.array(invRow).max(5000) }),
      ])
      .parse(d),
  )
  .handler(async ({ data }) => cloud.saveRows(data));

export const cloudFinishApproval = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ key, importId: id }).parse(d))
  .handler(async ({ data }) => cloud.finishApproval(data));

export const cloudLoadLatest = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ key }).parse(d))
  .handler(async ({ data }) => cloud.loadLatest(data));

export const cloudLoadRows = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ key, importId: id, kind, offset: z.number().int().min(0) }).parse(d))
  .handler(async ({ data }) => cloud.loadRows(data));
