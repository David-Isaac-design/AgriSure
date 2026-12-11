jest.mock("../encryption.service", () => ({
  EncryptionService: jest.fn().mockImplementation(() => ({
    encrypt: jest.fn((value: string) => `encrypted:${value}`),
    decrypt: jest.fn((value: string) => `decrypted:${value}`),
  })),
}));
jest.mock("../../lib/accessControl", () => ({
  getAdminAllowlistLowercase: jest.fn(() => new Set(["g-admin"])),
}));

import {
  TradeNoteAccessDeniedError,
  TradeNoteNotFoundError,
  TradeNoteValidationError,
  TradeNotesService,
} from "../trade.notes.service";

function makeService() {
  const trade = {
    buyerAddress: "G-BUYER",
    sellerAddress: "G-SELLER",
  };
  const note = {
    id: "note-1",
    tradeId: "trade-1",
    authorAddress: "g-buyer",
    content: "encrypted:hello",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  };
  const prisma = {
    trade: { findUnique: jest.fn().mockResolvedValue(trade) },
    tradeNote: {
      create: jest.fn().mockResolvedValue(note),
      findMany: jest.fn().mockResolvedValue([note]),
    },
  };
  return { service: new TradeNotesService(prisma as never), prisma, trade, note };
}

describe("TradeNotesService", () => {
  it("rejects missing trades and callers who are not a party", async () => {
    const missing = makeService();
    missing.prisma.trade.findUnique.mockResolvedValueOnce(null);
    await expect(missing.service.addNote("trade-1", "G-BUYER", "hello"))
      .rejects.toBeInstanceOf(TradeNoteNotFoundError);

    const denied = makeService();
    await expect(denied.service.addNote("trade-1", "G-OTHER", "hello"))
      .rejects.toBeInstanceOf(TradeNoteAccessDeniedError);
    expect(denied.prisma.tradeNote.create).not.toHaveBeenCalled();
  });

  it("validates attachment CIDs and MIME types before storing a note", async () => {
    const { service, prisma } = makeService();
    await expect(
      service.addNote("trade-1", "G-BUYER", "hello", {
        attachments: [{ cid: "not-a-cid", mimeType: "image/png" }],
      }),
    ).rejects.toBeInstanceOf(TradeNoteValidationError);
    await expect(
      service.addNote("trade-1", "G-BUYER", "hello", {
        attachments: [{ cid: `Qm${"a".repeat(44)}`, mimeType: "text/html" }],
      }),
    ).rejects.toThrow("Unsupported attachment type");
    expect(prisma.tradeNote.create).not.toHaveBeenCalled();
  });

  it("stores normalized notes and only fans out visible mentions to authorized recipients", async () => {
    const { service, prisma, note } = makeService();
    const mention = jest.spyOn(
      service as unknown as {
        sendMentionNotification: (tradeId: string, author: string, recipient: string) => Promise<void>;
      },
      "sendMentionNotification",
    );

    const result = await service.addNote(
      "trade-1",
      "G-BUYER",
      "hello @counterparty @mediator",
      {
        attachments: [{ cid: `Qm${"a".repeat(44)}`, mimeType: "IMAGE/PNG" }],
      },
    );

    expect(prisma.tradeNote.create).toHaveBeenCalledWith({
      data: { tradeId: "trade-1", authorAddress: "g-buyer", content: "encrypted:hello @counterparty @mediator" },
    });
    expect(result.attachments).toEqual([
      { cid: `Qm${"a".repeat(44)}`, mimeType: "image/png" },
    ]);
    expect(result.visibility).toBe("parties");
    expect(mention).toHaveBeenCalledTimes(2);
    expect(mention).toHaveBeenCalledWith("trade-1", "g-buyer", "g-seller");
    expect(mention).toHaveBeenCalledWith("trade-1", "g-buyer", "g-admin");

    mention.mockClear();
    await service.addNote("trade-1", "G-BUYER", "private @counterparty", {
      visibility: "private",
    });
    expect(mention).not.toHaveBeenCalled();
    expect(note.authorAddress).toBe("g-buyer");
  });

  it("decrypts notes for their author and admins, but hides content from other parties", async () => {
    const { service, prisma } = makeService();
    const buyer = await service.listNotes("trade-1", "G-BUYER");
    const seller = await service.listNotes("trade-1", "G-SELLER");
    const admin = await service.listNotes("trade-1", "G-ADMIN");

    expect(buyer[0].content).toBe("decrypted:encrypted:hello");
    expect(seller[0].content).toBeNull();
    expect(admin[0].content).toBe("decrypted:encrypted:hello");
    expect(prisma.tradeNote.findMany).toHaveBeenCalledWith({
      where: { tradeId: "trade-1" },
      orderBy: { createdAt: "desc" },
    });
    await expect(service.listNotes("trade-1", "G-OTHER"))
      .rejects.toBeInstanceOf(TradeNoteAccessDeniedError);
  });
});
